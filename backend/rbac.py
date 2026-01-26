"""
Role-based access control middleware and utilities
"""
from fastapi import HTTPException, Header
from typing import Optional
import os

def verify_token(token: str):
    """Verify JWT token"""
    from jose import jwt, JWTError
    SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-in-production")
    ALGORITHM = "HS256"
    
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError:
        return None

async def get_current_user_from_token(authorization: Optional[str] = Header(None), db = None):
    """Get current user from authorization token"""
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
    
    if user.get('status') == 'blocked':
        raise HTTPException(status_code=403, detail="Account is blocked")
    
    return user

async def require_admin(authorization: Optional[str] = Header(None), db = None):
    """Require admin role"""
    user = await get_current_user_from_token(authorization, db)
    
    if user.get('role') != 'admin':
        raise HTTPException(status_code=403, detail="Admin access required")
    
    return user

async def require_master_or_admin(authorization: Optional[str] = Header(None), db = None):
    """Require master or admin role"""
    user = await get_current_user_from_token(authorization, db)
    
    if user.get('role') not in ['admin', 'master']:
        raise HTTPException(status_code=403, detail="Master or Admin access required")
    
    return user

async def get_user_hierarchy(user_id: str, db):
    """Get all users under a user in hierarchy"""
    user = await db.users.find_one({"id": user_id})
    if not user:
        return []
    
    role = user.get('role')
    
    if role == 'admin':
        # Admin can see everyone
        return await db.users.find({}).to_list(10000)
    elif role == 'master':
        # Master can see their users
        users = await db.users.find({"parent_id": user_id}).to_list(10000)
        return users
    else:
        # Regular user can only see themselves
        return [user]

async def can_manage_user(manager_id: str, target_user_id: str, db) -> bool:
    """Check if manager can manage target user"""
    manager = await db.users.find_one({"id": manager_id})
    target = await db.users.find_one({"id": target_user_id})
    
    if not manager or not target:
        return False
    
    manager_role = manager.get('role')
    
    # Admin can manage everyone
    if manager_role == 'admin':
        return True
    
    # Master can manage their direct users
    if manager_role == 'master':
        return target.get('parent_id') == manager_id
    
    # Regular users can't manage anyone
    return False
