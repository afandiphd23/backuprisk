import type { FhlRow } from './fhlParser';

export interface CvdFields {
  currency?: string;     // e.g. USD
  payTerms?: string;     // e.g. PP (Prepaid), CC (Collect)
  valueDecl?: string;    // e.g. NVD (No Value Declared)
  commValue?: string;    // e.g. NCV (No Commercial Value)
  extra?: string;        // remaining segment after first 4
  raw?: string;          // full original payload
}

export type ParsedFields = {
  FHL?: string;
  MBI?: string;
  HBS?: string;
  Commodity?: string;
  'Shipper (OCI)'?: string;
  'Consignee (CNE)'?: string;
  'Currency / Terms'?: string;
  CvdFields?: CvdFields;
  HtsCodes?: string[];
};

function cleanSpaces(s: string) {
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Parse a CVD payload like "USD/PP/NVD/NCV/XXX" into structured fields.
 */
export function parseCvd(payload: string): CvdFields {
  const segments = payload.split('/').map(s => s.trim()).filter(Boolean);
  return {
    currency: segments[0],
    payTerms: segments[1],
    valueDecl: segments[2],
    commValue: segments[3],
    extra: segments.slice(4).join('/') || undefined,
    raw: payload,
  };
}

/**
 * Extract all HTS codes from HTS rows.
 * HTS payloads may contain multiple codes separated by '/' (from continuation lines).
 */
export function extractHtsCodes(rows: FhlRow[]): string[] {
  const codes: string[] = [];
  for (const row of rows) {
    if (row.category !== 'HTS') continue;
    const parts = row.payload.split('/');
    for (const part of parts) {
      const code = part.trim();
      if (code && /^\d/.test(code)) {
        codes.push(code);
      }
    }
  }
  return codes;
}

/**
 * Convert raw rows into structured ParsedFields.
 */
export function rowsToFields(rows: FhlRow[]): ParsedFields {
  const pickPayload = (cat: string) => rows.find(r => r.category === cat)?.payload;

  const fhl = pickPayload('FHL');
  const mbi = pickPayload('MBI');
  const hbs = pickPayload('HBS');
  const txt = pickPayload('TXT');
  const shp = pickPayload('SHP');
  const cne = pickPayload('CNE');
  const cvd = pickPayload('CVD');

  // TXT looks like: "FACELLE PAPERBO" (often plus HTS info)
  const commodity = txt ? cleanSpaces(txt.replace(/^FACELLE\s+/i, 'FACELLE ')) : undefined;

  // SHP payload sometimes contains multiple lines joined with '/'
  const shipper = shp ? cleanSpaces(shp.replace(/^SCAVI\s+/i, 'SCAVI ')) : undefined;

  // CNE payload similarly
  const consignee = cne ? cleanSpaces(cne.replace(/^NEW\s+/i, 'NEW ')) : undefined;

  const currencyTerms = cvd ? cleanSpaces(cvd) : undefined;
  const cvdFields = cvd ? parseCvd(cvd) : undefined;
  const htsCodes = extractHtsCodes(rows);

  const out: ParsedFields = {};
  if (fhl) out.FHL = fhl;
  if (mbi) out.MBI = mbi;
  if (hbs) out.HBS = hbs;
  if (commodity) out.Commodity = commodity;
  if (shipper) out['Shipper (OCI)'] = shipper;
  if (consignee) out['Consignee (CNE)'] = consignee;
  if (currencyTerms) out['Currency / Terms'] = currencyTerms;
  if (cvdFields) out.CvdFields = cvdFields;
  if (htsCodes.length > 0) out.HtsCodes = htsCodes;

  return out;
}
