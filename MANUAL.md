# ACIP User Manual

**Air Cargo Intelligence Platform** — Royal Malaysian Customs Department, KLIA

---

## 1. Getting Started

### Login

1. Navigate to the application URL
2. Click **Sign in with Google** (requires `@customs.gov.my` email)
3. Or click **Developer Bypass Login** for testing

### Language

Toggle between **BM** (Bahasa Melayu) and **EN** (English) at the top of the sidebar.

---

## 2. Dashboard

The main landing page showing:

| Metric | Description |
|--------|-------------|
| Inbound Flights | Total flights currently tracked |
| Total MAWB | Total Master Airway Bills |
| High-Risk | Shipments with risk score >75 |
| Watchlist Matches | Entities flagged against watchlists |
| Revenue at Risk | Estimated revenue exposure in RM |

### Shipments Table
- **Search**: Type any text to filter by MAWB, commodity, shipper, consignee, or flight
- **Filters**: Click filter icons to narrow by risk level, origin, or status
- **Sort**: Click column headers to sort
- **Click a row** to open the Shipment Detail modal

### Flight Selector
Choose a flight from the dropdown to filter the dashboard to a specific inbound flight.

---

## 3. Flights Tab

View all inbound flights in a card layout. Each card shows:
- Flight number, origin, destination
- MAWB count, high-risk count, watchlist hits
- Revenue at risk, recommended exams
- ETA and terminal assignment

---

## 4. MAWB Intelligence Tab

Import and manage Master Airway Bills.

### Import Cargo Manifest (FFM)
1. Click **Load FFM Sample** to load a test template, or paste/drag your own `.eml` file
2. Review the parsed structure: flight details, MAWB items, shipper/consignee per item
3. Click **Ingest Cargo Manifest** to save to the database
4. The system auto-triggers LangGraph risk assessment

### Bind House Manifest (FHL)
1. Click **Load FHL Sample** or upload an `.eml` file containing FHL data
2. Review the parsed structure: associated MAWB, house bills, shippers/consignees
3. Click **Bind to Shipment** to attach HAWBs to the MAWB
4. Risk scores recalculate based on sub-bill watchlist matches

---

## 5. LangGraph Tab

Visual pipeline showing the multi-node risk assessment flow:

```
ingest → watchlists → route → valuation → anomaly → synthesizer
```

1. **Select a MAWB** from the dropdown to run analysis on a specific shipment
2. Click **Re-run LangGraph Agent** to trigger a fresh assessment
3. **Click any node** to inspect its input/output and execution logs
4. The terminal-style console shows detailed step-by-step trace

### Pipeline Nodes

| Node | What It Does |
|------|-------------|
| **Ingest** | Scans commodity description against 35+ risk keywords (lithium, battery, replica, weapons, etc.) |
| **Watchlists** | Matches shipper/consignee against the watchlist database (exact + fuzzy matching) |
| **Route** | Scores origin airport and country risk; flags transit hubs (DXB, SIN, HKG, etc.) |
| **Valuation** | Compares declared value vs estimated market value; flags over/under-invoicing |
| **Anomaly** | Runs 6 detectors: value spike, high-risk debut, weight/value mismatch, round-dollar, frequency burst, commodity/origin mismatch |
| **Synthesizer** | Calls Gemini AI to generate a 3-paragraph executive advisory narrative |

### Customs Lane Assignment

| Score | Lane |
|-------|------|
| 85-99 | **RED LANE** — mandatory physical inspection |
| 60-84 | **INSPECT** — document review + targeted exam |
| 0-59 | **GREEN LANE** — expedited clearance |

---

## 6. Watchlists Tab

Manage entity watchlists.

- **View** all watchlisted entities with threat level and reason
- **Add** new entries (entity name, type, threat level, reason)
- **Delete** entries

Watchlists are checked during the LangGraph pipeline. Matches increase the risk score by 30-45 points depending on threat level.

---

## 7. Seizure Cases Tab

Track historical seizure cases. Each case shows:
- Seized items and commodity type
- Estimated street value
- Origin and destination
- Modus operandi
- Enforcement action taken

---

## 8. Revenue Analytics Tab

Financial analysis dashboard:
- Revenue trends (line chart)
- Duty, sales tax, and excise breakdown
- Top revenue contributors by origin
- Monthly collection targets vs actual

