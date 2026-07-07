# RISIK MANIFEST - Implementation Documentation

## Overview
RISIK MANIFEST is a Royal Malaysian Customs air cargo intelligence platform built with React, Express, and LangGraph for real-time threat analysis and risk management at KLIA.

## Tech Stack
- **Frontend:** React 19 + TypeScript + Tailwind CSS
- **Backend:** Express.js + Passport.js (Google OAuth)
- **AI/ML:** LangGraph + Google Gemini
- **Deployment:** Render (free tier)

---

## Features Implemented

### 1. Google OAuth Authentication
- Restricted to `@customs.gov.my` email addresses only
- Session-based authentication with secure cookies
- Profile photo from Google account

### 2. Profile Picture Upload
- Click on profile photo in header to upload new image
- Supports JPEG, PNG, GIF, WebP (max 5MB)
- Stored in `/uploads` directory
- Real-time preview after upload

**Files Modified:**
- `src/types.ts` - Added `User` interface
- `server.ts` - Added multer for file uploads, `POST /api/auth/update-photo` endpoint
- `src/App.tsx` - Added clickable profile photo with file input

### 3. Dashboard
- Real-time KPI metrics (flights, shipments, risk counts, revenue)
- Shipments intelligence ledger with search/filter/sort
- Risk score distribution pie chart
- 7-day risk trend line chart
- Origin country risk breakdown bar chart

### 4. LangGraph Agent Pipeline
Multi-node AI analysis flow:
1. **Ingest Cargo Manifest** - Parse shipment data
2. **Cross-Reference Watchlists** - Check against threat database
3. **Assess Route Intelligence** - Evaluate flight corridors
4. **Evaluate Pricing Valuation** - Detect undervaluation
5. **Gemini Intelligence Synthesizer** - Generate executive summary

### 5. AI Copilot Chat
- Real-time streaming responses via SSE
- Tool-calling for shipment lookup, high-risk queries, stats
- LangGraph thread trace visualization

### 6. Manifest Importer
- Drag & drop `.eml` file upload
- Parse IATA FFM (Flight Manifest) format
- Parse IATA FHL (House Manifest) format
- Auto-bind house bills to master airway bills

### 7. Watchlist Management
- Add/remove consignees, shippers, forwarders
- Real-time risk score recalculation on new entries
- Threat level classification (High/Medium)

### 8. Seizure Cases & Revenue Analytics
- Historical seizure ledger
- Tax recovery tracking
- Revenue at risk calculations

### 9. Internationalization
- English (EN) and Malay (BM) language support
- Context-aware translations

---

## Environment Variables (Render)

```env
APP_URL=https://risik.onrender.com
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
SESSION_SECRET=random-secret-string
GEMINI_API_KEY=your-gemini-key
NODE_ENV=production
```

---

## Google OAuth Configuration

**Authorized JavaScript Origins:**
```
http://localhost:3000
https://risik.onrender.com
```

**Authorized Redirect URIs:**
```
http://localhost:3000/auth/google/callback
https://risik.onrender.com/auth/google/callback
```

---

## API Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/auth/google` | Initiate Google OAuth |
| GET | `/auth/google/callback` | OAuth callback |
| GET | `/api/auth/me` | Get current user |
| POST | `/api/auth/logout` | Logout user |
| POST | `/api/auth/update-photo` | Upload profile photo |
| POST | `/api/run-langgraph` | Run LangGraph analysis |
| POST | `/api/copilot` | AI copilot chat (SSE) |
| GET | `/api/data` | Fetch all data |
| POST | `/api/clear-data` | Clear all data |
| POST | `/api/reset-data` | Reset to mock data |

---

## File Structure

```
acip/
├── server.ts              # Express backend + LangGraph
├── src/
│   ├── App.tsx            # Main React component
│   ├── main.tsx           # Entry point
│   ├── types.ts           # TypeScript interfaces
│   ├── data.ts            # Mock data
│   ├── context/
│   │   ├── ThemeContext.tsx
│   │   └── LanguageContext.tsx
│   ├── components/
│   │   ├── Sidebar.tsx
│   │   ├── LangGraphVisualizer.tsx
│   │   ├── ManifestImporter.tsx
│   │   ├── SearchBar.tsx
│   │   ├── ShipmentDetailModal.tsx
│   │   ├── ExportButton.tsx
│   │   ├── Toast.tsx
│   │   └── AdminPanel.tsx
│   ├── services/
│   │   └── db.ts          # In-memory database
│   └── i18n/
│       └── locales/
│           ├── en.json
│           └── ms.json
├── uploads/               # Profile photos
├── package.json
├── render.yaml
└── .env.example
```

---

## Deployment

### Render
1. Connect GitHub repo
2. Build: `npm install && npm run build`
3. Start: `npm start`
4. Set environment variables
5. Add OAuth redirect URIs in Google Console

### Local Development
```bash
npm install
npm run dev
# Access at http://localhost:3000
```

---

## Build Commands

```bash
# Development
npm run dev

# Production build
npm run build

# Start production
npm start

# Type check
npm run lint
```

---

## Known Issues
- In-memory database resets on server restart
- Profile photos stored locally (not persistent on Render free tier)
- Rate limits on Render free tier (spins down after inactivity)

---

## Version History
- **v1.0.0** - Initial release with core features
- **v1.1.0** - Added profile picture upload
- **v1.1.1** - Fixed OAuth session persistence (sameSite, trust proxy)
