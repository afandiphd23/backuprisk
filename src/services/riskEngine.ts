// ─── Risk Intelligence Profiles ──────────────────────────────────────────────

/** Origin airport → base risk score (0–25). Based on historical seizure rates. */
export const originRiskMap: Record<string, number> = {
  PVG: 15, SZX: 15, CAN: 14, HKG: 5,  // China
  DXB: 12, AUH: 10, DOH: 8,           // Middle East
  SIN: 3,  BKK: 10, MNL: 12,          // SE Asia
  NRT: 2,  HND: 2,  ICN: 4,           // East Asia
  IST: 10, FRA: 2,  AMS: 3,  LHR: 4,  // Europe
  JFK: 3,  LAX: 3,  MIA: 8,           // Americas
};

/** Origin country → base risk score (fallback when airport not in originRiskMap). */
export const countryRiskMap: Record<string, number> = {
  China: 12, UAE: 10, Qatar: 8, India: 10, Pakistan: 14,
  Thailand: 10, Philippines: 12, Vietnam: 10, Myanmar: 15,
  Singapore: 2, Japan: 2, "South Korea": 3, "Hong Kong": 5,
  Germany: 2, Netherlands: 3, UK: 4, USA: 3,
};

/** Commodity keyword → [score, label]. Case-insensitive substring match. */
export const commodityRiskKeywords: [string, number, string][] = [
  ["lithium",          25, "Hazardous Materials — Lithium battery declaration"],
  ["battery",          20, "Hazardous Materials — Battery cargo"],
  ["luxury",           15, "High-Risk Commodity — Luxury goods"],
  ["replica",          25, "High-Risk Commodity — Suspected counterfeits"],
  ["weapon",           40, "Restricted — Arms / dual-use components"],
  ["firearm",          40, "Restricted — Firearms"],
  ["smart watch",      15, "High-Risk Commodity — Smart watches"],
  ["mobile phone",     12, "High-Risk Commodity — Mobile phones"],
  ["microchip",        15, "Dual-Use — Semiconductor components"],
  ["valve",            12, "Industrial — Potential misclassification"],
  ["tobacco",          30, "Excise Risk — Tobacco products"],
  ["alcohol",          25, "Excise Risk — Alcoholic beverages"],
  ["pharmaceutical",   18, "Regulated — Pharmaceuticals"],
  ["cosmetic",         10, "Regulated — Cosmetics"],
];

/** Transit hubs → risk score bump if origin matches. */
export const transitHubRisk: Record<string, number> = {
  DXB: 8, AUH: 6, DOH: 6, SIN: 3, HKG: 4, IST: 6,
};

// ─── Scoring Functions ───────────────────────────────────────────────────────

export interface CommodityRiskResult {
  score: number;
  flags: string[];
}

/**
 * Scan a commodity description against risk keywords.
 * Returns the highest-matching score and all matched labels.
 */
export function scanCommodityRisk(commodity: string): CommodityRiskResult {
  let score = 0;
  const flags: string[] = [];
  const lower = commodity.toLowerCase();

  for (const [keyword, kwScore, label] of commodityRiskKeywords) {
    if (lower.includes(keyword)) {
      score = Math.max(score, kwScore);
      flags.push(label);
    }
  }

  return { score, flags };
}

export interface OriginRiskResult {
  score: number;
  transitScore: number;
}

/**
 * Score origin risk from airport code and country name.
 */
export function scoreOriginRisk(origin: string, originCountry: string): OriginRiskResult {
  const airportScore = originRiskMap[origin] ?? 0;
  const countryScore = countryRiskMap[originCountry] ?? 0;
  const transitScore = transitHubRisk[origin] ?? 0;

  return {
    score: Math.max(airportScore, countryScore) + transitScore,
    transitScore,
  };
}

export interface ValuationRiskResult {
  score: number;
  label: string;
  ratio: number;
}

/**
 * Score valuation risk based on declared vs market value ratio.
 * ratio = estMarketValue / declaredValue.
 * Also detects over-invoicing (ratio < 0.7).
 */
export function scoreValuationRisk(declaredValue: number, estMarketValue: number): ValuationRiskResult {
  const declared = Math.max(1, declaredValue);
  const market = Math.max(1, estMarketValue);
  const ratio = market / declared;

  let score = 0;
  let label = "";

  if (ratio >= 5.0) {
    score = 40;
    label = `CRITICAL: Declared value is ${ratio.toFixed(1)}x below market — extreme undervaluation.`;
  } else if (ratio >= 3.0) {
    score = 30;
    label = `CRITICAL: Declared value is ${ratio.toFixed(1)}x below market — significant undervaluation.`;
  } else if (ratio >= 2.0) {
    score = 15;
    label = `WARNING: Declared value is ${ratio.toFixed(1)}x below market benchmark.`;
  } else if (ratio >= 1.5) {
    score = 8;
    label = `ELEVATED: Declared value is ${ratio.toFixed(1)}x below market — minor discrepancy.`;
  } else if (ratio < 0.7) {
    score = 10;
    label = `UNUSUAL: Declared value exceeds market benchmark (${ratio.toFixed(1)}x) — possible over-invoicing.`;
  } else {
    label = `NORMAL: Valuation within acceptable range (${ratio.toFixed(1)}x market/declared ratio).`;
  }

  return { score, label, ratio };
}

export interface WatchlistMatchResult {
  score: number;
  matchType: "EXACT" | "FUZZY" | null;
  matchedEntity: string | null;
  threatLevel: string | null;
  reason: string | null;
}

/**
 * Check consignee + shipper against a watchlist array for exact and fuzzy matches.
 */
export function scoreWatchlistMatch(
  consignee: string,
  shipper: string,
  watchlists: { entity: string; threatLevel: string; reason: string }[],
): WatchlistMatchResult {
  const consigneeLower = (consignee || "").toLowerCase();
  const shipperLower = (shipper || "").toLowerCase();

  let exactHit: typeof watchlists[0] | null = null;
  let fuzzyHit: typeof watchlists[0] | null = null;

  for (const w of watchlists) {
    const entityLower = w.entity.toLowerCase();

    // Exact match
    if (consigneeLower === entityLower || shipperLower === entityLower) {
      exactHit = w;
      break;
    }

    // Fuzzy / substring match (entity ≥ 4 chars)
    if (!fuzzyHit && entityLower.length >= 4) {
      if (
        (consigneeLower && (consigneeLower.includes(entityLower) || entityLower.includes(consigneeLower))) ||
        (shipperLower && (shipperLower.includes(entityLower) || entityLower.includes(shipperLower)))
      ) {
        fuzzyHit = w;
      }
    }
  }

  const hit = exactHit || fuzzyHit;
  if (!hit) {
    return { score: 0, matchType: null, matchedEntity: null, threatLevel: null, reason: null };
  }

  const matchType = exactHit ? ("EXACT" as const) : ("FUZZY" as const);
  const level = (hit.threatLevel || "").toLowerCase();
  let score = level === "high" ? 40 : level === "medium" ? 20 : 10;
  if (matchType === "FUZZY") score = Math.floor(score * 0.7);

  return {
    score,
    matchType,
    matchedEntity: hit.entity,
    threatLevel: hit.threatLevel,
    reason: hit.reason,
  };
}

/**
 * Compute the final status/lane from a cumulative risk score.
 */
export function computeStatus(riskScore: number): "RED LANE" | "INSPECT" | "GREEN LANE" {
  if (riskScore >= 85) return "RED LANE";
  if (riskScore >= 60) return "INSPECT";
  return "GREEN LANE";
}
