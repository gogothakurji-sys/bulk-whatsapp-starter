from fastapi import APIRouter, HTTPException, Depends, Header
from motor.motor_asyncio import AsyncIOMotorDatabase
from typing import Optional
from datetime import datetime, timedelta
import sys
import os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from models import UserCreate, UserLogin, User, UserResponse, ActivityLog
from utils import hash_password, verify_password, create_access_token, generate_2fa_secret, verify_2fa_token, generate_2fa_qr

router = APIRouter()

# Dependency to get database
async def get_db():
    from server import db
    return db

@router.post("/register")
async def register(user_data: UserCreate, db: AsyncIOMotorDatabase = Depends(get_db)):
    # Check if username exists
    existing = await db.users.find_one({"username": user_data.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    # Create user
    user = User(
        username=user_data.username,
        phone=user_data.phone,
        password_hash=hash_password(user_data.password),
        is_admin=False,
        balance=0.0,
        status="active"
    )
    
    user_dict = user.model_dump()
    user_dict['created_at'] = user_dict['created_at'].isoformat()
    
    await db.users.insert_one(user_dict)
    
    # Log activity
    activity = ActivityLog(
        user_id=user.id,
        action="register",
        details=f"User {user.username} registered"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {"message": "User created successfully", "user_id": user.id}

@router.post("/login")
async def login(credentials: UserLogin, db: AsyncIOMotorDatabase = Depends(get_db)):
    # Find user
    user_doc = await db.users.find_one({"username": credentials.username})
    if not user_doc:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Verify password
    if not verify_password(credentials.password, user_doc['password_hash']):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Check if account is blocked
    if user_doc.get('status') == 'blocked':
        raise HTTPException(status_code=403, detail="Account is blocked")
    
    # Check 2FA if enabled
    if user_doc.get('two_fa_enabled', False):
        if not credentials.otp:
            return {"requires_2fa": True, "message": "Please provide OTP"}
        
        if not verify_2fa_token(user_doc['two_fa_secret'], credentials.otp):
            raise HTTPException(status_code=401, detail="Invalid OTP")
    
    # Create access token
    access_token = create_access_token(
        data={
            "sub": user_doc['username'], 
            "user_id": user_doc['id'], 
            "role": user_doc.get('role', 'user'),
            "is_admin": user_doc.get('role') == 'admin'  # Backward compatibility
        }
    )
    
    # Log activity
    activity = ActivityLog(
        user_id=user_doc['id'],
        action="login",
        details=f"User {user_doc['username']} logged in"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user_doc['id'],
            "username": user_doc['username'],
            "role": user_doc.get('role', 'user'),
            "is_admin": user_doc.get('role') == 'admin',  # Backward compatibility
            "balance": user_doc.get('balance', 0.0),
            "two_fa_enabled": user_doc.get('two_fa_enabled', False),
            "whatsapp_allowed": user_doc.get('whatsapp_allowed', True),
            "whatsapp_connected": user_doc.get('whatsapp_connected', False)
        }
    }

@router.post("/enable-2fa")
async def enable_2fa(authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    from utils import verify_token
    token = authorization.replace("Bearer ", "")
    payload = verify_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user_id = payload.get('user_id')
    user_doc = await db.users.find_one({"id": user_id})
    if not user_doc:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Generate 2FA secret
    secret = generate_2fa_secret()
    qr_code = generate_2fa_qr(user_doc['username'], secret)
    
    # Update user with 2FA secret (but not enabled yet)
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"two_fa_secret": secret}}
    )
    
    return {
        "secret": secret,
        "qr_code": qr_code,
        "message": "Scan QR code with authenticator app and verify with OTP"
    }

@router.post("/verify-2fa")
async def verify_2fa_setup(otp: str, authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    from utils import verify_token
    token = authorization.replace("Bearer ", "")
    payload = verify_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user_id = payload.get('user_id')
    user_doc = await db.users.find_one({"id": user_id})
    if not user_doc:
        raise HTTPException(status_code=404, detail="User not found")
    
    secret = user_doc.get('two_fa_secret')
    if not secret:
        raise HTTPException(status_code=400, detail="2FA not initiated")
    
    if not verify_2fa_token(secret, otp):
        raise HTTPException(status_code=401, detail="Invalid OTP")
    
    # Enable 2FA
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"two_fa_enabled": True}}
    )
    
    return {"message": "2FA enabled successfully"}

@router.post("/disable-2fa")
async def disable_2fa(otp: str, authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    from utils import verify_token
    token = authorization.replace("Bearer ", "")
    payload = verify_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user_id = payload.get('user_id')
    user_doc = await db.users.find_one({"id": user_id})
    if not user_doc or not user_doc.get('two_fa_enabled'):
        raise HTTPException(status_code=400, detail="2FA not enabled")
    
    if not verify_2fa_token(user_doc['two_fa_secret'], otp):
        raise HTTPException(status_code=401, detail="Invalid OTP")
    
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"two_fa_enabled": False, "two_fa_secret": None}}
    )
    
    return {"message": "2FA disabled successfully"}

@router.post("/change-password")
async def change_password_authenticated(old_password: str, new_password: str, authorization: Optional[str] = Header(None), db: AsyncIOMotorDatabase = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    from utils import verify_token
    token = authorization.replace("Bearer ", "")
    payload = verify_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user_id = payload.get('user_id')
    user_doc = await db.users.find_one({"id": user_id})
    if not user_doc:
        raise HTTPException(status_code=404, detail="User not found")
    
    if not verify_password(old_password, user_doc['password_hash']):
        raise HTTPException(status_code=401, detail="Invalid old password")
    
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"password_hash": hash_password(new_password)}}
    )
    
    return {"message": "Password changed successfully"}
