from fastapi import APIRouter, HTTPException, Depends, Header, UploadFile, File
from motor.motor_asyncio import AsyncIOMotorDatabase
from typing import Optional, List
import csv
import io
import sys
import os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from models import UserResponse, WalletUpdate, WalletLog, DashboardStats, UserCreate, User, ActivityLog
from utils import verify_token, hash_password
from rbac import require_admin, get_user_hierarchy

router = APIRouter()

async def get_db():
    from server import db
    return db

@router.get("/users")
async def list_users(authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    admin = await require_admin(authorization, db)
    users = await db.users.find({}, {"_id": 0, "password_hash": 0, "two_fa_secret": 0}).to_list(1000)
    return users

@router.post("/create-master")
async def create_master(
    user_data: UserCreate,
    authorization: Optional[str] = Header(None),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Admin creates a new master"""
    admin = await require_admin(authorization, db)
    
    # Check if username exists
    existing = await db.users.find_one({"username": user_data.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    # Create master
    master = User(
        username=user_data.username,
        phone=user_data.phone,
        password_hash=hash_password(user_data.password),
        role="master",
        parent_id=admin['id'],  # Link to admin
        balance=0.0,  # Default ₹0
        status="active",
        whatsapp_allowed=False,  # Masters don't use WhatsApp
        whatsapp_connected=False
    )
    
    master_dict = master.model_dump()
    master_dict['created_at'] = master_dict['created_at'].isoformat()
    
    await db.users.insert_one(master_dict)
    
    # Log activity
    activity = ActivityLog(
        user_id=admin['id'],
        action="create_master",
        details=f"Admin created master {master.username}"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {"message": "Master created successfully", "master_id": master.id}

@router.post("/create-user")
async def create_user(user_data: UserCreate, is_admin: bool = False, authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    admin = await require_admin(authorization, db)
    # Check if username exists
    existing = await db.users.find_one({"username": user_data.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    # Create user
    user = User(
        username=user_data.username,
        phone=user_data.phone,
        password_hash=hash_password(user_data.password),
        is_admin=is_admin,
        balance=0.0,
        status="active"
    )
    
    user_dict = user.model_dump()
    user_dict['created_at'] = user_dict['created_at'].isoformat()
    
    await db.users.insert_one(user_dict)
    
    # Log activity
    activity = ActivityLog(
        user_id=admin['user_id'],
        action="create_user",
        details=f"Admin created user {user.username}"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {"message": "User created successfully", "user_id": user.id}

@router.post("/toggle-block")
async def toggle_block(user_id: str, authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    admin = await require_admin(authorization, db)
    
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    new_status = "blocked" if user['status'] == "active" else "active"
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"status": new_status}}
    )
    
    # Log activity
    activity = ActivityLog(
        user_id=admin['id'],
        action="toggle_block",
        details=f"Admin changed {user['username']} status to {new_status}"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {"username": user['username'], "status": new_status}

@router.post("/update-balance")
async def update_balance(update: WalletUpdate, authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    admin = await require_admin(authorization, db)
    user = await db.users.find_one({"id": update.user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    current_balance = user.get('balance', 0.0)
    
    if update.action == "add":
        new_balance = current_balance + update.amount
    elif update.action == "deduct":
        if current_balance < update.amount:
            raise HTTPException(status_code=400, detail="Insufficient balance")
        new_balance = current_balance - update.amount
    else:
        raise HTTPException(status_code=400, detail="Invalid action")
    
    await db.users.update_one(
        {"id": update.user_id},
        {"$set": {"balance": new_balance}}
    )
    
    # Log wallet transaction
    wallet_log = WalletLog(
        user_id=update.user_id,
        amount=update.amount,
        type=update.action,
        description=f"Admin {update.action} ₹{update.amount}"
    )
    wallet_dict = wallet_log.model_dump()
    wallet_dict['timestamp'] = wallet_dict['timestamp'].isoformat()
    await db.wallet_logs.insert_one(wallet_dict)
    
    # Log activity
    activity = ActivityLog(
        user_id=admin['user_id'],
        action="update_balance",
        details=f"Admin {update.action} ₹{update.amount} for {user['username']}"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {"balance": new_balance, "message": f"Balance {update.action}ed successfully"}

@router.get("/stats")
async def get_dashboard_stats(authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    admin = await require_admin(authorization, db)
    from datetime import datetime, timedelta
    
    total_users = await db.users.count_documents({})
    active_users = await db.users.count_documents({"status": "active"})
    blocked_users = await db.users.count_documents({"status": "blocked"})
    
    # Messages today
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    total_messages_today = await db.message_logs.count_documents({
        "timestamp": {"$gte": today_start.isoformat()}
    })
    
    total_messages_all = await db.message_logs.count_documents({})
    
    # Calculate total balance
    pipeline = [
        {"$group": {"_id": None, "total": {"$sum": "$balance"}}}
    ]
    result = await db.users.aggregate(pipeline).to_list(1)
    total_balance = result[0]['total'] if result else 0.0
    
    return DashboardStats(
        total_users=total_users,
        active_users=active_users,
        blocked_users=blocked_users,
        total_messages_today=total_messages_today,
        total_messages_all=total_messages_all,
        total_balance=total_balance
    )

@router.post("/reset-password")
async def reset_password(user_id: str, new_password: str, authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    admin = await require_admin(authorization, db)
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"password_hash": hash_password(new_password)}}
    )
    
    # Log activity
    activity = ActivityLog(
        user_id=admin['user_id'],
        action="reset_password",
        details=f"Admin reset password for {user['username']}"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {"message": f"Password reset for {user['username']}"}

@router.post("/toggle-whatsapp")
async def toggle_whatsapp_access(user_id: str, allowed: bool, authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    """Admin toggles WhatsApp permission for any user"""
    admin = await require_admin(authorization, db)
    
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"whatsapp_allowed": allowed}}
    )
    
    # Log activity
    activity = ActivityLog(
        user_id=admin['id'],
        action="toggle_whatsapp",
        details=f"Admin {('enabled' if allowed else 'disabled')} WhatsApp for {user['username']}"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {"message": f"WhatsApp {'enabled' if allowed else 'disabled'}"}

