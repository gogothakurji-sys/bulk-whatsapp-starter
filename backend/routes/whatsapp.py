from fastapi import APIRouter, HTTPException, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel
import sys
import os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

router = APIRouter()

async def get_db():
    from server import db
    return db

class WhatsAppStatusUpdate(BaseModel):
    user_id: str
    connected: bool

@router.post("/update-status")
async def update_whatsapp_status(status: WhatsAppStatusUpdate, db: AsyncIOMotorDatabase = Depends(get_db)):
    """WhatsApp service calls this to update connection status"""
    await db.users.update_one(
        {"id": status.user_id},
        {"$set": {"whatsapp_connected": status.connected}}
    )
    return {"message": "Status updated"}

@router.get("/check-permission/{user_id}")
async def check_whatsapp_permission(user_id: str, db: AsyncIOMotorDatabase = Depends(get_db)):
    """Check if user is allowed to connect WhatsApp"""
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {
        "allowed": user.get('whatsapp_allowed', True),
        "connected": user.get('whatsapp_connected', False)
    }
