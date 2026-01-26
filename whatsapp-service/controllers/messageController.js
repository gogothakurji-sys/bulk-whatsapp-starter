const axios = require('axios');
const { delay } = require('../utils/antiBan');

const BACKEND_URL = 'http://localhost:8001';

// Send WhatsApp message via Baileys socket
async function sendMessage(sock, user_id, number, message) {
    // Anti-ban delay
    await delay(2000, 4000);
    
    // Format WhatsApp JID
    const jid = number.includes('@s.whatsapp.net') ? number : number.replace(/[^0-9]/g, '') + '@s.whatsapp.net';
    
    // Send message
    await sock.sendMessage(jid, { text: message });
    
    // Notify backend to deduct balance
    try {
        await axios.post(`${BACKEND_URL}/api/wallet/deduct`, {
            user_id: user_id,
            amount: 1.0,
            description: 'Message sent'
        });
        console.log(`✅ Message sent to ${number}, balance deducted for user ${user_id}`);
    } catch (err) {
        console.error('Error deducting balance:', err.message);
    }
}

module.exports = { sendMessage };
