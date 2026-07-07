# API Reference

Base URL: `http://localhost:3000` (dev) or your Render URL (prod)

---

## Authentication

### Google OAuth Login
```
GET /auth/google
```
Redirects to Google for authentication. Only `@customs.gov.my` emails allowed.

### Google OAuth Callback
```
GET /auth/google/callback
```
OAuth callback — redirects to `/` on success, `/?auth=failed` on failure.

### Developer Login (dev only)
```
GET /auth/developer
```
Bypass OAuth — logs in as a developer admin user.

### Get Current User
```
GET /api/auth/me
```
Returns authenticated user or 401.

### Logout
```
POST /api/auth/logout
```

### Update Profile Photo
```
POST /api/auth/update-photo
```
| Field | Type | Description |
|-------|------|-------------|
| `photo` | file (multipart) | JPEG/PNG/GIF/WebP, max 5MB |

---

## Cargo Data

### Get All Data
```
GET /api/data
```
Returns flights, shipments, watchlists, and system stats in one response.

### Clear All Data
```
POST /api/clear-data
```
Truncates all tables (flights, shipments, watchlists, fhl_rows).

### Reset to Mock Data
```
POST /api/reset-data
```
Clears then re-seeds with mock shipments, flights, and watchlists.

### Ingest Cargo Manifest
```
POST /api/ingest-manifest
```
| Field | Type | Description |
|-------|------|-------------|
| `flight` | object | Flight details |
| `shipments` | array | Array of shipment objects |

### Bind House Waybills
```
POST /api/bind-hawb
```
| Field | Type | Description |
|-------|------|-------------|
| `mawb` | string | Master Airway Bill number |
| `hawbs` | array | Array of HAWB objects (triggers risk re-scoring) |

---

## Risk Engine

### Run LangGraph Risk Assessment
```
POST /api/run-langgraph
```
| Field | Type | Description |
|-------|------|-------------|
| `mawb` | string | MAWB to assess |

Runs 5-node LangGraph pipeline: Ingest → Watchlist → Route Intel → Valuation → Anomaly Detection → optional Gemini synthesis.

Returns `{ mawb, shipment, trace, dynamicSummary, computedRiskScore, computedStatus }`.

### AI Copilot Chat (SSE stream)
```
POST /api/copilot
```
| Field | Type | Description |
|-------|------|-------------|
| `messages` | array | `[{ role: "user"|"assistant", content: string }]` |
| `currentMawb` | string | Currently focused MAWB in UI |

Streams response via Server-Sent Events:
```
data: {"type":"content","content":"..."}
data: {"type":"trace","trace":[...]}
data: [DONE]
```

### Daily Intelligence Report
```
GET /api/daily-report
```
Returns risk distribution, origin breakdown, watchlist hits, top threats, financial exposure.

---

## FHL Email Parser

### List FHL Rows
```
GET /api/fhl
```
Returns all parsed FHL rows ordered by ID ascending.

### Insert FHL Rows
```
POST /api/fhl
```
| Field | Type | Description |
|-------|------|-------------|
| body | array | `[{ category: string, payload: string }]` |

In rows, extracts shipment data and auto-creates a flight + shipment.

### Clear FHL Rows
```
POST /api/fhl/clear
```
Truncates the `fhl_rows` table.

---

## Notifications

### List Notifications
```
GET /api/notifications
```
Returns last 50 notifications, newest first.

### Mark Notification Read
```
POST /api/notifications/read
```
| Field | Type | Description |
|-------|------|-------------|
| `id` | number or `"all"` | Notification ID to mark read, or `"all"` |

---

## Webhook

### Email Webhook
```
POST /api/email-webhook
```
| Header | Value |
|--------|-------|
| `x-api-key` | `WEBHOOK_API_KEY` (optional) |

Accepts `.eml` file upload or raw text. Parses `FHL/` and `FFM/` formats and auto-ingests shipments.

---

## Static Files

### Uploads
```
/uploads/{filename}
```
Serves uploaded profile photos and files.

### Companion App
```
/companion/*
```
Serves the FHL companion app (built from `fhl-react-app/`).
