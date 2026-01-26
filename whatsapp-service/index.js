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

// Connect to WhatsApp
async function connectToWhatsApp() {
    try {
        const { state, saveCreds } = await useMultiFileAuthState('./session');
        const { version } = await fetchLatestBaileysVersion();
        
        sock = makeWASocket({
            version,
            auth: state,
            printQRInTerminal: true,
            logger: logger,
            browser: ['WhatsApp Bulk Pro', 'Chrome', '10.0'],
            defaultQueryTimeoutMs: 60000,
        });

        // Save credentials
        sock.ev.on('creds.update', saveCreds);

        // Connection updates
        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;
            
            if (qr) {
                console.log('\n========================================');
                console.log('📱 SCAN WHATSAPP QR CODE NOW!');
                console.log('========================================\n');
                
                // Generate QR as image for frontend
                try {
                    qrCodeImage = await QRCode.toDataURL(qr);
                    console.log('✅ QR Code generated!');
                    console.log('👉 Access at: http://localhost:3002/qr-display');
                } catch (err) {
                    console.log('⚠️  QR generation error:', err.message);
                }
                
                console.log('\n📱 Steps to connect:');
                console.log('   1. Open WhatsApp on your phone');
                console.log('   2. Go to Settings → Linked Devices');
                console.log('   3. Tap "Link a Device"');
                console.log('   4. Scan QR from terminal or open: http://localhost:3002/qr-display');
                console.log('========================================\n');
            }
            
            if (connection === 'close') {
                const statusCode = lastDisconnect?.error?.output?.statusCode;
                const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
                
                console.log('⚠️  Connection closed. Code:', statusCode);
                
                if (shouldReconnect) {
                    console.log('🔄 Reconnecting in 5 seconds...');
                    setTimeout(() => connectToWhatsApp(), 5000);
                } else {
                    console.log('❌ Logged out. Restart service to get new QR.');
                    qrCodeImage = null;
                }
                isConnected = false;
            }
            
            if (connection === 'connecting') {
                console.log('🔗 Connecting to WhatsApp...');
            }
            
            if (connection === 'open') {
                console.log('\n✅✅✅ WHATSAPP CONNECTED SUCCESSFULLY! ✅✅✅\n');
                console.log('🎉 Ready to send messages!\n');
                isConnected = true;
                qrCodeImage = null;
            }
        });

    } catch (error) {
        console.error('❌ Error:', error.message);
        setTimeout(() => connectToWhatsApp(), 5000);
    }
}

// API: Send Message
app.post('/send-message', async (req, res) => {
    const { user_id, number, message } = req.body;
    
    if (!number || !message || !user_id) {
        return res.status(400).json({ error: 'user_id, number & message required' });
    }
    
    if (!isConnected || !sock) {
        return res.status(503).json({ 
            error: 'WhatsApp not connected', 
            qr_url: 'http://localhost:3002/qr-display',
            message: 'Please scan QR code first' 
        });
    }

    try {
        // Anti-ban delay
        await delay(Math.floor(Math.random() * 2000) + 2000);
        
        // Format number
        const jid = number.includes('@s.whatsapp.net') 
            ? number 
            : number.replace(/[^0-9]/g, '') + '@s.whatsapp.net';
        
        // Send message
        await sock.sendMessage(jid, { text: message });
        
        console.log(`✅ Message sent to ${number} | User: ${user_id}`);
        
        res.json({ status: 'sent', message: 'Message sent successfully ✅' });
    } catch (err) {
        console.error('❌ Send error:', err.message);
        res.status(500).json({ error: 'Failed to send', details: err.message });
    }
});

