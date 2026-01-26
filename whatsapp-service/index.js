const express = require('express');
const makeWASocket = require('@whiskeysockets/baileys').default;
const { useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const QRCode = require('qrcode');
const pino = require('pino');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());

// Store active connections per user
const activeSockets = new Map();
const qrCodes = new Map();

const logger = pino({ level: 'silent' });
const BACKEND_URL = 'http://localhost:8001';

// Delay function for anti-ban
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Connect WhatsApp for specific user
async function connectWhatsAppForUser(userId) {
    try {
        const sessionPath = `./sessions/${userId}`;
        
        // Create session directory if not exists
        if (!fs.existsSync(sessionPath)) {
            fs.mkdirSync(sessionPath, { recursive: true });
        }
        
        const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
        
        const sock = makeWASocket({
            auth: state,
            printQRInTerminal: false,
            logger: logger,
            browser: Browsers.ubuntu('Chrome'),
            connectTimeoutMs: 60000,
            defaultQueryTimeoutMs: undefined,
            keepAliveIntervalMs: 10000,
            getMessage: async () => { return { conversation: 'Hi' } }
        });

        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;
            
            if (qr) {
                console.log(`📱 QR Code generated for user: ${userId}`);
                
                // Generate QR code image
                try {
                    const qrImage = await QRCode.toDataURL(qr);
                    qrCodes.set(userId, qrImage);
                } catch (err) {
                    console.error('QR generation error:', err);
                }
            }
            
            if (connection === 'close') {
                const statusCode = lastDisconnect?.error?.output?.statusCode;
                const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
                
                console.log(`⚠️  User ${userId} connection closed. Code:`, statusCode);
                
                // Update database
                try {
                    await axios.post(`${BACKEND_URL}/api/whatsapp/update-status`, {
                        user_id: userId,
                        connected: false
                    });
                } catch (err) {
                    console.error('Failed to update DB:', err.message);
                }
                
                activeSockets.delete(userId);
                qrCodes.delete(userId);
                
                if (shouldReconnect) {
                    console.log(`🔄 Auto-reconnecting user ${userId} in 5s...`);
                    setTimeout(() => connectWhatsAppForUser(userId), 5000);
                }
            }
            
            if (connection === 'connecting') {
                console.log(`🔗 User ${userId} connecting...`);
            }
            
            if (connection === 'open') {
                console.log(`✅ User ${userId} WhatsApp connected!`);
                activeSockets.set(userId, sock);
                qrCodes.delete(userId);
                
                // Update database
                try {
                    await axios.post(`${BACKEND_URL}/api/whatsapp/update-status`, {
                        user_id: userId,
                        connected: true
                    });
                } catch (err) {
                    console.error('Failed to update DB:', err.message);
                }
            }
        });

        return sock;
    } catch (error) {
        console.error(`❌ Error connecting user ${userId}:`, error.message);
        throw error;
    }
}

// API: Get QR code for user
app.get('/qr/:userId', async (req, res) => {
    const { userId } = req.params;
    
    // Check if user is allowed to connect
    try {
        const response = await axios.get(`${BACKEND_URL}/api/whatsapp/check-permission/${userId}`);
        if (!response.data.allowed) {
            return res.json({ 
                connected: false, 
                error: 'WhatsApp not allowed by admin/master',
                allowed: false
            });
        }
    } catch (err) {
        console.error('Permission check failed:', err.message);
    }
    
    // If already connected
    if (activeSockets.has(userId)) {
        return res.json({ connected: true });
    }
    
    // If QR exists, return it
    if (qrCodes.has(userId)) {
        return res.json({ 
            connected: false, 
            qr: qrCodes.get(userId),
            allowed: true
        });
    }
    
    // Start connection process
    try {
        connectWhatsAppForUser(userId);
        
        // Wait a bit for QR to generate
        await delay(2000);
        
        if (qrCodes.has(userId)) {
            return res.json({ 
                connected: false, 
                qr: qrCodes.get(userId),
                allowed: true
            });
        } else {
            return res.json({ 
                connected: false, 
                message: 'Generating QR...',
                allowed: true
            });
        }
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

// API: Disconnect user WhatsApp
app.post('/disconnect/:userId', async (req, res) => {
    const { userId } = req.params;
    
    if (!activeSockets.has(userId)) {
        return res.json({ message: 'Not connected' });
    }
    
    try {
        const sock = activeSockets.get(userId);
        await sock.logout();
        activeSockets.delete(userId);
        qrCodes.delete(userId);
        
        // Delete session folder
        const sessionPath = `./sessions/${userId}`;
        if (fs.existsSync(sessionPath)) {
            fs.rmSync(sessionPath, { recursive: true, force: true });
        }
        
        // Update database
        await axios.post(`${BACKEND_URL}/api/whatsapp/update-status`, {
            user_id: userId,
            connected: false
        });
        
        res.json({ message: 'Disconnected successfully', success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API: Send Message
app.post('/send-message', async (req, res) => {
    const { user_id, number, message } = req.body;
    
    if (!number || !message || !user_id) {
        return res.status(400).json({ error: 'user_id, number & message required' });
    }
    
    if (!activeSockets.has(user_id)) {
        return res.status(503).json({ 
            error: 'WhatsApp not connected',
            message: 'Please connect WhatsApp first'
        });
    }

    try {
        const sock = activeSockets.get(user_id);
        
        // Anti-ban delay
        await delay(Math.floor(Math.random() * 3000) + 2000);
        
        // Format WhatsApp JID
        const jid = number.includes('@s.whatsapp.net') 
            ? number 
            : number.replace(/[^0-9]/g, '') + '@s.whatsapp.net';
        
        // Send message
        await sock.sendMessage(jid, { text: message });
        
        console.log(`✅ Message sent to ${number} | User: ${user_id}`);
        
        res.json({ status: 'sent', message: 'Message sent successfully ✅' });
    } catch (err) {
        console.error('❌ Error sending message:', err);
        res.status(500).json({ error: 'Failed to send message', details: err.message });
    }
});

// API: Check connection status
app.get('/status/:userId', (req, res) => {
    const { userId } = req.params;
    const connected = activeSockets.has(userId);
    const hasQr = qrCodes.has(userId);
    
    res.json({ 
        connected,
        has_qr: hasQr,
        message: connected ? 'Connected' : (hasQr ? 'QR available' : 'Not connected')
    });
});

// API: Health check
app.get('/health', (req, res) => {
    res.json({ 
        status: 'healthy',
        active_connections: activeSockets.size,
        pending_qrs: qrCodes.size
    });
});

// Create sessions directory
if (!fs.existsSync('./sessions')) {
    fs.mkdirSync('./sessions', { recursive: true });
}

// Start Express server
const PORT = 3002;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n✅ Multi-User WhatsApp Service running on port ${PORT}`);
    console.log(`📡 Endpoints:`);
    console.log(`   - GET  /qr/:userId - Get QR code for user`);
    console.log(`   - POST /disconnect/:userId - Disconnect user`);
    console.log(`   - GET  /status/:userId - Check user status`);
    console.log(`   - POST /send-message - Send message`);
    console.log(`\n🔥 Ready for multi-user WhatsApp connections!\n`);
});
