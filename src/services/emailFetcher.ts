import Imap from "imap";
import { simpleParser } from "mailparser";
import { db, pool } from "./db";

function parseFhlLines(text: string): { category: string; payload: string }[] {
  const lines = text.split(/\r?\n/);
  const rows: { category: string; payload: string }[] = [];
  let inBody = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (!inBody) {
      if (/^[A-Z]{2,}\//.test(line)) inBody = true;
      else continue;
    }
    const match = line.match(/^([A-Z0-9]{2,})\/(.+)/);
    if (match) rows.push({ category: match[1], payload: match[2] });
  }
  return rows;
}

function parseFfmManifest(text: string) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const fflLine = lines.find(l => l.startsWith("FFM/") || l.startsWith("FFL/"));
  if (!fflLine) return null;
  const parts = fflLine.split("/");
  return {
    flight: parts[1] || "UNKNOWN",
    origin: parts[2] || "",
    dest: parts[4] || "",
    mawb: parts[3] || "UNKNOWN-" + Date.now(),
  };
}

async function ingestFhlRows(rows: { category: string; payload: string }[]) {
  if (!rows.length) return;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const values = rows.map(r => [r.category, r.payload]);
    await conn.query("INSERT INTO fhl_rows (category, payload) VALUES ?", [values]);
    let mawb = "UNKNOWN-" + Math.floor(Math.random() * 10000);
    let commodity = "UNKNOWN CARGO";
    let shipper = "UNKNOWN SHIPPER";
    let consignee = "UNKNOWN CONSIGNEE";
    for (const r of rows) {
      if (r.category === "MBI") { const p = r.payload.split("/"); if (p[0]) mawb = p[0]; }
      else if (r.category === "TXT") commodity = r.payload.replace(/\s+/g, " ").trim();
      else if (r.category === "SHP") shipper = r.payload.replace(/\s+/g, " ").trim();
      else if (r.category === "CNE") consignee = r.payload.replace(/\s+/g, " ").trim();
    }
    const flightCode = "MH" + Math.floor(100 + Math.random() * 900);
    await conn.query(
      `INSERT INTO flights (flight, origin, dest, totalMAWB, highRiskCount, watchlistHits, revenueRisk, recommendedExam, eta, terminal)
       VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE flight=flight`,
      [flightCode, "PVG", "KUL", 1, 0, 0, 0, 0, "N/A", "KLIA Cargo Terminal 1"]
    );
    await conn.query(
      `INSERT INTO shipments (id, rank_order, mawb, flight, origin, originCountry, commodity, riskScore, status, shipper, consignee, declaredValue, estMarketValue, riskFactors, aiRecommendations, dynamicSummary, hawbList)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE rank_order=VALUES(rank_order)`,
      ["EMAIL-" + Date.now(), 99, mawb, flightCode, "PVG", "China", commodity,
       Math.floor(20 + Math.random() * 50), "Pending Import", shipper, consignee,
       5000 + Math.random() * 10000, 8000 + Math.random() * 15000,
       JSON.stringify([]), JSON.stringify([]), "Auto-ingested via email fetcher", JSON.stringify([])]
    );
    await conn.commit();
    console.log(`Email fetcher: ingested ${rows.length} FHL rows → MAWB ${mawb}`);
  } catch (e) {
    await conn.rollback();
    console.error("Email fetcher FHL error:", e);
  } finally {
    conn.release();
  }
}

async function ingestFfmManifest(manifest: { flight: string; origin: string; dest: string; mawb: string }) {
  try {
    await db.addFlight({
      flight: manifest.flight, origin: manifest.origin, dest: manifest.dest,
      totalMAWB: 1, highRiskCount: 0, watchlistHits: 0, revenueRisk: 0,
      recommendedExam: 0, eta: "N/A", terminal: "KLIA Cargo Terminal 1"
    });
    await db.addShipments([{
      id: "FFM-EMAIL-" + Date.now(), rank: 50, mawb: manifest.mawb,
      flight: manifest.flight, origin: manifest.origin, originCountry: "",
      commodity: "Auto-fetched manifest", riskScore: 0, status: "Pending Import",
      shipper: "", consignee: "", declaredValue: 0, estMarketValue: 0,
      hsSuggestion: "", riskFactors: [], aiRecommendations: [],
      dynamicSummary: "Auto-ingested from email manifest", hawbList: []
    }]);
    console.log(`Email fetcher: ingested FFM manifest → ${manifest.flight}`);
  } catch (e) {
    console.error("Email fetcher FFM error:", e);
  }
}

export function startEmailFetcher(intervalMs = 60000) {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  if (!user || !pass) {
    console.log("EMAIL_USER/PASS not set — email fetcher disabled");
    return;
  }
  const imap = new Imap({
    user, password: pass,
    host: process.env.EMAIL_HOST || "imap.gmail.com",
    port: Number(process.env.EMAIL_PORT) || 993,
    tls: true,
    tlsOptions: { rejectUnauthorized: false },
  });
  async function poll() {
    try {
      await new Promise<void>((resolve, reject) => {
        imap.once("ready", () => {
          imap.openBox("INBOX", false, async (err) => {
            if (err) { reject(err); return; }
            try {
              const results = await new Promise<number[]>((res, rej) => {
                imap.search(["UNSEEN"], (e, r) => e ? rej(e) : res(r || []));
              });
              if (!results.length) { imap.end(); resolve(); return; }
              const fetch = imap.fetch(results, { bodies: "" });
              let pending = results.length;
              fetch.on("message", (msg) => {
                let buffer = "";
                msg.on("body", (stream) => {
                  stream.on("data", (chunk: Buffer) => buffer += chunk.toString());
                });
                msg.once("end", async () => {
                  try {
                    const email = await simpleParser(buffer);
                    const content = (email.subject || "") + "\n" + (email.text || "");
                    if (/\bFHL\//.test(content)) {
                      const rows = parseFhlLines(content);
                      if (rows.length) await ingestFhlRows(rows);
                    } else if (/FF[LM]\//.test(content)) {
                      const manifest = parseFfmManifest(content);
                      if (manifest) await ingestFfmManifest(manifest);
                    }
                  } catch (e) {
                    console.error("Email parse error:", e);
                  } finally {
                    if (--pending <= 0) imap.end();
                  }
                });
              });
              fetch.once("error", (e) => { console.error("Fetch error:", e); imap.end(); });
            } catch (e) {
              imap.end(); reject(e);
            }
          });
        });
        imap.once("error", reject);
        imap.connect();
      });
    } catch (e) {
      console.error("Email poll error:", e);
    }
  }
  poll();
  setInterval(poll, intervalMs);
}
