import type { FhlRow } from './fhlParser';

export interface ShipmentRecord {
  id: string;
  mbi?: string;
  hbs?: string;
  hbsNumber?: string;       // First segment of HBS (bill number)
  route?: string;           // "SGN → VIE"
  origin?: string;
  destination?: string;
  shipper?: string;
  shipperAddress?: string;
  shipperCountry?: string;
  consignee?: string;
  consigneeAddress?: string;
  consigneeCountry?: string;
  commodity?: string;
  currency?: string;
  payTerms?: string;
  valueDecl?: string;
  commValue?: string;
  htsCodes: string[];
  ociInfo?: string;
  rows: FhlRow[];
}

// ── Helpers ────────────────────────────────────────────────────

function segFirst(payload: string): string {
  return payload.split('/')[0].replace(/\s+/g, ' ').trim();
}

function buildAddress(payload: string): string {
  return payload
    .split('/')
    .map(s => s.trim())
    .filter(Boolean)
    .join(', ');
}

function findCountry(payload: string): string | undefined {
  const segs = payload.split('/').map(s => s.trim()).filter(Boolean);
  // ISO 2-letter country code — scan from the end
  for (let i = segs.length - 1; i >= 0; i--) {
    if (/^[A-Z]{2}$/.test(segs[i])) return segs[i];
  }
  return undefined;
}

function parseRoute(hbs: string): { origin?: string; destination?: string } {
  const segs = hbs.split('/');
  // Segment index 1 should be the route code like "SGNVIE"
  for (let si = 1; si < Math.min(segs.length, 4); si++) {
    const s = segs[si].trim();
    const m = /^([A-Z]{3})([A-Z]{3})$/.exec(s);
    if (m) return { origin: m[1], destination: m[2] };
    if (s.length >= 6) {
      const o = s.slice(0, 3);
      const d = s.slice(-3);
      if (/^[A-Z]{3}$/.test(o) && /^[A-Z]{3}$/.test(d)) return { origin: o, destination: d };
    }
  }
  return {};
}

// ── Build a single record from its rows ────────────────────────

function buildRecord(rows: FhlRow[], idx: number): ShipmentRecord {
  const get = (cat: string) => rows.find(r => r.category === cat)?.payload;

  const mbi  = get('MBI');
  const hbs  = get('HBS');
  const txt  = get('TXT');
  const shp  = get('SHP');
  const cne  = get('CNE');
  const cvd  = get('CVD');
  const oci  = get('OCI');

  const { origin, destination } = hbs ? parseRoute(hbs) : {};

  let currency: string | undefined;
  let payTerms: string | undefined;
  let valueDecl: string | undefined;
  let commValue: string | undefined;
  if (cvd) {
    const segs = cvd.split('/').map(s => s.trim());
    currency  = segs[0] || undefined;
    payTerms  = segs[1] || undefined;
    valueDecl = segs[2] || undefined;
    commValue = segs[3] || undefined;
  }

  const htsCodes: string[] = [];
  for (const row of rows) {
    if (row.category === 'HTS') {
      for (const part of row.payload.split('/')) {
        const code = part.trim();
        if (code && /^\d/.test(code)) htsCodes.push(code);
      }
    }
  }

  return {
    id: `shipment-${idx}`,
    mbi,
    hbs,
    hbsNumber: hbs ? segFirst(hbs) : undefined,
    route: origin && destination ? `${origin} → ${destination}` : undefined,
    origin,
    destination,
    shipper:           shp ? segFirst(shp)     : undefined,
    shipperAddress:    shp ? buildAddress(shp)  : undefined,
    shipperCountry:    shp ? findCountry(shp)   : undefined,
    consignee:         cne ? segFirst(cne)      : undefined,
    consigneeAddress:  cne ? buildAddress(cne)  : undefined,
    consigneeCountry:  cne ? findCountry(cne)   : undefined,
    commodity:         txt ? txt.replace(/\s+/g, ' ').trim() : undefined,
    currency,
    payTerms,
    valueDecl,
    commValue,
    htsCodes,
    ociInfo: oci,
    rows,
  };
}

// ── Public API ─────────────────────────────────────────────────

/**
 * Group a flat FhlRow array into ShipmentRecord objects.
 * Splits on MBI rows — each MBI token marks a new house-bill shipment.
 * Falls back to treating the entire array as one shipment.
 */
export function groupShipments(rows: FhlRow[]): ShipmentRecord[] {
  if (rows.length === 0) return [];

  const groups: FhlRow[][] = [];
  let current: FhlRow[] = [];

  for (const row of rows) {
    // A new MBI row = start of next shipment block (but not the very first row)
    if (row.category === 'MBI' && current.some(r => r.category === 'MBI')) {
      groups.push(current);
      current = [];
    }
    current.push(row);
  }
  if (current.length > 0) groups.push(current);

  // Keep only groups that contain at least one meaningful row
  const MEANINGFUL = new Set(['MBI', 'HBS', 'SHP', 'CNE', 'CVD', 'TXT', 'HTS']);
  const meaningful = groups.filter(g => g.some(r => MEANINGFUL.has(r.category)));

  const source = meaningful.length > 0 ? meaningful : [rows];
  return source.map((g, i) => buildRecord(g, i));
}
