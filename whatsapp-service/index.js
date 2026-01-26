const express = require('express');
const makeWASocket = require('@whiskeysockets/baileys').default;
const { useMultiFileAuthState, DisconnectReason, delay } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const pino = require('pino');

const app = express();
app.use(express.json());

let sock;
let isConnected = false;
let qrCodeData = null;

const logger = pino({ level: 'silent' });

// Connect to WhatsApp
async function connectToWhatsApp() {
    try {
        const { state, saveCreds } = await useMultiFileAuthState('./session');
        
        sock = makeWASocket({
            auth: state,
            printQRInTerminal: true,
            logger: logger,
            browser: ['WhatsApp Bulk Pro', 'Chrome', '10.0'],
            connectTimeoutMs: 60000,
            defaultQueryTimeoutMs: undefined,
            keepAliveIntervalMs: 10000,
            emitOwnEvents: true,
            getMessage: async () => { return { conversation: 'Hi' } }
        });

        // Save credentials on update
        sock.ev.on('creds.update', saveCreds);

        // Connection updates
        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;
            
            if (qr) {
                qrCodeData = qr;
                console.log('\n========================================');
                console.log('📱 WHATSAPP QR CODE - SCAN NOW!');
                console.log('========================================\n');
                qrcode.generate(qr, { small: true });
                console.log('\n========================================');
                console.log('Open WhatsApp on your phone');
                console.log('Go to: Settings → Linked Devices → Link a Device');
                console.log('Scan the QR code above');
                console.log('========================================\n');
            }
            
            if (connection === 'close') {
                const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
                console.log('⚠️  Connection closed.');
                
                if (lastDisconnect?.error?.output?.statusCode) {
                    console.log('Status code:', lastDisconnect.error.output.statusCode);
                }
                
                if (shouldReconnect) {
                    console.log('🔄 Reconnecting in 5 seconds...');
                    setTimeout(() => connectToWhatsApp(), 5000);
                } else {
                    console.log('❌ Logged out. Please restart service and scan QR again.');
                }
                isConnected = false;
            }
            
            if (connection === 'connecting') {
                console.log('🔗 Connecting to WhatsApp...');
            }
            
            if (connection === 'open') {
                console.log('\n✅✅✅ WhatsApp Connected Successfully! ✅✅✅\n');
                console.log('🎉 You can now send messages!\n');
                isConnected = true;
                qrCodeData = null;
            }
        });

        // Handle messages
        sock.ev.on('messages.upsert', () => {
            // Just to keep connection alive
        });

        return sock;
    } catch (error) {
        console.error('❌ Error in connectToWhatsApp:', error);
        setTimeout(() => connectToWhatsApp(), 5000);
    }
}

// API: Send Message
app.post('/send-message', async (req, res) => {
    const { user_id, number, message } = req.body;
    
    if (!number || !message || !user_id) {
        return res.status(400).json({ error: 'user_id, number & message required' });
    }
    
    if (!isConnected) {
        return res.status(503).json({ 
            error: 'WhatsApp not connected', 
            message: 'Please scan QR code first. Check logs: tail -f /var/log/supervisor/whatsapp.out.log' 
        });
    }

    try {
        // Anti-ban delay
        await delay(Math.floor(Math.random() * 3000) + 2000);
        
        // Format WhatsApp JID
        const jid = number.includes('@s.whatsapp.net') 
            ? number 
            : number.replace(/[^0-9]/g, '') + '@s.whatsapp.net';
        
        // Send message
        await sock.sendMessage(jid, { text: message });
        
        // Notify backend to deduct balance
        try {
            const axios = require('axios');
            await axios.post('http://localhost:8001/api/wallet/deduct', {
                user_id: user_id,
                amount: 1.0,
                description: 'Message sent'
            });
            console.log(`✅ Message sent to ${number}, balance deducted for user ${user_id}`);
        } catch (err) {
            console.log('⚠️  Balance deduction failed (message still sent):', err.message);
        }
        
        res.json({ status: 'sent', message: 'Message sent successfully ✅' });
    } catch (err) {
        console.error('❌ Error sending message:', err);
        res.status(500).json({ error: 'Failed to send message', details: err.message });
    }
});

// API: Get QR Code (for frontend display)
app.get('/qr', (req, res) => {
    if (qrCodeData) {
        res.json({ qr: qrCodeData, connected: false });
    } else if (isConnected) {
        res.json({ connected: true, message: 'WhatsApp already connected' });
    } else {
        res.json({ connected: false, message: 'Connecting... Please wait' });
    }
});

// API: Check connection status
app.get('/status', (req, res) => {
    res.json({ 
        connected: isConnected,
        status: isConnected ? 'connected' : 'disconnected',
        message: isConnected ? 'WhatsApp is connected' : 'Scan QR code to connect'
    });
});

// API: Health check
app.get('/health', (req, res) => {
    res.json({ 
        status: 'healthy', 
        whatsapp: isConnected ? 'connected' : 'disconnected',
        service: 'running'
    });
});

// API: Disconnect (for testing)
app.post('/disconnect', async (req, res) => {
    if (sock) {
        await sock.logout();
        res.json({ message: 'Disconnected successfully' });
    } else {
        res.json({ message: 'Not connected' });
    }
});

// Start WhatsApp connection
console.log('\n🚀 Starting WhatsApp Bulk Pro Service...\n');
connectToWhatsApp().catch(err => {
    console.error('❌ Fatal error:', err);
});

// Start Express server
const PORT = 3002;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n✅ WhatsApp Service running on port ${PORT}`);
    console.log(`📡 Endpoints:`);
    console.log(`   - GET  /status  - Check connection status`);
    console.log(`   - GET  /qr      - Get QR code`);
    console.log(`   - POST /send-message - Send WhatsApp message`);
    console.log(`\n⏳ Waiting for WhatsApp connection...\n`);
});