---

## 9. Network Analysis Tab

Trade network visualization showing cargo flows between origins and destinations. Use as a strategic planning tool to identify dominant trade routes.

---

## 10. AI Copilot Tab

Chat-based AI assistant for natural language queries.

### Commands
- *"Show all high-risk shipments from PVG today"*
- *"Analyze Shell Company risks for importer XYZ Sdn Bhd"*
- *"Give me the summary stats of active watchlists"*
- *"What shipments are in RED LANE?"*

Responses include LangGraph trace logs that you can inspect by clicking **Inspect Trace**.

---

## 11. Administration Tab

### System Settings
- API Endpoint
- Data Refresh Interval
- Alert Threshold
- Auto-Scan toggle
- Email Notification toggle

### Data Management
| Action | Description |
|--------|-------------|
| **Clear All Data** | Truncates all tables (flights, shipments, watchlists, FHL rows) |
| **Restore Mock Data** | Re-seeds the database with sample data for testing |
| **Sync FHL Rows** | Backfills FHL parser data from existing shipments |

### Duty Officers
View and manage the duty officer roster.

### API Status
Live status indicators for Gemini, LangGraph, and Watchlist DB integrations.

---

## 12. FHL Parser Tab

Companion app for detailed FHL/FFM manifest parsing and analytics.

### Upload
1. Click **Upload .eml** to select one or more `.eml` files
2. Files are parsed client-side and saved to the database
3. All categories (MBI, HBS, SHP, CNE, CVD, HTS, OCI, etc.) are extracted

### Tabs

| Tab | Use |
|-----|-----|
| **Overview** | Summary stats and parsed fields |
| **Analytics** | Charts for HTS codes, currencies, commodities, shippers, routes |
| **Explorer** | Rich shipment cards with route visualization, filterable |
| **Data** | Raw FHL rows table with sort, pagination, CSV/JSON export |
| **Report** | Shipments report with CSV/PDF export |
| **AI Insights** | Paste your Gemini API key for AI-powered cargo analysis |
| **Map** | Global routing map with cargo flow lines |

### Search
Press `/` to focus the search bar. Supports plain text and regex search.

---

## 13. Email Integration

### Webhook (SendGrid)
Configure SendGrid Inbound Parse to forward emails to:
```
POST /api/email-webhook
```
- Parses FHL and FFM content automatically
- Creates shipments and FHL rows in the database
- Sends in-app notifications

### IMAP Fetcher
Set environment variables to enable automatic email polling:
```
EMAIL_USER=your@email.com
EMAIL_PASS=your-password
EMAIL_HOST=imap.gmail.com
EMAIL_PORT=993
```
Polls every 60 seconds for unseen emails containing FHL/FFM content.

### API Key (Optional)
Set `WEBHOOK_API_KEY` to require authentication on the webhook endpoint.

---

## 14. Notifications

The bell icon in the header shows in-app notifications for:
- FHL emails processed via webhook
- FFM manifests ingested

Click a notification to view details. Click the checkmark to mark as read.

---

## 15. Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `/` | Focus search bar |
| `Esc` | Clear search / close modals |

---

## 16. Troubleshooting

### No data showing
- Ensure the database is seeded (Administration → Restore Mock Data)
- Check the **LangGraph** tab to see if risk assessment ran successfully

### FHL Parser shows no rows
- Upload `.eml` files via the FHL Parser tab
- Or run **Sync FHL Rows** from Administration

### Email webhook returns 400
- Ensure the body contains `FHL/` or `FFM/` or `FFL/`
- For file uploads, use field name `file`
- For raw text, set `Content-Type: text/plain`

### LangGraph pipeline fails
- Check the server logs for API errors
- Ensure Gemini API key is configured for synthesizer node

---

## 17. Database Schema

| Table | Purpose |
|-------|---------|
| `flights` | Inbound flight records |
| `shipments` | Master Airway Bill records with risk data |
| `watchlists` | Entities flagged for monitoring |
| `fhl_rows` | Parsed FHL email rows |
| `notifications` | In-app notification messages |

---

*ACIP v2.0 — LangGraph Pipeline • Gemini AI • MySQL • React 19*
