#!/usr/bin/env python3
"""
Migration script to update existing users with new 3-tier role system
Run this once to migrate from old schema to new schema
"""

import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
import os
from dotenv import load_dotenv

load_dotenv('/app/backend/.env')

async def migrate_users():
    """Migrate existing users to new role-based system"""
    
    mongo_url = os.environ.get('MONGO_URL')
    client = AsyncIOMotorClient(mongo_url)
    db = client['whatsapp_bulk_db']
    
    print("🔄 Starting migration...")
    
    # Get all users
    users = await db.users.find({}).to_list(1000)
    
    updated_count = 0
    
    for user in users:
        updates = {}
        
        # Add role field if not exists
        if 'role' not in user:
            # Check if user was admin (old field: is_admin)
            if user.get('is_admin', False):
                updates['role'] = 'admin'
                print(f"✅ {user['username']} → ADMIN")
            else:
                updates['role'] = 'user'
                print(f"✅ {user['username']} → USER")
        
        # Add parent_id if not exists
        if 'parent_id' not in user:
            updates['parent_id'] = None
        
        # Add whatsapp_allowed if not exists
        if 'whatsapp_allowed' not in user:
            updates['whatsapp_allowed'] = True
        
        # Add whatsapp_connected if not exists  
        if 'whatsapp_connected' not in user:
            updates['whatsapp_connected'] = False
        
        # Update user if there are changes
        if updates:
            await db.users.update_one(
                {"id": user['id']},
                {"$set": updates}
            )
            updated_count += 1
    
    print(f"\n✅ Migration complete! Updated {updated_count} users.")
    print(f"📊 Total users in system: {len(users)}")
    
    # Show current user roles
    admin_count = await db.users.count_documents({"role": "admin"})
    master_count = await db.users.count_documents({"role": "master"})
    user_count = await db.users.count_documents({"role": "user"})
    
    print(f"\n👥 User Distribution:")
    print(f"   🔑 Admins: {admin_count}")
    print(f"   👔 Masters: {master_count}")
    print(f"   👤 Users: {user_count}")
    
    client.close()

if __name__ == "__main__":
    asyncio.run(migrate_users())
