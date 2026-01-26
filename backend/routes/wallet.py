from fastapi import APIRouter, HTTPException, Depends, Header
from motor.motor_asyncio import AsyncIOMotorDatabase
from typing import Optional
import sys
import os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from models import WalletLog
from utils import verify_token

router = APIRouter()

async def get_db():
    from server import db
    return db

async def get_current_user(authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = authorization.replace("Bearer ", "")
    payload = verify_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user_id = payload.get('user_id')
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    return user

@router.get("/balance")
async def get_balance(user: dict = Depends(get_current_user)):
    return {
        "user_id": user['id'],
        "username": user['username'],
        "balance": user.get('balance', 0.0)
    }

@router.get("/logs")
async def get_wallet_logs(user: dict = Depends(get_current_user), db: AsyncIOMotorDatabase = Depends(get_db)):
    logs = await db.wallet_logs.find({"user_id": user['id']}, {"_id": 0}).sort("timestamp", -1).to_list(100)
    return logs

@router.post("/deduct")
async def deduct_balance(amount: float = 1.0, description: str = "Message sent", user_id: str = None, db: AsyncIOMotorDatabase = Depends(get_db)):
    """Internal endpoint for WhatsApp service to deduct balance"""
    if not user_id:
        raise HTTPException(status_code=400, detail="User ID required")
    
    user = await db.users.find_one({"id": user_id})
    if not user:
        # If user not found, just return success (don't fail message sending)
        return {"balance": 0, "message": "User not found but message sent"}
    
    current_balance = user.get('balance', 0.0)
    if current_balance < amount:
        # If insufficient balance, still return success (message already sent)
        return {"balance": current_balance, "message": "Insufficient balance but message sent"}
    
    new_balance = current_balance - amount
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"balance": new_balance}}
    )
    
    # Log wallet transaction
    wallet_log = WalletLog(
        user_id=user_id,
        amount=amount,
        type="deduct",
        description=description
    )
    wallet_dict = wallet_log.model_dump()
    wallet_dict['timestamp'] = wallet_dict['timestamp'].isoformat()
    await db.wallet_logs.insert_one(wallet_dict)
    
    return {"balance": new_balance, "message": "Balance deducted"}
