from fastapi import FastAPI, APIRouter
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from datetime import datetime
from apscheduler.schedulers.asyncio import AsyncIOScheduler
import requests

# Import routes
from routes import auth, admin, wallet, messages, master, whatsapp

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client['whatsapp_bulk_db']

# Create the main app without a prefix
app = FastAPI(title="WhatsApp Bulk Pro Backend")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Basic routes
@api_router.get("/")
async def root():
    return {"message": "WhatsApp Bulk Pro Backend Running ✅"}

@api_router.get("/health")
async def health():
    return {"status": "healthy", "database": "connected"}

# WhatsApp QR Code Proxy
@api_router.get("/whatsapp/qr")
async def get_whatsapp_qr():
    """Proxy endpoint to get WhatsApp QR code from Node.js service"""
    try:
        response = requests.get("http://localhost:3002/qr", timeout=5)
        return response.json()
    except Exception as e:
        return {"connected": False, "error": str(e), "message": "WhatsApp service not reachable"}

@api_router.get("/whatsapp/status")
async def get_whatsapp_status():
    """Get WhatsApp connection status"""
    try:
        response = requests.get("http://localhost:3002/status", timeout=5)
        return response.json()
    except Exception as e:
        return {"connected": False, "error": str(e)}

# Include feature routes
api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(admin.router, prefix="/admin", tags=["Admin"])
api_router.include_router(master.router, prefix="/master", tags=["Master"])
api_router.include_router(wallet.router, prefix="/wallet", tags=["Wallet"])
api_router.include_router(messages.router, prefix="/messages", tags=["Messages"])
api_router.include_router(whatsapp.router, prefix="/whatsapp", tags=["WhatsApp"])

# Include the router in the main app
app.include_router(api_router)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Scheduler for scheduled messages
scheduler = AsyncIOScheduler()

async def process_scheduled_messages():
    """Process pending scheduled messages"""
    now = datetime.utcnow()
    
    # Find messages that are due
    pending_messages = await db.scheduled_messages.find({
        "status": "pending",
        "scheduled_time": {"$lte": now.isoformat()}
    }).to_list(100)
    
    for msg in pending_messages:
        try:
            # Check user balance
            user = await db.users.find_one({"id": msg['user_id']})
            if not user or user.get('balance', 0.0) < 1.0:
                await db.scheduled_messages.update_one(
                    {"id": msg['id']},
                    {"$set": {"status": "failed"}}
                )
                continue
            
            # Send message
            response = requests.post(
                "http://localhost:3002/send-message",
                json={
                    "user_id": msg['user_id'],
                    "number": msg['number'],
                    "message": msg['message']
                },
                timeout=10
            )
            
            if response.status_code == 200:
                await db.scheduled_messages.update_one(
                    {"id": msg['id']},
                    {"$set": {"status": "sent"}}
                )
                logger.info(f"Scheduled message sent: {msg['id']}")
            else:
                await db.scheduled_messages.update_one(
                    {"id": msg['id']},
                    {"$set": {"status": "failed"}}
                )
        except Exception as e:
            logger.error(f"Error processing scheduled message: {e}")
            await db.scheduled_messages.update_one(
                {"id": msg['id']},
                {"$set": {"status": "failed"}}
            )

@app.on_event("startup")
async def startup_event():
    """Initialize scheduler and create admin user"""
    # Start scheduler
    scheduler.add_job(process_scheduled_messages, 'interval', minutes=1)
    scheduler.start()
    logger.info("Scheduler started")
    
    # Create default admin if not exists
    admin_username = os.getenv("ADMIN_USERNAME", "gogo")
    admin_password = os.getenv("ADMIN_PASSWORD", "Gogo@123")
    
    existing_admin = await db.users.find_one({"username": admin_username})
    if not existing_admin:
        from utils import hash_password
        from models import User
        
        admin = User(
            username=admin_username,
            password_hash=hash_password(admin_password),
            is_admin=True,
            balance=0.0,
            status="active"
        )
        
        admin_dict = admin.model_dump()
        admin_dict['created_at'] = admin_dict['created_at'].isoformat()
        
        await db.users.insert_one(admin_dict)
        logger.info(f"Default admin created: {admin_username}")

@app.on_event("shutdown")
async def shutdown_event():
    """Shutdown scheduler and database"""
    scheduler.shutdown()
    client.close()
    logger.info("Application shutdown")
