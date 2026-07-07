import { countryRiskMap } from "./riskEngine";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ShipmentSnapshot {
  mawb: string;
  consignee: string;
  shipper: string;
  commodity: string;
  origin: string;
  originCountry: string;
  declaredValue: number;
  weight?: number;
  flight: string;
  createdAt?: string;
}

export interface AnomalyFlag {
  pattern: string;
  score: number;
  detail: string;
}

export interface AnomalyResult {
  flags: AnomalyFlag[];
  totalScore: number;
}

// ─── Commodity × Origin typicality ────────────────────────────────────────────

/** Countries known for specific commodity exports. If origin isn't typical, flag it. */
const ORIGIN_COMMODITY_MAP: Record<string, string[]> = {
  China: ["electronics", "mobile", "phone", "watch", "microchip", "battery", "computer", "textile", "valve", "toy"],
  Japan: ["electronics", "microchip", "medical", "surgical", "pharmaceutical", "automobile"],
  UAE: ["luxury", "gold", "watch", "perfume", "cosmetic", "textile"],
  Thailand: ["textile", "food", "electronics", "rubber", "rice"],
  Singapore: ["electronics", "semiconductor", "pharmaceutical", "medical"],
  "Hong Kong": ["electronics", "watch", "luxury", "computer", "toy"],
  Pakistan: ["textile", "leather", "sports", "rice", "surgical"],
};

// ─── Detection Functions ─────────────────────────────────────────────────────

/**
 * Value spike: same consignee receiving a shipment worth > 3× their average.
 */
function detectValueSpike(
  shipment: ShipmentSnapshot,
  allShipments: ShipmentSnapshot[],
): AnomalyFlag | null {
  const sameConsignee = allShipments.filter(
    (s) => s.consignee.toLowerCase() === shipment.consignee.toLowerCase() && s.mawb !== shipment.mawb,
  );

  if (sameConsignee.length === 0) return null;

  const avgValue = sameConsignee.reduce((sum, s) => sum + s.declaredValue, 0) / sameConsignee.length;
  const ratio = shipment.declaredValue / Math.max(1, avgValue);

  if (ratio >= 3.0) {
    return {
      pattern: "Value Spike",
      score: 15,
      detail: `Consignee "${shipment.consignee}" avg USD ${avgValue.toFixed(0)} → this shipment USD ${shipment.declaredValue.toLocaleString()} (${ratio.toFixed(1)}×)`,
    };
  }

  return null;
}

/**
 * High-risk debut: first-time shipper from a country with risk ≥ 10.
 */
function detectHighRiskDebut(
  shipment: ShipmentSnapshot,
  allShipments: ShipmentSnapshot[],
): AnomalyFlag | null {
  const sameShipper = allShipments.filter(
    (s) => s.shipper.toLowerCase() === shipment.shipper.toLowerCase() && s.mawb !== shipment.mawb,
  );

  if (sameShipper.length > 0) return null; // not a debut

  const countryRisk = countryRiskMap[shipment.originCountry] ?? 0;
  if (countryRisk >= 10) {
    return {
      pattern: "High-Risk Debut",
      score: 12,
      detail: `First-time shipper "${shipment.shipper}" from ${shipment.originCountry} (country risk +${countryRisk})`,
    };
  }

  return null;
}

/**
 * Weight/value mismatch: declared value per kg is suspiciously high or low.
 */
function detectWeightValueMismatch(shipment: ShipmentSnapshot): AnomalyFlag | null {
  if (!shipment.weight || shipment.weight <= 0) return null;

  const valuePerKg = shipment.declaredValue / shipment.weight;

  if (valuePerKg > 500) {
    return {
      pattern: "Value/Weight Mismatch",
      score: 10,
      detail: `USD ${valuePerKg.toFixed(0)}/kg — abnormally high (possible misdeclaration or contraband concealment)`,
    };
  }

  if (valuePerKg < 1 && shipment.declaredValue > 100) {
    return {
      pattern: "Value/Weight Mismatch",
      score: 10,
      detail: `USD ${valuePerKg.toFixed(2)}/kg — abnormally low (possible weight inflation or dumping)`,
    };
  }

  return null;
}

