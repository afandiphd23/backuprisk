import type { FhlRow } from './fhlParser';
import { parseCvd, extractHtsCodes } from './rowsToFields';

export interface Breakdown {
  label: string;
  count: number;
}

function toBreakdown(tally: Record<string, number>): Breakdown[] {
  return Object.entries(tally)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

function firstSegment(payload: string): string {
  return payload.split('/')[0].replace(/\s+/g, ' ').trim();
}

/** Build a tally from rows matching `category`, keyed by `keyOf`. */
function tallyBy(rows: FhlRow[], category: string, keyOf: (payload: string) => string | string[]): Breakdown[] {
  const tally: Record<string, number> = {};
  for (const row of rows) {
    if (row.category !== category) continue;
    const keys = keyOf(row.payload);
    const list = Array.isArray(keys) ? keys : [keys];
    for (const k of list) {
      if (k) tally[k] = (tally[k] || 0) + 1;
    }
  }
  return toBreakdown(tally);
}

/** Count occurrences of each currency from CVD rows. */
export function analyzeCurrency(rows: FhlRow[]): Breakdown[] {
  const tally: Record<string, number> = {};
  for (const row of rows) {
    if (row.category !== 'CVD') continue;
    const currency = parseCvd(row.payload).currency;
    if (currency) tally[currency] = (tally[currency] || 0) + 1;
  }
  return toBreakdown(tally);
}

/** Count occurrences of each HTS tariff code across all HTS rows. */
export function analyzeHtsCodes(rows: FhlRow[]): Breakdown[] {
  const tally: Record<string, number> = {};
  for (const code of extractHtsCodes(rows)) {
    tally[code] = (tally[code] || 0) + 1;
  }
  return toBreakdown(tally);
}

/** Count occurrences of each commodity from TXT rows. */
export function analyzeCommodities(rows: FhlRow[]): Breakdown[] {
  return tallyBy(rows, 'TXT', (p) => p.replace(/\s+/g, ' ').trim());
}

/** Count occurrences of each OCI route (full payload). */
export function analyzeRoutes(rows: FhlRow[]): Breakdown[] {
  return tallyBy(rows, 'OCI', (p) => p.trim());
}

/** Count unique shippers (first segment of SHP). */
export function countUniqueShippers(rows: FhlRow[]): number {
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.category !== 'SHP') continue;
    const name = firstSegment(row.payload);
    if (name) seen.add(name);
  }
  return seen.size;
}

/** Count unique consignees (first segment of CNE). */
export function countUniqueConsignees(rows: FhlRow[]): number {
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.category !== 'CNE') continue;
    const name = firstSegment(row.payload);
    if (name) seen.add(name);
  }
  return seen.size;
}

/** Top shipper companies (first segment of SHP). */
export function analyzeShippers(rows: FhlRow[]): Breakdown[] {
  return tallyBy(rows, 'SHP', firstSegment);
}

/** Top consignee companies (first segment of CNE). */
export function analyzeConsignees(rows: FhlRow[]): Breakdown[] {
  return tallyBy(rows, 'CNE', firstSegment);
}

/**
 * Origin / destination airports from HBS (segment 2 = route like SG/VIE).
 * HBS/6041350813/SGNVIE/107/K1666.0/107/...
 * where the 3rd segment encodes origin+destination airport codes.
 */
export function analyzeAirports(rows: FhlRow[]): { origins: Breakdown[]; destinations: Breakdown[] } {
  const origins: Record<string, number> = {};
  const destinations: Record<string, number> = {};
  for (const row of rows) {
    if (row.category !== 'HBS') continue;
    const segments = row.payload.split('/');
    const route = segments[2];
    if (!route) continue;
    // Route may look like "SGNVIE" (3-letter IATA codes) — try to split
    const m = /^([A-Z]{3})([A-Z]{3})$/.exec(route);
    if (m) {
      origins[m[1]] = (origins[m[1]] || 0) + 1;
      destinations[m[2]] = (destinations[m[2]] || 0) + 1;
    } else if (route.length >= 6) {
      const o = route.slice(0, 3);
      const d = route.slice(-3);
      if (/^[A-Z]{3}$/.test(o)) origins[o] = (origins[o] || 0) + 1;
      if (/^[A-Z]{3}$/.test(d)) destinations[d] = (destinations[d] || 0) + 1;
    }
  }
  return { origins: toBreakdown(origins), destinations: toBreakdown(destinations) };
}

/**
 * Shipper / consignee countries.
 * SHP payload segment layout: NAME/.../COUNTRY/ZIP — the last meaningful
 * segment before the last is treated as country.
 */
function extractCountry(payload: string): string | undefined {
  const segments = payload.split('/').map(s => s.trim()).filter(Boolean);
  if (segments.length < 2) return undefined;
  // 2-letter ISO country code is typically the second-to-last segment
  const candidate = segments[segments.length - 2];
  return /^[A-Z]{2}$/.test(candidate) ? candidate : undefined;
}

export function analyzeShipperCountries(rows: FhlRow[]): Breakdown[] {
  const tally: Record<string, number> = {};
  for (const row of rows) {
    if (row.category !== 'SHP') continue;
    const c = extractCountry(row.payload);
    if (c) tally[c] = (tally[c] || 0) + 1;
  }
  return toBreakdown(tally);
}

export function analyzeConsigneeCountries(rows: FhlRow[]): Breakdown[] {
  const tally: Record<string, number> = {};
  for (const row of rows) {
    if (row.category !== 'CNE') continue;
    const c = extractCountry(row.payload);
    if (c) tally[c] = (tally[c] || 0) + 1;
  }
  return toBreakdown(tally);
}

/** Count occurrences of each payment term (PP/CC) from CVD rows. */
export function analyzePayTerms(rows: FhlRow[]): Breakdown[] {
  const tally: Record<string, number> = {};
  for (const row of rows) {
    if (row.category !== 'CVD') continue;
    const term = parseCvd(row.payload).payTerms;
    if (term) tally[term] = (tally[term] || 0) + 1;
  }
  return toBreakdown(tally);
}
