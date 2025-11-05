
// WATI-like Bulk Messaging + Voice Starter (Node.js + Express) - with simple admin auth
// FILE: app.js
/* Read README.md for setup and legal notes. */
const express = require('express');
const basicAuth = require('express-basic-auth');
const multer = require('multer');
const csv = require('csv-parse');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const { Twilio } = require('twilio');
require('dotenv').config();

const app = express();
const upload = multer({ dest: 'uploads/' });
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.set('view engine', 'ejs');

// --- Basic auth (protect dashboard). Credentials from .env -->
const adminUser = process.env.ADMIN_USER || 'admin';
const adminPass = process.env.ADMIN_PASS || 'password';
app.use(basicAuth({
  users: { [adminUser]: adminPass },
  challenge: true,
  realm: 'BulkWhatsAppStarter',
}));

// Allow webhook without auth (Twilio posts)
app.post('/twilio-webhook', express.urlencoded({extended:true}), async (req, res) => {
  // simple webhook handler (will be used later)
  res.send('ok');
});

// --- SQLite DB setup ---
const dbFile = './messages.db';
const db = new sqlite3.Database(dbFile);
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS recipients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT UNIQUE,
    name TEXT,
    opted_in INTEGER DEFAULT 0
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS sends (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT,
    channel TEXT,
    body TEXT,
    status TEXT,
    twilio_sid TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
});

const twilioSid = process.env.TWILIO_SID || '';
const twilioToken = process.env.TWILIO_TOKEN || '';
const whatsappFrom = process.env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886';
const voiceFrom = process.env.TWILIO_VOICE_FROM || '';
let client = null;
if (twilioSid && twilioToken) {
  client = new Twilio(twilioSid, twilioToken);
}

// DB helpers
const runDb = (sql, params=[]) => new Promise((res, rej) => db.run(sql, params, function(err){ if(err) rej(err); else res(this); }));
const allDb = (sql, params=[]) => new Promise((res, rej) => db.all(sql, params, (err, rows) => { if(err) rej(err); else res(rows); }));

// Routes (protected by basic auth except webhook)
app.get('/', async (req, res) => {
  const recipients = await allDb('SELECT * FROM recipients ORDER BY id DESC LIMIT 100');
  const sends = await allDb('SELECT * FROM sends ORDER BY id DESC LIMIT 50');
  res.render('index', { recipients, sends });
});

app.post('/upload-csv', upload.single('csvfile'), async (req, res) => {
  if(!req.file) return res.status(400).send('No file');
  const content = fs.readFileSync(req.file.path, 'utf8');
  csv(content, { columns:true, trim:true }, async (err, records) => {
    if(err) return res.status(500).send('CSV parse error');
    try{
      for(const r of records){
        const phone = r.phone || r.Phone || r.number;
        const name = r.name || r.Name || '';
        const opted_in = r.opted_in && (r.opted_in==='1' || r.opted_in.toLowerCase()==='true') ? 1 : 0;
        if(!phone) continue;
        await runDb(`INSERT OR IGNORE INTO recipients (phone,name,opted_in) VALUES (?,?,?)`, [phone.trim(), name.trim(), opted_in]);
      }
      fs.unlinkSync(req.file.path);
      res.redirect('/');
    }catch(e){
      console.error(e);
      res.status(500).send('Server err');
    }
  });
});