// API: Display QR Code (HTML page)
app.get('/qr-display', (req, res) => {
    if (qrCodeImage) {
        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>WhatsApp QR Code</title>
                <style>
                    body {
                        font-family: Arial, sans-serif;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        min-height: 100vh;
                        margin: 0;
                        background: linear-gradient(135deg, #0056d2 0%, #ffd700 100%);
                    }
                    .container {
                        background: white;
                        padding: 2rem;
                        border-radius: 1rem;
                        box-shadow: 0 10px 30px rgba(0,0,0,0.2);
                        text-align: center;
                    }
                    h1 {
                        color: #0056d2;
                        margin-bottom: 1rem;
                    }
                    img {
                        max-width: 400px;
                        border: 5px solid #ffd700;
                        border-radius: 1rem;
                        padding: 1rem;
                        background: white;
                    }
                    .steps {
                        margin-top: 1.5rem;
                        text-align: left;
                        background: #f0f0f0;
                        padding: 1rem;
                        border-radius: 0.5rem;
                    }
                    .steps li {
                        margin: 0.5rem 0;
                    }
                </style>
            </head>
            <body>
                <div class="container">
                    <h1>📱 Scan WhatsApp QR Code</h1>
                    <img src="${qrCodeImage}" alt="WhatsApp QR Code"/>
                    <div class="steps">
                        <h3>Steps to connect:</h3>
                        <ol>
                            <li>Open WhatsApp on your phone</li>
                            <li>Go to <strong>Settings → Linked Devices</strong></li>
                            <li>Tap <strong>"Link a Device"</strong></li>
                            <li>Scan this QR code</li>
                        </ol>
                    </div>
                    <p style="margin-top: 1rem; color: #666;">
                        Page will auto-refresh every 5 seconds
                    </p>
                </div>
                <script>
                    setTimeout(() => location.reload(), 5000);
                </script>
            </body>
            </html>
        `);
    } else if (isConnected) {
        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>WhatsApp Connected</title>
                <style>
                    body {
                        font-family: Arial;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        min-height: 100vh;
                        background: linear-gradient(135deg, #10b981 0%, #34d399 100%);
                        color: white;
                        text-align: center;
                    }
                    h1 { font-size: 3rem; }
                </style>
            </head>
            <body>
                <div>
                    <h1>✅ WhatsApp Connected!</h1>
                    <p style="font-size: 1.5rem;">Ready to send messages</p>
                </div>
            </body>
            </html>
        `);
    } else {
        res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Waiting for QR</title>
                <style>
                    body {
                        font-family: Arial;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        min-height: 100vh;
                        background: linear-gradient(135deg, #6b7280 0%, #9ca3af 100%);
                        color: white;
                        text-align: center;
                    }
                </style>
            </head>
            <body>
                <div>
                    <h1>⏳ Generating QR Code...</h1>
                    <p>Please wait, refreshing in 3 seconds...</p>
                </div>
                <script>
                    setTimeout(() => location.reload(), 3000);
                </script>
            </body>
            </html>
        `);
    }
});

// API: Get QR as JSON
app.get('/qr', (req, res) => {
    if (qrCodeImage) {
        res.json({ qr: qrCodeImage, connected: false });
    } else if (isConnected) {
        res.json({ connected: true, message: 'WhatsApp connected' });
    } else {
        res.json({ connected: false, message: 'Generating QR...' });
    }
});

// API: Status
app.get('/status', (req, res) => {
    res.json({ 
        connected: isConnected,
        has_qr: !!qrCodeImage,
        qr_url: qrCodeImage ? 'http://localhost:3002/qr-display' : null
    });
});

// API: Health
app.get('/health', (req, res) => {
    res.json({ 
        status: 'healthy', 
        whatsapp: isConnected ? 'connected' : 'disconnected'
    });
});

// Start
console.log('\n🚀 WhatsApp Bulk Pro Service Starting...\n');
connectToWhatsApp();

const PORT = 3002;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Service running on port ${PORT}`);
    console.log(`\n📡 Endpoints:`);
    console.log(`   🌐 http://localhost:3002/qr-display - View QR Code`);
    console.log(`   📊 http://localhost:3002/status - Connection status`);
    console.log(`   📱 http://localhost:3002/send-message - Send message\n`);
});
