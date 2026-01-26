from fastapi import APIRouter, HTTPException, Depends, Header
from motor.motor_asyncio import AsyncIOMotorDatabase
from typing import Optional
import sys
import os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from models import UserCreate, User, WalletLog, ActivityLog
from utils import hash_password
from rbac import require_master_or_admin, get_user_hierarchy, can_manage_user

router = APIRouter()

async def get_db():
    from server import db
    return db

@router.get("/dashboard-stats")
async def get_master_stats(authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    """Get stats for master dashboard"""
    master = await require_master_or_admin(authorization, db)
    
    # Get all users under this master
    users = await get_user_hierarchy(master['id'], db)
    user_ids = [u['id'] for u in users if u['id'] != master['id']]
    
    # Stats
    total_users = len(user_ids)
    active_users = len([u for u in users if u.get('status') == 'active' and u['id'] != master['id']])
    blocked_users = len([u for u in users if u.get('status') == 'blocked'])
    
    # Total balance of all users
    total_balance = sum(u.get('balance', 0) for u in users if u['id'] != master['id'])
    
    # Messages count
    if user_ids:
        total_messages = await db.message_logs.count_documents({"user_id": {"$in": user_ids}})
    else:
        total_messages = 0
    
    # WhatsApp connected users
    whatsapp_connected = len([u for u in users if u.get('whatsapp_connected') and u['id'] != master['id']])
    
    return {
        "my_balance": master.get('balance', 0),
        "total_users": total_users,
        "active_users": active_users,
        "blocked_users": blocked_users,
        "total_balance_distributed": total_balance,
        "total_messages": total_messages,
        "whatsapp_connected_users": whatsapp_connected
    }

@router.post("/create-user")
async def create_user_by_master(
    user_data: UserCreate,
    authorization: Optional[str] = Header(None),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Master creates a new user"""
    master = await require_master_or_admin(authorization, db)
    
    # Check if username exists
    existing = await db.users.find_one({"username": user_data.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    # Create user under this master
    user = User(
        username=user_data.username,
        phone=user_data.phone,
        password_hash=hash_password(user_data.password),
        role="user",
        parent_id=master['id'],  # Link to master
        balance=0.0,
        status="active",
        whatsapp_allowed=True,
        whatsapp_connected=False
    )
    
    user_dict = user.model_dump()
    user_dict['created_at'] = user_dict['created_at'].isoformat()
    
    await db.users.insert_one(user_dict)
    
    # Log activity
    activity = ActivityLog(
        user_id=master['id'],
        action="create_user",
        details=f"Master created user {user.username}"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {"message": "User created successfully", "user_id": user.id}

@router.get("/my-users")
async def get_my_users(authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    """Get all users under this master"""
    master = await require_master_or_admin(authorization, db)
    
    users = await get_user_hierarchy(master['id'], db)
    
    # Remove master from list
    users = [u for u in users if u['id'] != master['id']]
    
    # Remove sensitive data
    for u in users:
        u.pop('password_hash', None)
        u.pop('two_fa_secret', None)
        u.pop('_id', None)
    
    return users

@router.post("/transfer-balance")
async def transfer_balance_to_user(
    user_id: str,
    amount: float,
    authorization: Optional[str] = Header(None),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Master transfers balance to their user"""
    master = await require_master_or_admin(authorization, db)
    
    # Validate amount
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")
    
    # Check master balance
    if master.get('balance', 0) < amount:
        raise HTTPException(status_code=400, detail="Insufficient balance")
    
    # Check if master can manage this user
    if not await can_manage_user(master['id'], user_id, db):
        raise HTTPException(status_code=403, detail="You can only transfer to your users")
    
    target_user = await db.users.find_one({"id": user_id})
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Transfer balance
    new_master_balance = master.get('balance', 0) - amount
    new_user_balance = target_user.get('balance', 0) + amount
    
    await db.users.update_one({"id": master['id']}, {"$set": {"balance": new_master_balance}})
    await db.users.update_one({"id": user_id}, {"$set": {"balance": new_user_balance}})
    
    # Log transactions
    # Master deduction
    wallet_log1 = WalletLog(
        user_id=master['id'],
        amount=amount,
        type="deduct",
        description=f"Transfer to {target_user['username']}"
    )
    log1_dict = wallet_log1.model_dump()
    log1_dict['timestamp'] = log1_dict['timestamp'].isoformat()
    await db.wallet_logs.insert_one(log1_dict)
    
    # User addition
    wallet_log2 = WalletLog(
        user_id=user_id,
        amount=amount,
        type="add",
        description=f"Received from {master['username']}"
    )
    log2_dict = wallet_log2.model_dump()
    log2_dict['timestamp'] = log2_dict['timestamp'].isoformat()
    await db.wallet_logs.insert_one(log2_dict)
    
    return {
        "message": "Balance transferred successfully",
        "your_balance": new_master_balance,
        "user_balance": new_user_balance
    }

@router.post("/toggle-whatsapp")
async def toggle_user_whatsapp(
    user_id: str,
    allowed: bool,
    authorization: Optional[str] = Header(None),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Master toggles WhatsApp permission for user"""
    master = await require_master_or_admin(authorization, db)
    
    if not await can_manage_user(master['id'], user_id, db):
        raise HTTPException(status_code=403, detail="You can only manage your users")
    
    target_user = await db.users.find_one({"id": user_id})
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"whatsapp_allowed": allowed}}
    )
    
    # Log activity
    activity = ActivityLog(
        user_id=master['id'],
        action="toggle_whatsapp",
        details=f"WhatsApp {('enabled' if allowed else 'disabled')} for {target_user['username']}"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {"message": f"WhatsApp {'enabled' if allowed else 'disabled'} for user"}

@router.post("/force-disconnect-whatsapp")
async def force_disconnect_whatsapp(
    user_id: str,
    authorization: Optional[str] = Header(None),
    db: AsyncIOMotorDatabase = Depends(get_db)
):
    """Master force disconnects user's WhatsApp"""
    master = await require_master_or_admin(authorization, db)
    
    if not await can_manage_user(master['id'], user_id, db):
        raise HTTPException(status_code=403, detail="You can only manage your users")
    
    target_user = await db.users.find_one({"id": user_id})
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Update database
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"whatsapp_connected": False}}
    )
    
    # TODO: Call WhatsApp service to disconnect session
    # This will be implemented in WhatsApp service update
    
    return {"message": "User WhatsApp disconnected"}