app.post('/send', async (req, res) => {
  const { body, channel, only_opted } = req.body;
  if(!body || !channel) return res.status(400).send('Missing');
  try{
    const recipients = only_opted ? await allDb('SELECT * FROM recipients WHERE opted_in=1') : await allDb('SELECT * FROM recipients');
    for(const r of recipients){
      if(channel==='whatsapp'){
        if(!client) {
          await runDb(`INSERT INTO sends (phone,channel,body,status) VALUES (?,?,?,?)`, [r.phone, 'whatsapp', body, 'no-twilio-config']);
          continue;
        }
        try{
          const message = await client.messages.create({
            from: whatsappFrom,
            to: `whatsapp:${r.phone}`,
            body: body.replace(/\{name\}/g, r.name || '')
          });
          await runDb(`INSERT INTO sends (phone,channel,body,status,twilio_sid) VALUES (?,?,?,?,?)`, [r.phone, 'whatsapp', body, 'sent', message.sid]);
        }catch(err){
          console.error('send err', r.phone, err.message);
          await runDb(`INSERT INTO sends (phone,channel,body,status) VALUES (?,?,?,?)`, [r.phone, 'whatsapp', body, 'error']);
        }
      }else if(channel==='voice'){
        if(!client || !voiceFrom) {
          await runDb(`INSERT INTO sends (phone,channel,body,status) VALUES (?,?,?,?)`, [r.phone, 'voice', 'voice-call', 'no-twilio-config']);
          continue;
        }
        try{
          const call = await client.calls.create({
            url: 'http://demo.twilio.com/docs/voice.xml',
            to: r.phone,
            from: voiceFrom
          });
          await runDb(`INSERT INTO sends (phone,channel,body,status,twilio_sid) VALUES (?,?,?,?,?)`, [r.phone, 'voice', 'voice-call', 'initiated', call.sid]);
        }catch(err){
          console.error('call err', r.phone, err.message);
          await runDb(`INSERT INTO sends (phone,channel,body,status) VALUES (?,?,?,?)`, [r.phone, 'voice', 'voice-call', 'error']);
        }
      }
      await new Promise(rp => setTimeout(rp, 300));
    }
    res.redirect('/');
  }catch(e){
    console.error(e);
    res.status(500).send('Server error');
  }
});

app.post('/toggle-optin', async (req, res) => {
  const { phone, val } = req.body;
  await runDb('UPDATE recipients SET opted_in=? WHERE phone=?', [val ? 1 : 0, phone]);
  res.redirect('/');
});

// minimal in-memory EJS template
const indexEjs = `<!doctype html>
<html><head><meta charset="utf-8"><title>Bulk WhatsApp + Voice Starter</title></head><body>
<h2>Bulk Messaging Starter (protected)</h2>
<p>Logged in as admin.</p>
<form action="/upload-csv" method="post" enctype="multipart/form-data">
  Upload CSV (phone,name,opted_in): <input type="file" name="csvfile" accept=".csv" /> <button>Upload</button>
</form>

<hr>
<form action="/send" method="post">
  Message (use {name} token):<br>
  <textarea name="body" rows="4" cols="60">Hello {name}, this is a test message.</textarea><br>
  Channel: <select name="channel"><option value="whatsapp">WhatsApp</option><option value="voice">Voice (call)</option></select>
  Only opted-in? <input type="checkbox" name="only_opted" value="1" />
  <button>Send</button>
</form>

<hr>
<h3>Recipients (latest 100)</h3>
<table border="1" cellpadding="5"><tr><th>Phone</th><th>Name</th><th>Opted</th><th>Toggle</th></tr>
<% recipients.forEach(r=>{ %>
<tr>
  <td><%= r.phone %></td>
  <td><%= r.name %></td>
  <td><%= r.opted_in %></td>
  <td>
    <form style="display:inline" action="/toggle-optin" method="post">
      <input type="hidden" name="phone" value="<%= r.phone %>">
      <input type="hidden" name="val" value="<%= r.opted_in ? 0 : 1 %>">
      <button><%= r.opted_in ? 'Revoke' : 'Opt-in' %></button>
    </form>
  </td>
</tr>
<% }) %>
</table>

<hr>
<h3>Sends (latest 50)</h3>
<table border="1" cellpadding="5"><tr><th>Phone</th><th>Channel</th><th>Body</th><th>Status</th><th>When</th></tr>
<% sends.forEach(s=>{ %>
<tr>
  <td><%= s.phone %></td>
  <td><%= s.channel %></td>
  <td><%= s.body %></td>
  <td><%= s.status %></td>
  <td><%= s.created_at %></td>
</tr>
<% }) %>
</table>

</body></html>`;

app.engine('ejs', (path, data, cb) => {
  if(path === 'index') return cb(null, require('ejs').render(indexEjs, data));
  return cb(new Error('unknown template'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('App running on http://localhost:'+PORT));
