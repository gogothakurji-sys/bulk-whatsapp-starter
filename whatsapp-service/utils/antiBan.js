// Anti-ban utility: random delay between messages

function delay(min = 2000, max = 5000) {
    const ms = Math.floor(Math.random() * (max - min + 1) + min);
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function safeSend(sock, number, message) {
    await delay(2000, 4000);
    const jid = number.includes('@s.whatsapp.net') ? number : number + '@s.whatsapp.net';
    await sock.sendMessage(jid, { text: message });
}

module.exports = { delay, safeSend };
