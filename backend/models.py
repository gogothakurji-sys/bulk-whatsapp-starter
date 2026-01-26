from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
import uuid

# User Models
class UserBase(BaseModel):
    username: str
    phone: Optional[str] = None

class UserCreate(UserBase):
    password: str
    role: Optional[str] = "user"  # admin, master, user

class User(UserBase):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    password_hash: str
    role: str = "user"  # admin, master, user
    parent_id: Optional[str] = None  # For master->user, admin->master hierarchy
    balance: float = 0.0
    status: str = "active"  # active, blocked
    whatsapp_allowed: bool = True  # Admin/Master can disable
    whatsapp_connected: bool = False  # User WhatsApp connection status
    two_fa_enabled: bool = False
    two_fa_secret: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    # Legacy field for backward compatibility
    @property
    def is_admin(self) -> bool:
        return self.role == "admin"

class UserLogin(BaseModel):
    username: str
    password: str
    otp: Optional[str] = None

class UserResponse(BaseModel):
    id: str
    username: str
    phone: Optional[str]
    role: str
    parent_id: Optional[str]
    balance: float
    status: str
    whatsapp_allowed: bool
    whatsapp_connected: bool
    two_fa_enabled: bool
    
    # Legacy field for backward compatibility
    @property
    def is_admin(self) -> bool:
        return self.role == "admin"

# Wallet Models
class WalletLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    amount: float
    type: str  # add, deduct
    description: str = ""
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class WalletUpdate(BaseModel):
    user_id: str
    amount: float
    action: str  # add, deduct

# Message Models
class MessageCreate(BaseModel):
    number: str
    message: str

class MessageBulk(BaseModel):
    messages: List[MessageCreate]

class MessageLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    number: str
    message: str
    status: str  # sent, failed, pending
    timestamp: datetime = Field(default_factory=datetime.utcnow)

# Scheduled Message Models
class ScheduledMessageCreate(BaseModel):
    number: str
    message: str
    scheduled_time: datetime

class ScheduledMessage(ScheduledMessageCreate):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    status: str = "pending"  # pending, sent, failed
    created_at: datetime = Field(default_factory=datetime.utcnow)

# Activity Log
class ActivityLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    action: str
    details: str = ""
    timestamp: datetime = Field(default_factory=datetime.utcnow)

# Stats Models
class DashboardStats(BaseModel):
    total_users: int
    active_users: int
    blocked_users: int
    total_messages_today: int
    total_messages_all: int
    total_balance: float