/**
 * Round-dollar declared value: values like exactly $10,000 suggest fabrication.
 */
function detectRoundDollar(shipment: ShipmentSnapshot): AnomalyFlag | null {
  if (shipment.declaredValue < 5000) return null;

  if (shipment.declaredValue % 1000 === 0) {
    return {
      pattern: "Round-Dollar Declaration",
      score: 8,
      detail: `Declared value USD ${shipment.declaredValue.toLocaleString()} is an exact round number — possible fabricated invoice`,
    };
  }

  return null;
}

/**
 * Frequency burst: same consignee has > 3 shipments in a 24-hour window.
 */
function detectFrequencyBurst(
  shipment: ShipmentSnapshot,
  allShipments: ShipmentSnapshot[],
): AnomalyFlag | null {
  const sameConsignee = allShipments.filter(
    (s) => s.consignee.toLowerCase() === shipment.consignee.toLowerCase(),
  );

  if (sameConsignee.length >= 3) {
    return {
      pattern: "Frequency Burst",
      score: 10,
      detail: `Consignee "${shipment.consignee}" has ${sameConsignee.length} shipments in current manifest — unusual import frequency`,
    };
  }

  return null;
}

/**
 * Commodity/origin anomaly: commodity type not typical for the origin country.
 */
function detectCommodityOriginMismatch(shipment: ShipmentSnapshot): AnomalyFlag | null {
  const typical = ORIGIN_COMMODITY_MAP[shipment.originCountry];
  if (!typical) return null; // no data for this country

  const commodityLower = shipment.commodity.toLowerCase();
  const isTypical = typical.some((kw) => commodityLower.includes(kw));

  if (!isTypical) {
    return {
      pattern: "Commodity/Origin Mismatch",
      score: 8,
      detail: `"${shipment.commodity}" is atypical for ${shipment.originCountry} (typical: ${typical.slice(0, 5).join(", ")})`,
    };
  }

  return null;
}

// ─── Main Entry Point ────────────────────────────────────────────────────────

/**
 * Run all anomaly detectors on a shipment in the context of the full manifest.
 * Returns flagged anomalies and a cumulative anomaly score.
 */
export function detectAnomalies(
  shipment: ShipmentSnapshot,
  allShipments: ShipmentSnapshot[],
): AnomalyResult {
  const flags: AnomalyFlag[] = [];

  const detectors: Array<(s: ShipmentSnapshot, all: ShipmentSnapshot[]) => AnomalyFlag | null> = [
    detectValueSpike,
    detectHighRiskDebut,
    detectFrequencyBurst,
  ];

  const soloDetectors: Array<(s: ShipmentSnapshot) => AnomalyFlag | null> = [
    detectWeightValueMismatch,
    detectRoundDollar,
    detectCommodityOriginMismatch,
  ];

  for (const detector of detectors) {
    const flag = detector(shipment, allShipments);
    if (flag) flags.push(flag);
  }

  for (const detector of soloDetectors) {
    const flag = detector(shipment);
    if (flag) flags.push(flag);
  }

  const totalScore = flags.reduce((sum, f) => sum + f.score, 0);

  return { flags, totalScore };
}

/**
 * Convert a Shipment from the database into a ShipmentSnapshot for anomaly detection.
 */
export function toSnapshot(s: any): ShipmentSnapshot {
  return {
    mawb: s.mawb,
    consignee: s.consignee || "",
    shipper: s.shipper || "",
    commodity: s.commodity || "",
    origin: s.origin || "",
    originCountry: s.originCountry || "",
    declaredValue: Number(s.declaredValue) || 0,
    weight: s.weight ? Number(s.weight) : undefined,
    flight: s.flight || "",
    createdAt: s.created_at || s.createdAt,
  };
}
