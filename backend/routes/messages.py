from fastapi import APIRouter, HTTPException, Depends, Header, UploadFile, File
from motor.motor_asyncio import AsyncIOMotorDatabase
from typing import Optional, List
import requests
import csv
import io
from datetime import datetime
import sys
import os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from models import MessageCreate, MessageLog, ScheduledMessageCreate, ScheduledMessage, ActivityLog
from utils import verify_token

router = APIRouter()

WHATSAPP_SERVICE_URL = "http://localhost:3002"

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
    
    if user.get('status') == 'blocked':
        raise HTTPException(status_code=403, detail="Account is blocked")
    
    return user

@router.post("/send")
async def send_message(message_data: MessageCreate, user: dict = Depends(get_current_user), db: AsyncIOMotorDatabase = Depends(get_db)):
    # Check balance
    if user.get('balance', 0.0) < 1.0:
        raise HTTPException(status_code=400, detail="Insufficient balance")
    
    # First deduct balance
    current_balance = user.get('balance', 0.0)
    new_balance = current_balance - 1.0
    await db.users.update_one(
        {"id": user['id']},
        {"$set": {"balance": new_balance}}
    )
    
    # Log wallet transaction
    from models import WalletLog
    wallet_log = WalletLog(
        user_id=user['id'],
        amount=1.0,
        type="deduct",
        description=f"Message to {message_data.number}"
    )
    wallet_dict = wallet_log.model_dump()
    wallet_dict['timestamp'] = wallet_dict['timestamp'].isoformat()
    await db.wallet_logs.insert_one(wallet_dict)
    
    # Now try to send message
    status = "sent"
    try:
        # Send to WhatsApp service
        response = requests.post(
            f"{WHATSAPP_SERVICE_URL}/send-message",
            json={
                "user_id": user['id'],
                "number": message_data.number,
                "message": message_data.message
            },
            timeout=10
        )
        
        if response.status_code != 200:
            status = "failed"
    except Exception as e:
        status = "failed"
        print(f"Error sending message: {e}")
    
    # Log message with correct status
    message_log = MessageLog(
        user_id=user['id'],
        number=message_data.number,
        message=message_data.message,
        status=status
    )
    log_dict = message_log.model_dump()
    log_dict['timestamp'] = log_dict['timestamp'].isoformat()
    await db.message_logs.insert_one(log_dict)
    
    # Log activity
    activity = ActivityLog(
        user_id=user['id'],
        action="send_message",
        details=f"Message to {message_data.number} - Status: {status}"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {
        "status": status, 
        "message": "Message sent successfully!" if status == "sent" else "Failed to send message",
        "balance": new_balance
    }

@router.post("/bulk-send")
async def bulk_send(file: UploadFile = File(...), user: dict = Depends(get_current_user), db: AsyncIOMotorDatabase = Depends(get_db)):
    # Read CSV file
    contents = await file.read()
    decoded = contents.decode('utf-8')
    csv_reader = csv.DictReader(io.StringIO(decoded))
    
    success_count = 0
    fail_count = 0
    
    for row in csv_reader:
        number = row.get('number') or row.get('phone')
        message = row.get('message')
        
        if not number or not message:
            fail_count += 1
            continue
        
        # Check balance
        current_user = await db.users.find_one({"id": user['id']})
        if current_user.get('balance', 0.0) < 1.0:
            fail_count += 1
            continue
        
        try:
            # Send to WhatsApp service
            response = requests.post(
                f"{WHATSAPP_SERVICE_URL}/send-message",
                json={
                    "user_id": user['id'],
                    "number": number,
                    "message": message
                },
                timeout=10
            )
            
            if response.status_code == 200:
                success_count += 1
                status = "sent"
            else:
                fail_count += 1
                status = "failed"
        except Exception as e:
            fail_count += 1
            status = "failed"
            print(f"Error sending message: {e}")
        
        # Log message
        message_log = MessageLog(
            user_id=user['id'],
            number=number,
            message=message,
            status=status
        )
        log_dict = message_log.model_dump()
        log_dict['timestamp'] = log_dict['timestamp'].isoformat()
        await db.message_logs.insert_one(log_dict)
    
    # Log activity
    activity = ActivityLog(
        user_id=user['id'],
        action="bulk_send",
        details=f"Bulk send: {success_count} sent, {fail_count} failed"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {
        "success": success_count,
        "failed": fail_count,
        "message": f"Sent {success_count} messages, {fail_count} failed"
    }

@router.post("/schedule")
async def schedule_message(schedule_data: ScheduledMessageCreate, user: dict = Depends(get_current_user), db: AsyncIOMotorDatabase = Depends(get_db)):
    # Create scheduled message
    scheduled = ScheduledMessage(
        user_id=user['id'],
        number=schedule_data.number,
        message=schedule_data.message,
        scheduled_time=schedule_data.scheduled_time,
        status="pending"
    )
    
    scheduled_dict = scheduled.model_dump()
    scheduled_dict['scheduled_time'] = scheduled_dict['scheduled_time'].isoformat()
    scheduled_dict['created_at'] = scheduled_dict['created_at'].isoformat()
    
    await db.scheduled_messages.insert_one(scheduled_dict)
    
    # Log activity
    activity = ActivityLog(
        user_id=user['id'],
        action="schedule_message",
        details=f"Scheduled message to {schedule_data.number} at {schedule_data.scheduled_time}"
    )
    activity_dict = activity.model_dump()
    activity_dict['timestamp'] = activity_dict['timestamp'].isoformat()
    await db.activity_logs.insert_one(activity_dict)
    
    return {"message": "Message scheduled successfully", "id": scheduled.id}

@router.get("/history")
async def get_message_history(user: dict = Depends(get_current_user), db: AsyncIOMotorDatabase = Depends(get_db)):
    messages = await db.message_logs.find({"user_id": user['id']}, {"_id": 0}).sort("timestamp", -1).to_list(100)
    return messages

@router.get("/scheduled")
async def get_scheduled_messages(user: dict = Depends(get_current_user), db: AsyncIOMotorDatabase = Depends(get_db)):
    messages = await db.scheduled_messages.find({"user_id": user['id'], "status": "pending"}, {"_id": 0}).sort("scheduled_time", 1).to_list(100)
    return messages
