# WATI-like Bulk WhatsApp + Voice Starter (Node.js)

This is a small legal starter app that sends **opt-in** WhatsApp messages (via Twilio Sandbox or WhatsApp Business) and can trigger voice calls (via Twilio).  
**You must only message numbers that have explicitly opted in.** Do NOT use this for spam.

## What you get in this package
- `app.js` — Express app with CSV upload, send form, basic logs (SQLite) and simple admin Basic Auth.
- `package.json`
- `.env.example`
- `Dockerfile` & `docker-compose.yml`
- `README` and instructions.

## Quick local run (recommended)
1. Install Node.js 18+ and npm.
2. Copy `.env.example` to `.env` and fill values (put your Twilio credentials).
3. Install deps:
```bash
npm install
```
4. Start:
```bash
npm start
```
5. Open `http://localhost:3000` and login with `ADMIN_USER` / `ADMIN_PASS` from `.env`.

### Twilio WhatsApp Sandbox
- For testing: join Twilio WhatsApp Sandbox from your personal WhatsApp (Twilio console > Messaging > WhatsApp Sandbox).
- Add recipient to CSV with `opted_in=1` and your phone joined to the sandbox.

## Docker
Build and run:
```bash
docker build -t bulk-whatsapp-starter .
docker run -p 3000:3000 --env-file .env bulk-whatsapp-starter
```
or use `docker-compose up --build`.

## Legal & production notes
- For production, use a queue (Redis + Bull), authenticated users, HTTPS, persistent DB, proper webhook verification and respect provider rules.
- Ensure explicit opt-in and easy opt-out for recipients.
- This project is provided as-is for educational/development purposes.

