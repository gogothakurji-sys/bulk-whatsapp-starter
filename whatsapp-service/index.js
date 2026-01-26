const express = require('express');
const makeWASocket = require('@whiskeysockets/baileys').default;
const { useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const pino = require('pino');
const { sendMessage } = require('./controllers/messageController');
const { delay } = require('./utils/antiBan');

const app = express();
app.use(express.json());

let sock;
let isConnected = false;

const logger = pino({ level: 'info' });

// Connect to WhatsApp
async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('./session');
    
    sock = makeWASocket({
        auth: state,
        printQRInTerminal: true,
        logger: pino({ level: 'silent' }),
        browser: Browsers.ubuntu('Chrome'),
        connectTimeoutMs: 60000,
        keepAliveIntervalMs: 30000
    });

    // Save credentials on update
    sock.ev.on('creds.update', saveCreds);

    // Connection updates
    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr) {
            console.log('\n========== QR CODE ==========');
            console.log('Scan this QR code with WhatsApp:');
            qrcode.generate(qr, { small: true });
            console.log('=============================\n');
        }
        
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Connection closed. Reconnecting:', shouldReconnect);
            
            if (shouldReconnect) {
                setTimeout(() => connectToWhatsApp(), 5000);
            }
            isConnected = false;
        }
        
        if (connection === 'open') {
            console.log('✅ WhatsApp Connected Successfully!');
            isConnected = true;
        }
    });

    return sock;
}

// API: Send Message
app.post('/send-message', async (req, res) => {
    const { user_id, number, message } = req.body;
    
    if (!number || !message || !user_id) {
        return res.status(400).json({ error: 'user_id, number & message required' });
    }
    
    if (!isConnected) {
        return res.status(503).json({ error: 'WhatsApp not connected' });
    }

    try {
        await sendMessage(sock, user_id, number, message);
        res.json({ status: 'sent', message: 'Message sent successfully ✅' });
    } catch (err) {
        console.error('Error sending message:', err);
        res.status(500).json({ error: 'Failed to send message', details: err.message });
    }
});

// API: Check connection status
app.get('/status', (req, res) => {
    res.json({ 
        connected: isConnected,
        status: isConnected ? 'connected' : 'disconnected'
    });
});

// API: Health check
app.get('/health', (req, res) => {
    res.json({ status: 'healthy', whatsapp: isConnected ? 'connected' : 'disconnected' });
});

// Start WhatsApp connection
connectToWhatsApp().catch(err => {
    console.error('Error connecting to WhatsApp:', err);
    process.exit(1);
});

// Start Express server
const PORT = 3002;
app.listen(PORT, () => {
    console.log(`\n🚀 WhatsApp Service running on port ${PORT}`);
    console.log(`📱 Waiting for WhatsApp connection...\n`);
});
