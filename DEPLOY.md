# Deployment Guide

## Architecture

```
cPanel (static)          Render (Node API)
┌──────────────┐         ┌──────────────────────┐
│  frontend/   │  API    │  server.ts           │
│  dist/       │ ──────> │  Express + LangGraph │
│  index.html  │  CORS   │  Gemini AI           │
│  assets/*    │         │  MySQL (TiDB Cloud)  │
└──────────────┘         └──────────────────────┘
```

---

## 1. Backend — Render

### Setup
1. Push repo to GitHub
2. Render dashboard → **New Web Service** → connect repo
3. **Root Directory**: (leave blank — root of repo)
4. **Build Command**: `npm install; npm run build`
5. **Start Command**: `npm start`

### Environment Variables

| Variable | Description |
|----------|-------------|
| `DB_HOST` | TiDB hostname |
| `DB_PORT` | 4000 |
| `DB_USER` | TiDB username |
| `DB_PASSWORD` | TiDB password |
| `DB_NAME` | risiko |
| `DB_SSL` | `{"rejectUnauthorized":true}` |
| `SESSION_SECRET` | Random string |
| `APP_URL` | `https://your-app.onrender.com` |
| `CORS_ORIGIN` | `https://your-cpanel-domain.com` |
| `WEBHOOK_API_KEY` | Secret for webhook |
| `GEMINI_API_KEY` | _(optional)_ For AI risk narrative |
| `GOOGLE_CLIENT_ID` | _(optional)_ For Google OAuth |
| `GOOGLE_CLIENT_SECRET` | _(optional)_ For Google OAuth |

---

## 2. Frontend — cPanel (static)

### Build
```bash
cd frontend
npm install
echo "VITE_API_URL=https://your-app.onrender.com" > .env
npm run build
```

### Deploy
Upload contents of `frontend/dist/` to your cPanel **public_html** (or subfolder):

```
public_html/
├── index.html
├── assets/
│   ├── index-xxxxx.js
│   ├── index-xxxxx.css
│   └── jkdm-crest-xxxxx.svg
```

### Dev Server (local)
```bash
cd frontend
npm run dev        # starts on localhost:5173, proxies /api to localhost:3000
cd ../
npm run dev        # starts backend on localhost:3000
```

---

## 3. File Structure After Split

```
D:\FHL
├── server.ts              # Backend — Express + LangGraph API
├── package.json           # Backend deps only
├── render.yaml            # Render config
├── src/                   # Backend source
│   ├── services/
│   │   ├── db.ts
│   │   ├── riskEngine.ts
│   │   ├── anomalyEngine.ts
│   │   └── emailFetcher.ts
│   ├── data.ts
│   └── types.ts
├── tests/                 # Backend tests (Vitest)
│
├── frontend/              # Frontend — React SPA
│   ├── package.json       # Frontend deps only
│   ├── vite.config.ts     # Dev proxy to localhost:3000
│   ├── index.html
│   ├── .env.example
│   ├── src/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   ├── components/
│   │   ├── context/
│   │   ├── i18n/
│   │   ├── services/api.ts   # Uses VITE_API_URL
│   │   └── ...
│   └── dist/              # Build output — upload to cPanel
│
├── fhl-react-app/         # Companion app (unchanged)
└── SETUP.md               # Original setup guide
```

---

## 4. Verify

- **Backend**: `https://your-app.onrender.com/api/data` should return JSON
- **Frontend**: Your cPanel URL should load the dashboard (calls API via `VITE_API_URL`)
