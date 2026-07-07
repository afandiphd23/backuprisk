# ACIP — Air Cargo Intelligence Platform Setup

## Local Development

### Requirements
- Node.js 18+
- MySQL (via XAMPP or standalone)

### Quick Start
```bash
# Start MySQL via XAMPP
# Then:
npm install
npm run dev
```
Open http://localhost:3000

### .env (local)

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=acip_db

GEMINI_API_KEY=your_key
SESSION_SECRET=any_random_string
APP_URL=http://localhost:3000
```

---

## Database

### TiDB Cloud (free)

1. Create cluster at [tidbcloud.com](https://tidbcloud.com) (Serverless)
2. Go to **Connect** tab → copy connection string
3. Run `schema.sql` in the web console (Chat2Query)
4. Set env vars:

```env
DB_HOST=gateway01.ap-southeast-1.prod.alicloud.tidbcloud.com
DB_PORT=4000
DB_USER=xxx.root
DB_PASSWORD=xxx
DB_NAME=risiko
DB_SSL={"rejectUnauthorized":true}
```

---

## Deployment (Render)

1. Push to GitHub
2. Render dashboard → **New Web Service** → connect repo
3. Set **Build Command**:

```
npm install; npm run build; npm run build:companion
```

4. Set **Start Command**: `npm start`
5. Add all env vars below

### Required Environment Variables

| Variable | Description |
|----------|-------------|
| `DB_HOST` | TiDB hostname |
| `DB_PORT` | 4000 |
| `DB_USER` | TiDB username |
| `DB_PASSWORD` | TiDB password |
| `DB_NAME` | risiko |
| `DB_SSL` | {"rejectUnauthorized":true} |
| `SESSION_SECRET` | Random string |
| `APP_URL` | https://your-app.onrender.com |
| `WEBHOOK_API_KEY` | Secret for webhook endpoint |

### Optional

| Variable | Description |
|----------|-------------|
| `GEMINI_API_KEY` | For AI risk narrative |
| `GOOGLE_CLIENT_ID` | For Google OAuth login |
| `GOOGLE_CLIENT_SECRET` | For Google OAuth login |
| `EMAIL_USER` | IMAP email (disabled if not set) |
| `EMAIL_PASS` | IMAP password |
| `EMAIL_HOST` | IMAP host (e.g., outlook.office365.com) |
| `EMAIL_PORT` | 993 |

---

## Companion App (FHL Parser)

The FHL Parser is at **`/companion`** on your domain. Access it:
- Click **FHL Parser** sidebar tab in the main app (iframe)
- Or direct URL: `https://your-app.onrender.com/companion`

It supports:
- Drag & drop `.eml` files
- Paste raw FHL text
- View parsed FHL/FFM rows
- Sync shipments to the main dashboard

---

## Auto-Fetch FHL Emails

### Option A: Google Apps Script (Gmail)

1. Go to [script.google.com](https://script.google.com)
2. Create new project → paste:

```javascript
function forwardFhlEmails() {
  const threads = GmailApp.search('subject:FHL is:unread');
  for (const thread of threads) {
    const messages = thread.getMessages();
    for (const msg of messages) {
      const text = msg.getSubject() + "\n" + msg.getPlainBody();
      UrlFetchApp.fetch("https://your-app.onrender.com/api/email-webhook", {
        method: "post",
        headers: { "x-api-key": "your-webhook-api-key" },
        contentType: "application/json",
        payload: JSON.stringify({ text })
      });
    }
    thread.markRead();
  }
}
```

3. Save → Clock icon → **Add trigger** → Time-driven → Every minute
4. Run once to authorize

### Option B: IMAP (built-in)

Set env vars:
```env
EMAIL_USER=your@email.com
EMAIL_PASS=your-password
EMAIL_HOST=imap.gmail.com
EMAIL_PORT=993
```

Server polls inbox every 60s for unread FHL/FFM emails.

### Option C: Webhook

POST `.eml` files or raw text:

```bash
curl -X POST https://your-app.onrender.com/api/email-webhook \
  -H "x-api-key: your-webhook-api-key" \
  -F "file=@email.eml"

# or raw text
curl -X POST https://your-app.onrender.com/api/email-webhook \
  -H "x-api-key: your-webhook-api-key" \
  -H "Content-Type: application/json" \
  -d '{"text": "FHL/4\nMBI/807-12345678\n..."}'
```

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/data` | All flights, shipments, watchlists |
| POST | `/api/run-langgraph` | Run AI risk assessment on a shipment |
| POST | `/api/ingest-manifest` | Import FFM manifest |
| POST | `/api/bind-hawb` | Bind HAWBs to MAWB |
| GET | `/api/fhl` | Get FHL rows |
| POST | `/api/fhl` | Insert FHL rows |
| POST | `/api/email-webhook` | Email webhook (x-api-key required) |
| GET | `/api/daily-report` | Daily intelligence report |
| POST | `/api/clear-data` | Clear all data |
| POST | `/api/reset-data` | Reset to mock data |
| POST | `/api/copilot` | AI copilot chat (streaming) |
