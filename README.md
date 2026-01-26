# WhatsApp Bulk Pro - Complete System

## 🎯 Overview
Complete WhatsApp Bulk Messaging System with FastAPI backend, Node.js WhatsApp service, and React frontend with Blue + Golden theme.

## ✨ Features

### 🔐 Authentication & Security
- User registration & login
- Two-Factor Authentication (2FA) with QR code
- Admin & User roles
- Secure password hashing

### 💰 Wallet System
- Balance management
- Transaction logs
- Add/Deduct balance (Admin)
- ₹1 per message pricing

### 📱 WhatsApp Integration
- QR code scan once → session saved
- Auto-reconnect on disconnect
- Anti-ban delays between messages
- Message status tracking

### 📨 Messaging Features
- Send single messages
- Bulk CSV upload
- Scheduled messages
- Message history
- Real-time status updates

### 👨‍💼 Admin Features
- User management
- Block/Unblock users
- Balance management
- Dashboard with statistics
- Reset user passwords
- Create new users

### 👤 User Features
- Send messages
- Schedule messages
- Upload CSV for bulk sending
- View message history
- Enable/Disable 2FA
- Wallet transaction history

## 🏗️ Architecture

```
┌─────────────────┐
│  React Frontend │  (Port 3000)
│  Blue + Golden  │
└────────┬────────┘
         │
         ↓
┌─────────────────┐
│ FastAPI Backend │  (Port 8001)
│   MongoDB       │
└────────┬────────┘
         │
         ↓
┌─────────────────┐
│ WhatsApp Service│  (Port 3002)
│   Node.js       │
│   Baileys       │
└─────────────────┘
```

## 📁 Project Structure

```
/app/
├── backend/
│   ├── server.py              # Main FastAPI app
│   ├── models.py              # Pydantic models
│   ├── utils.py               # Security utils
│   ├── routes/
│   │   ├── auth.py            # Authentication routes
│   │   ├── admin.py           # Admin routes
│   │   ├── wallet.py          # Wallet routes
│   │   └── messages.py        # Message routes
│   └── requirements.txt
│
├── whatsapp-service/
│   ├── index.js               # WhatsApp service
│   ├── controllers/
│   │   └── messageController.js
│   ├── utils/
│   │   └── antiBan.js
│   ├── session/               # Saved WhatsApp session
│   └── package.json
│
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── Login.jsx
    │   │   ├── AdminDashboard.jsx
    │   │   └── UserDashboard.jsx
    │   ├── utils/
    │   │   └── api.js
    │   ├── theme.css          # Blue + Golden theme
    │   └── App.js
    └── package.json
```

## 🚀 Getting Started

### 1. WhatsApp QR Scan

Check WhatsApp service logs for QR code:
```bash
tail -f /var/log/supervisor/whatsapp.out.log
```

Scan the QR code with your WhatsApp mobile app. Session will be saved automatically.

### 2. Default Admin Login

- **Username:** gogo
- **Password:** Gogo@123

### 3. Access URLs

- **Frontend:** https://messagepro-32.preview.emergentagent.com
- **Backend API:** https://messagepro-32.preview.emergentagent.com/api
- **WhatsApp Service:** http://localhost:3002

## 📝 How to Use

### For Admin

1. Login with admin credentials
2. Dashboard shows:
   - Total users
   - Active users
   - Messages sent today
   - Total balance
3. **Create Users:** Create new user accounts
4. **Manage Users:** 
   - Block/Unblock users
   - Add/Deduct balance
   - Reset passwords
5. **Bulk Upload:** Upload CSV file for bulk messaging

### For Users

1. Login with user credentials
2. **Send Message:** Send single WhatsApp message
3. **Schedule Message:** Schedule message for later
4. **Bulk Upload:** Upload CSV file (format: number,message)
5. **View History:** Check sent messages
6. **Enable 2FA:** Secure your account with 2FA

## 📊 CSV Format for Bulk Upload

```csv
number,message
919876543210,Hello from WhatsApp Bulk Pro!
918765432109,Your message here
```

## 🎨 Theme Colors

- **Primary Blue:** #0056d2
- **Golden:** #ffd700
- **Dark Blue:** #003d99
- **Light Golden:** #fff9e6

## 🔒 Security Features

- Password hashing with bcrypt
- JWT tokens for authentication
- 2FA with TOTP (Time-based One-Time Password)
- QR code generation for 2FA setup
- Secure session management

## 💾 Database Collections

MongoDB collections:
- `users` - User accounts
- `wallet_logs` - Wallet transactions
- `message_logs` - Message history
- `scheduled_messages` - Scheduled messages
- `activity_logs` - System activities

## 📱 WhatsApp Service Features

- Session persistence (no repeated QR scans)
- Auto-reconnect on disconnect
- Anti-ban delays (2-4 seconds between messages)
- Message delivery confirmation
- Automatic balance deduction

## 🛠️ Troubleshooting

### WhatsApp Not Connected?
```bash
# Check logs
tail -f /var/log/supervisor/whatsapp.out.log

# Restart service
sudo supervisorctl restart whatsapp-service
```

### Backend Issues?
```bash
# Check logs
tail -f /var/log/supervisor/backend.err.log

# Restart backend
sudo supervisorctl restart backend
```

### Frontend Not Loading?
```bash
# Check logs
tail -f /var/log/supervisor/frontend.err.log

# Restart frontend
sudo supervisorctl restart frontend
```

## 🎯 API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login
- `POST /api/auth/enable-2fa` - Enable 2FA
- `POST /api/auth/verify-2fa` - Verify 2FA

### Admin
- `GET /api/admin/users` - List all users
- `POST /api/admin/create-user` - Create user
- `POST /api/admin/toggle-block` - Block/Unblock user
- `POST /api/admin/update-balance` - Update balance
- `GET /api/admin/stats` - Dashboard statistics

### Messages
- `POST /api/messages/send` - Send single message
- `POST /api/messages/bulk-send` - Bulk upload
- `POST /api/messages/schedule` - Schedule message
- `GET /api/messages/history` - Message history

### Wallet
- `GET /api/wallet/balance` - Get balance
- `GET /api/wallet/logs` - Wallet logs

## 📈 Scheduled Messages

System automatically processes scheduled messages every minute. Messages are sent when:
- Scheduled time arrives
- User has sufficient balance
- WhatsApp service is connected

## 🎊 Success Indicators

✅ All services running  
✅ WhatsApp connected (after QR scan)  
✅ Admin user created  
✅ Database connected  
✅ Frontend accessible  
✅ API responding  

## 📞 Support

For issues or questions, check the logs:
- Backend: `/var/log/supervisor/backend.err.log`
- WhatsApp: `/var/log/supervisor/whatsapp.out.log`
- Frontend: `/var/log/supervisor/frontend.err.log`

## 🎨 Features Summary

✅ **Authentication:** Login, 2FA, Password Reset  
✅ **Admin Panel:** User Management, Balance Control  
✅ **Messaging:** Single, Bulk, Scheduled  
✅ **Wallet:** Transaction Logs, Balance Management  
✅ **WhatsApp:** QR Once, Auto-reconnect, Anti-ban  
✅ **UI:** Blue + Golden Theme, Responsive  
✅ **Security:** JWT, Bcrypt, 2FA  

---

**Made with ❤️ - WhatsApp Bulk Pro**
