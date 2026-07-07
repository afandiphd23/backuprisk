# FHL Parser Data Source Analysis

## Context

The FHL Parser companion app ("FHL Parser" tab) displays FHL email data.
The main server exposes `GET /api/fhl` which the FHL Parser fetches on load.
There are 3 possible data sources for this endpoint.

---

## Data Source Options

### Option A: `fhl_rows` table (original)

**Implementation:**
```sql
SELECT id, category, payload FROM fhl_rows ORDER BY id ASC
```

**Data origin:**
- **Email webhook** (`POST /api/email-webhook`) — parses incoming FHL emails and inserts raw rows
- **Email fetcher** (IMAP) — same, via `ingestFhlRows()` / `parseFhlLines()`
- **ManifestImporter** (our recent fix) — `confirmBindFHL()` now posts rawRows to `POST /api/fhl`
- **`/api/sync-fhl`** — backfills shipments data into `fhl_rows`

**Pros:**
- True representation of what the original email contained
- All FHL categories preserved (`HBS`, `CVD`, `OCI`, `HTS`, `SHP`, `CNE`, `DIM`, `WGT`, etc.)
- `rowsToFields.ts` / `Dashboard.tsx` analytics work fully (they parse `CVD`, `HBS`, `OCI`, etc.)
- Shipment Explorer (`shipmentGrouper.ts`) can group by `HBS`, `MBI`, `CVD`, etc.

**Cons:**
- Two data stores to keep in sync (`fhl_rows` + `shipments`)
- If someone creates a shipment via other paths (API upload, UI), it won't appear in FHL Parser until `/api/sync-fhl` is run
- Extra DB table to maintain

**FHL categories the companion app expects (from `categoryNames.ts`):**

| Code | Name | Used by |
|------|------|---------|
| `FHL` | Flight House Loading | Overview |
| `MBI` | Master Bill Info | Overview, grouper |
| `HBS` | House Bill Summary | Overview, analytics (routes), grouper |
| `TXT` | Commodity Description | `rowsToFields` |
| `HTS` | HTS Tariff Code | Overview, analytics |
| `OCI` | Other Customs Info | Analytics (routes) |
| `SHP` | Shipper | Overview, analytics |
| `CNE` | Consignee | Overview, analytics |
| `CVD` | Customs Value Declaration | Overview (currency, terms), analytics |
| `ISC` | In-bond / Split Consignment | Raw data |
| `SPH` | Special Handling | Raw data |
| `NTF` | Notification | Raw data |
| `OSI` | Other Service Info | Raw data |
| `RCT` | Rate / Charge | Raw data |
| `SSR` | Special Service Request | Raw data |
| `DIM` | Dimensions | Raw data |
| `WGT` | Weight | Raw data |
| `REF` | Reference | Raw data |
| `PKG` | Package Info | Raw data |
| `FBL` | Freight Bill | Raw data |
| `FLT` | Flight info | Raw data |

---

### Option B: `shipments` table (synthetic, introduced in `ca824cb`)

**Implementation:**
```javascript
for (const s of shipments) {
  rows.push({ category: "FHL", payload: "ACIP" });
  rows.push({ category: "MBI", payload: `${s.mawb}/${s.origin}KUL/T1K1/MCARGO/${s.commodity}/` });
  rows.push({ category: "TXT", payload: s.commodity || "UNKNOWN" });
  rows.push({ category: "SHP", payload: s.shipper || "UNKNOWN" });
  rows.push({ category: "CNE", payload: s.consignee || "UNKNOWN" });
  if (s.hsSuggestion) rows.push({ category: "HTS", payload: s.hsSuggestion });
  if (s.flight) rows.push({ category: "FLT", payload: `${s.flight}/${s.origin}→KUL` });
}
```

**Data origin:**
- Any path that creates a shipment in the `shipments` table (webhook, API upload, UI, mock seed)

**Pros:**
- Single source of truth (`shipments` table)
- Every shipment is automatically visible in FHL Parser
- No sync needed

**Cons:**
- **Synthesized data is fake/guesswork:**
  - `FHL` payload = `"ACIP"` (meaningless string)
  - `MBI` pieces/weight = hardcoded `T1K1` instead of real values
  - `MBI` origin/dest = only 2-letter origin + `KUL` (loses real dest format like `SINKUL`)
