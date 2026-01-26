# WhatsApp Bulk Pro - Deployment Guide

## 🎉 System Status: READY ✅

All services are running successfully!

## 🔐 Login Credentials

### Admin Account
- **Username:** `gogo`
- **Password:** `Gogo@123`
- **Role:** Administrator
- **Privileges:** Full system access

### Test User Account
- **Username:** `testuser`
- **Password:** `Test@123`
- **Balance:** ₹100
- **Phone:** 919876543210

## 🌐 Access URLs

- **Frontend Application:** https://messagepro-32.preview.emergentagent.com
- **Backend API:** https://messagepro-32.preview.emergentagent.com/api
- **API Documentation:** https://messagepro-32.preview.emergentagent.com/api/docs (FastAPI Swagger)
- **WhatsApp Service:** Internal (http://localhost:3002)

## 📱 WhatsApp Setup (IMPORTANT!)

### Step 1: Get QR Code
Run this command to see the WhatsApp QR code:
```bash
tail -f /var/log/supervisor/whatsapp.out.log
```

### Step 2: Scan QR Code
1. Open WhatsApp on your phone
2. Go to Settings → Linked Devices
3. Tap "Link a Device"
4. Scan the QR code from the terminal
5. Session will be saved automatically

### Step 3: Verify Connection
```bash
curl http://localhost:3002/status
```
Should show: `{"connected": true}`

## 🚀 Quick Start Guide

### For Admin Users

1. **Login** at frontend URL with admin credentials
2. **Dashboard** shows:
   - Total users: 2
   - Active users: 2
   - Messages today: 0
   - Total balance: ₹100

3. **Create Users:**
   - Click "Create User" button
   - Enter username, password, phone
   - User created with ₹0 balance

4. **Manage Balance:**
   - Select user → Click "Balance"
   - Enter amount → Click "+" to add or "-" to deduct
   - User can now send messages

5. **Bulk Upload:**
   - Use CSV format: `number,message`
   - Upload file
   - Messages sent automatically

### For Regular Users

1. **Login** at frontend URL with user credentials
2. **Send Single Message:**
   - Enter phone number (e.g., 919876543210)
   - Type message
   - Click "Send Message"
   - Balance deducted automatically

3. **Schedule Message:**
   - Go to "Schedule" tab
   - Enter number, message, and time
   - System sends automatically at scheduled time

4. **Bulk Upload:**
   - Go to "Bulk" tab
   - Upload CSV file
   - Format: `number,message`
   - All messages sent with anti-ban delay

5. **Enable 2FA:**
   - Go to "Security" tab
   - Click "Enable 2FA"
   - Scan QR with authenticator app
   - Enter OTP to verify

## 📊 CSV Format for Bulk Messages

Create a CSV file with this format:

```csv
number,message
919876543210,Hello! This is a test message.
918765432109,Welcome to our service!
917654321098,Your order is confirmed.
```

**Example file:** `/app/example_bulk_messages.csv`

## 🎨 Features Overview

### Authentication & Security ✅
- User login with JWT tokens
- Password hashing with bcrypt
- Two-Factor Authentication (2FA)
- QR code for 2FA setup
- Secure session management

### Admin Features ✅
- User management (create, block, unblock)
- Balance management (add, deduct)
- Password reset
- Dashboard statistics
- Bulk message upload
- Real-time monitoring

### User Features ✅
- Send single messages
- Schedule messages
- Bulk CSV upload
- Message history
- Wallet logs
- 2FA setup
- Balance tracking

### WhatsApp Integration ✅
- One-time QR scan
- Session persistence
- Auto-reconnect
- Anti-ban delays (2-4 seconds)
- Message status tracking
- Automatic balance deduction

## 📈 System Architecture

```
┌─────────────────────────────────────────┐
│         React Frontend (Port 3000)      │
│    Blue + Golden Theme · Responsive     │
└──────────────────┬──────────────────────┘
                   │
                   ↓
┌─────────────────────────────────────────┐
│      FastAPI Backend (Port 8001)        │
│   MongoDB · JWT · 2FA · Scheduler       │
└──────────────────┬──────────────────────┘
                   │
                   ↓
┌─────────────────────────────────────────┐
│   WhatsApp Service (Port 3002)          │
│   Node.js · Baileys · Session Save      │
└─────────────────────────────────────────┘
```

## 🛠️ Service Management

### Check All Services
```bash
sudo supervisorctl status
```

### Restart Services
```bash
sudo supervisorctl restart backend
sudo supervisorctl restart frontend
sudo supervisorctl restart whatsapp-service
sudo supervisorctl restart all
```

### View Logs
```bash
# Backend logs
tail -f /var/log/supervisor/backend.err.log

# WhatsApp logs (with QR code)
tail -f /var/log/supervisor/whatsapp.out.log

# Frontend logs
tail -f /var/log/supervisor/frontend.err.log
```

## 🧪 API Testing

### Health Check
```bash
curl http://localhost:8001/api/
# Response: {"message":"WhatsApp Bulk Pro Backend Running ✅"}
```

### Login
```bash
curl -X POST http://localhost:8001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"gogo","password":"Gogo@123"}'
```

### Get Stats (requires token)
```bash
TOKEN="your_access_token_here"
curl http://localhost:8001/api/admin/stats \
  -H "Authorization: Bearer $TOKEN"
```

## 💡 Tips & Best Practices

### Message Sending
- Always check balance before sending
- Use anti-ban delays for bulk messages
- CSV format must be exact: `number,message`
- Phone numbers with country code (e.g., 919876543210)

### Security
- Enable 2FA for important accounts
- Change default admin password
- Don't share QR code session
- Keep WhatsApp app active on phone

### Performance
- Bulk messages sent with 2-4 second delays
- Scheduled messages checked every minute
- Session saved automatically
- Auto-reconnect on disconnect

## 🎯 Feature Checklist

✅ **Backend (FastAPI)**
- [x] User authentication
- [x] 2FA with QR code
- [x] Admin routes
- [x] Wallet system
- [x] Message APIs
- [x] Scheduled messages
- [x] MongoDB integration

✅ **WhatsApp Service (Node.js)**
- [x] Baileys integration
- [x] QR code generation
- [x] Session persistence
- [x] Auto-reconnect
- [x] Anti-ban delays
- [x] Balance deduction

✅ **Frontend (React)**
- [x] Blue + Golden theme
- [x] Admin dashboard
- [x] User dashboard
- [x] Login with 2FA
- [x] Message sending
- [x] Bulk upload
- [x] Scheduled messages
- [x] History & logs

## 🔍 Troubleshooting

### WhatsApp Not Connected?
1. Check logs: `tail -f /var/log/supervisor/whatsapp.out.log`
2. Look for QR code in terminal
3. Scan with WhatsApp mobile app
4. Wait for "✅ WhatsApp Connected Successfully!"

### Backend Not Responding?
1. Check status: `sudo supervisorctl status backend`
2. View logs: `tail -f /var/log/supervisor/backend.err.log`
3. Restart: `sudo supervisorctl restart backend`

### Frontend Not Loading?
1. Check status: `sudo supervisorctl status frontend`
2. View logs: `tail -f /var/log/supervisor/frontend.err.log`
3. Restart: `sudo supervisorctl restart frontend`

### Balance Not Deducting?
1. Check WhatsApp connection
2. Verify backend is running
3. Check wallet logs in user dashboard

## 📞 Support Commands

```bash
# Check all services
sudo supervisorctl status

# Restart everything
sudo supervisorctl restart all

# View backend logs
tail -f /var/log/supervisor/backend.err.log

# View WhatsApp logs (QR code here)
tail -f /var/log/supervisor/whatsapp.out.log

# Test backend API
curl http://localhost:8001/api/

# Check WhatsApp status
curl http://localhost:3002/status
```

## 🎊 Success Indicators

When everything is working correctly:

✅ `sudo supervisorctl status` shows all RUNNING  
✅ `curl http://localhost:8001/api/` returns success message  
✅ `curl http://localhost:3002/status` shows connected: true  
✅ Frontend loads at preview URL  
✅ Can login with admin credentials  
✅ Dashboard shows correct statistics  
✅ WhatsApp QR scanned and connected  

## 🎯 Next Steps

1. **Scan WhatsApp QR Code** (most important!)
2. **Login as Admin** and explore dashboard
3. **Create test user** and add balance
4. **Send test message** to verify everything works
5. **Enable 2FA** for security
6. **Upload CSV** for bulk testing
7. **Schedule message** to test scheduler

---

## 📝 Quick Reference

| Feature | Command/Action |
|---------|---------------|
| Admin Login | gogo / Gogo@123 |
| Test User | testuser / Test@123 |
| Frontend URL | https://messagepro-32.preview.emergentagent.com |
| View QR Code | `tail -f /var/log/supervisor/whatsapp.out.log` |
| Restart All | `sudo supervisorctl restart all` |
| Check Status | `sudo supervisorctl status` |
| CSV Format | number,message |
| Per Message | ₹1 |

---

**System Ready! 🚀 Start by scanning the WhatsApp QR code!**
