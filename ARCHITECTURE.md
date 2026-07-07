# Architecture: Frontend on Render, Backend on cPanel

## Why This Change

The MySQL database is on cPanel and only accepts `localhost` connections. Render's cloud servers cannot reach cPanel's `localhost`. Solution: split the app — backend API runs **on cPanel** (next to the DB), frontend stays **on Render**.

## Architecture Diagram

```
Browser
  │
  ├── https://risiko.onrender.com  (Frontend — React SPA)
  │     └── serves: index.html, assets/*.js, assets/*.css
  │
  └── https://kliacustoms.net       (Backend — Express API)
        └── connects to: localhost:3306 (cPanel MySQL)
```

## What Changed

### 1. New file: `src/services/api.ts`

Central API helper that prefixes all requests with the cPanel URL:

```ts
const API_BASE = "https://kliacustoms.net";
export async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res;
}
```

### 2. All frontend fetch calls updated

Before: `fetch("/api/auth/me")`
After: `apiFetch("/api/auth/me")`

Files changed: `App.tsx`, `DailyReportModal.tsx`, `ManifestImporter.tsx`, `NotificationBell.tsx`

### 3. CORS on the backend (`server.ts`)

Since the frontend (`risiko.onrender.com`) and backend (`kliacustoms.net`) are different domains, the server must allow cross-origin requests:

```ts
app.use((_req, res, next) => {
  res.header("Access-Control-Allow-Origin", "https://risiko.onrender.com");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization, x-api-key");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.header("Access-Control-Allow-Credentials", "true");
  if (_req.method === "OPTIONS") return res.sendStatus(200);
  next();
});
```

### 4. Render config (`render.yaml`)

Render no longer builds/runs the Express server. It only serves static frontend files:

```yaml
buildCommand: npm install; vite build
startCommand: npx serve dist -l $PORT
```

The `dist/` folder (Vite build output) contains only `index.html`, `assets/` — no server code.

## Deployment Steps

### cPanel (Backend)

1. **Setup Node.js App** in cPanel → **Setup Node.js App**
   - Application root: e.g., `/risiko`
   - Startup file: `dist/server.cjs`

2. **Upload code** — via Git or SSH:
   ```bash
   cd ~/risiko
   git pull origin master
   npm install
   npm run build
   ```

3. **Set environment variables** in cPanel Node.js UI:
   ```
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=kliacust_iris
   DB_PASSWORD=Iris6102009@#
   DB_NAME=kliacust_risiko
   GEMINI_API_KEY=...
   SESSION_SECRET=...
   WEBHOOK_API_KEY=...
   ```

### Render (Frontend)

1. Push to git — Render auto-deploys
2. No manual config needed — env vars from `render.yaml` are set in Render Dashboard

## Data Flow

```
User visits https://risiko.onrender.com
  → Browser loads React SPA (index.html, JS bundles)
  → SPA calls apiFetch("/api/auth/me")
  → Request goes to https://kliacustoms.net/api/auth/me
  → cPanel Express server handles it, queries localhost MySQL
  → Response sent back with CORS headers
  → Browser reads response, renders UI
```

## Key Files Reference

| File | Purpose |
|---|---|
| `src/services/api.ts` | API base URL helper |
| `src/App.tsx` | Main app — all fetch calls use apiFetch |
| `src/components/*.tsx` | Components — fetch calls use apiFetch |
| `server.ts` | Express API with CORS middleware |
| `render.yaml` | Render deployment config (frontend only) |
| `schema.sql` | Database schema (run on cPanel MySQL once) |