- **Missing categories entirely:**
  - `HBS` — no house bill data (shipments table has `hawbList` as JSON but it's not extracted)
  - `CVD` — no currency, payment terms, declared value breakdown
  - `OCI` — no other customs info
  - All other FHL categories (`ISC`, `SPH`, `NTF`, `OSI`, etc.)
- **Analytics tab shows empty** — `analyzeCurrency()`, `analyzeHtsCodes()`, `analyzeRoutes()`, etc. look for `CVD`, `HBS`, `OCI` which don't exist
- **Overview shows limited fields** — no `HBS`, `CVD`, no currency/terms breakdown
- **Shipment Explorer groups poorly** — `shipmentGrouper.ts` looks for `HBS`, `CVD`, `OCI` for grouping
- **Cannot distinguish between multiple HAWBs under one MAWB** — synthetic approach creates one flat set of rows per shipment, losing the house-bill hierarchy

**What each tab shows with synthetic data:**

| Tab | Visible? | Quality |
|-----|----------|---------|
| Overview | ✅ | Partial — shows `MBI`, `SHP`, `CNE`, missing `HBS`, `CVD` |
| Analytics | ⚠️ | Mostly empty — no `CVD`, `HBS`, `OCI` rows |
| Map | ✅ | Works (reads origin/dest from MBI) |
| Data (raw) | ✅ | Shows 7 categories per shipment |
| Explorer | ⚠️ | `HBS` = undefined, grouping broken |
| Report | ✅ | Partial |
| AI Insights | ✅ | Works |

---

### Option C: `fhl_rows` first, `shipments` fallback (current after `0b00629`)

**Implementation:**
```javascript
// 1. Try fhl_rows
const [rows] = await connection.query('SELECT id, category, payload FROM fhl_rows ...');
if (rows.length > 0) return res.json(rows);

// 2. Fallback: construct from shipments
const fallbackRows = shipments.map(s => ({ category: "MBI", payload: ... }));
res.json(fallbackRows);
```

**Pros:**
- If emails were ever parsed, real FHL data takes priority
- Fallback ensures shipments are never invisible
- `fhl_rows` can be populated by email webhook + ManifestImporter + `/api/sync-fhl`

**Cons:**
- Two code paths to maintain
- Fallback has the same synthetic-data limitations as Option B
- To populate `fhl_rows` from existing shipments, must run `/api/sync-fhl`

---

## Data Flow Diagram

```
Email (.eml)
  │
  ├── POST /api/email-webhook ──→ insertFhlRows()
  │                                  ├── INSERT INTO fhl_rows ──→ GET /api/fhl ──→ FHL Parser
  │                                  └── INSERT INTO shipments (derived)
  │
  ├── IMAP emailFetcher ──→ ingestFhlRows()
  │                           ├── INSERT INTO fhl_rows
  │                           └── INSERT INTO shipments (derived)
  │
  └── ManifestImporter UI ──→ POST /api/fhl ──→ INSERT INTO fhl_rows
                              └── POST /api/bind-hawb ──→ UPDATE shipments

Other paths (API upload, mock seed, UI forms)
  └── INSERT INTO shipments ──→ GET /api/fhl (fallback) ──→ FHL Parser

POST /api/sync-fhl (backfill)
  └── READ shipments → INSERT INTO fhl_rows
```

---

## Recommendation

**Use `fhl_rows` as the primary source** (Option A / C).

The FHL Parser companion app is fundamentally a **parsed email viewer and analytics dashboard**. Its value comes from visualizing the rich FHL format with all its categories (`HBS`, `CVD`, `OCI`, `DIM`, `WGT`, etc.). Synthetic data from the `shipments` table:

1. Loses all FHL-specific categories
2. Guesses fields like pieces/weight (`T1K1`)
3. Breaks analytics, grouping, and overview panels
4. Cannot represent multiple house bills under one master bill

If you want a unified data flow, the `/api/sync-fhl` endpoint already backfills `fhl_rows` from `shipments`. The only improvement needed would be to auto-backfill on shipment creation so no manual sync is required.

---

## Appendix: What real FHL rows look like

**Sample email body:**
```
FHL/1
MBI/23212345678/SINKUL/T120K2400/MCARGO/SMART WATCHES/
HBS/HAWB-SG001/KUL/40/800/MCARGO/SMART WATCH SERIES X/
SHP/SGP WEARABLES SUPPLIERS/SIN
CNE/XYZ SDN BHD/KUL
HBS/HAWB-SG002/KUL/80/1600/MCARGO/FITNESS TRACKERS MODEL Y/
SHP/SGP SENSORS CORP/SIN
CNE/HEALTHY LIFE DISTRIBUTORS/KUL
```

**Parsed rows stored in `fhl_rows`:**
```
FHL  → 1
MBI  → 23212345678/SINKUL/T120K2400/MCARGO/SMART WATCHES/
HBS  → HAWB-SG001/KUL/40/800/MCARGO/SMART WATCH SERIES X/
SHP  → SGP WEARABLES SUPPLIERS/SIN
CNE  → XYZ SDN BHD/KUL
HBS  → HAWB-SG002/KUL/80/1600/MCARGO/FITNESS TRACKERS MODEL Y/
SHP  → SGP SENSORS CORP/SIN
CNE  → HEALTHY LIFE DISTRIBUTORS/KUL
```

**Synthetic rows from `shipments` for the same data:**
```
FHL  → ACIP
MBI  → 23212345678/PVGKUL/T1K1/MCARGO/SMART WATCHES/
TXT  → SMART WATCHES
SHP  → SGP WEARABLES SUPPLIERS/SIN
CNE  → XYZ SDN BHD/KUL
FLT  → MH341/PVG→KUL
```
