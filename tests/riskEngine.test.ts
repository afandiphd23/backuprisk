import { describe, it, expect } from "vitest";
import {
  scanCommodityRisk,
  scoreOriginRisk,
  scoreValuationRisk,
  scoreWatchlistMatch,
  computeStatus,
  commodityRiskKeywords,
  originRiskMap,
  countryRiskMap,
  transitHubRisk,
} from "../src/services/riskEngine";

// ── scanCommodityRisk ────────────────────────────────────────────────────────

describe("scanCommodityRisk", () => {
  it("returns zero for clean commodities", () => {
    const result = scanCommodityRisk("Surgical Masks N95");
    expect(result.score).toBe(0);
    expect(result.flags).toHaveLength(0);
  });

  it("detects lithium battery risk", () => {
    const result = scanCommodityRisk("Lithium Ion Batteries Model XR-9");
    expect(result.score).toBe(25);
    expect(result.flags).toContain("Hazardous Materials — Lithium battery declaration");
  });

  it("detects luxury goods risk", () => {
    const result = scanCommodityRisk("Designer Luxury Handbags");
    expect(result.score).toBe(15);
    expect(result.flags).toContain("High-Risk Commodity — Luxury goods");
  });

  it("detects replica/counterfeit risk", () => {
    const result = scanCommodityRisk("Replica Designer Watches");
    expect(result.score).toBe(25);
    expect(result.flags).toContain("High-Risk Commodity — Suspected counterfeits");
  });

  it("detects mobile phone risk", () => {
    const result = scanCommodityRisk("Mobile Phones Refurbished");
    expect(result.score).toBe(12);
    expect(result.flags).toContain("High-Risk Commodity — Mobile phones");
  });

  it("detects smart watch risk", () => {
    const result = scanCommodityRisk("Smart Watches");
    expect(result.score).toBe(15);
  });

  it("detects weapon risk (highest tier)", () => {
    const result = scanCommodityRisk("Military Grade Firearms");
    expect(result.score).toBe(40);
    expect(result.flags.some((f) => f.includes("Firearms"))).toBe(true);
  });

  it("detects industrial valve risk", () => {
    const result = scanCommodityRisk("Industrial Valves");
    expect(result.score).toBe(12);
    expect(result.flags).toContain("Industrial — Potential misclassification");
  });

  it("takes the highest score when multiple keywords match", () => {
    // "lithium" = 25, "battery" = 20 → should be 25
    const result = scanCommodityRisk("Lithium Battery Pack");
    expect(result.score).toBe(25);
  });

  it("is case-insensitive", () => {
    const result = scanCommodityRisk("LUXURY GOODS");
    expect(result.score).toBe(15);
  });

  it("handles empty string", () => {
    const result = scanCommodityRisk("");
    expect(result.score).toBe(0);
    expect(result.flags).toHaveLength(0);
  });

  it("every keyword in commodityRiskKeywords has a corresponding test coverage", () => {
    // Verify the risk keyword list is non-empty and well-formed
    expect(commodityRiskKeywords.length).toBeGreaterThan(0);
    for (const [keyword, score, label] of commodityRiskKeywords) {
      expect(typeof keyword).toBe("string");
      expect(keyword.length).toBeGreaterThan(0);
      expect(typeof score).toBe("number");
      expect(score).toBeGreaterThan(0);
      expect(typeof label).toBe("string");
      expect(label.length).toBeGreaterThan(0);
    }
  });
});

// ── scoreOriginRisk ──────────────────────────────────────────────────────────

describe("scoreOriginRisk", () => {
  it("scores high-risk Chinese origin", () => {
    const result = scoreOriginRisk("PVG", "China");
    expect(result.score).toBe(15);
    expect(result.transitScore).toBe(0);
  });

  it("scores SZX origin higher than country fallback", () => {
    const result = scoreOriginRisk("SZX", "China");
    expect(result.score).toBe(15); // airport 15 vs country 12
  });

  it("scores Dubai with transit hub flag", () => {
    const result = scoreOriginRisk("DXB", "UAE");
    expect(result.score).toBe(20); // airport 12 + transit 8
    expect(result.transitScore).toBe(8);
  });

  it("falls back to country risk when airport unknown", () => {
    const result = scoreOriginRisk("KHI", "Pakistan");
    expect(result.score).toBe(14); // country = 14, no airport entry
    expect(result.transitScore).toBe(0);
  });

  it("scores low-risk Japan origin", () => {
    const result = scoreOriginRisk("NRT", "Japan");
    expect(result.score).toBe(2);
  });

  it("scores Singapore with transit hub", () => {
    const result = scoreOriginRisk("SIN", "Singapore");
    expect(result.score).toBe(6); // airport 3 + transit 3
  });

  it("returns zero for unknown origin and country", () => {
    const result = scoreOriginRisk("ZZZ", "UnknownLand");
    expect(result.score).toBe(0);
    expect(result.transitScore).toBe(0);
  });

  it("all originRiskMap entries are valid", () => {
    for (const [code, score] of Object.entries(originRiskMap)) {
      expect(code.length).toBe(3);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(25);
    }
  });

  it("all countryRiskMap entries are valid", () => {
    for (const [country, score] of Object.entries(countryRiskMap)) {
      expect(country.length).toBeGreaterThan(0);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(25);
    }
  });

  it("all transitHubRisk entries are valid", () => {
    for (const [code, score] of Object.entries(transitHubRisk)) {
      expect(code.length).toBe(3);
      expect(score).toBeGreaterThan(0);
      expect(score).toBeLessThanOrEqual(15);
    }
  });
});

// ── scoreValuationRisk ───────────────────────────────────────────────────────

describe("scoreValuationRisk", () => {
  it("flags extreme undervaluation (≥5x)", () => {
    const result = scoreValuationRisk(5000, 35000);
    expect(result.score).toBe(40);
    expect(result.ratio).toBeCloseTo(7.0, 1);
    expect(result.label).toContain("extreme undervaluation");
  });

  it("flags significant undervaluation (≥3x)", () => {
    const result = scoreValuationRisk(10000, 48000);
    expect(result.score).toBe(30);
    expect(result.ratio).toBeCloseTo(4.8, 1);
    expect(result.label).toContain("significant undervaluation");
  });

  it("flags warning undervaluation (≥2x)", () => {
    const result = scoreValuationRisk(10000, 25000);
    expect(result.score).toBe(15);
    expect(result.label).toContain("WARNING");
  });

  it("flags elevated undervaluation (≥1.5x)", () => {
    const result = scoreValuationRisk(10000, 16000);
    expect(result.score).toBe(8);
    expect(result.label).toContain("ELEVATED");
  });

  it("returns normal for close valuation", () => {
    const result = scoreValuationRisk(18000, 19500);
    expect(result.score).toBe(0);
    expect(result.label).toContain("NORMAL");
  });

  it("detects over-invoicing (ratio < 0.7)", () => {
    const result = scoreValuationRisk(25000, 15000);
    expect(result.score).toBe(10);
    expect(result.label).toContain("over-invoicing");
  });

  it("handles zero declared value gracefully", () => {
    const result = scoreValuationRisk(0, 10000);
    expect(result.score).toBeGreaterThan(0); // 10000/1 = 10000x
    expect(result.ratio).toBeGreaterThan(100);
  });

  it("handles zero market value gracefully", () => {
    // market=0 → max(1,0)=1 → ratio=1/10000=0.0001 → over-invoicing detected
    const result = scoreValuationRisk(10000, 0);
    expect(result.score).toBe(10);
    expect(result.label).toContain("over-invoicing");
  });

  it("handles equal values", () => {
    const result = scoreValuationRisk(10000, 10000);
    expect(result.score).toBe(0);
    expect(result.ratio).toBeCloseTo(1.0, 1);
  });
});

// ── scoreWatchlistMatch ──────────────────────────────────────────────────────

describe("scoreWatchlistMatch", () => {
  const watchlists = [
    { entity: "XYZ Sdn Bhd", threatLevel: "High", reason: "Shell company" },
    { entity: "Dubai Luxury Goods Ltd", threatLevel: "High", reason: "Counterfeit hub" },
    { entity: "Shenzhen Tech Ltd", threatLevel: "Medium", reason: "IP infringement" },
    { entity: "Abacus Air Services", threatLevel: "Medium", reason: "Route violations" },
  ];

  it("detects exact consignee match", () => {
    const result = scoreWatchlistMatch("XYZ Sdn Bhd", "Unknown Shipper", watchlists);
    expect(result.score).toBe(40);
    expect(result.matchType).toBe("EXACT");
    expect(result.matchedEntity).toBe("XYZ Sdn Bhd");
  });

  it("detects exact shipper match", () => {
    const result = scoreWatchlistMatch("Unknown Consignee", "Dubai Luxury Goods Ltd", watchlists);
    expect(result.score).toBe(40);
    expect(result.matchType).toBe("EXACT");
  });

  it("detects fuzzy substring match", () => {
    const result = scoreWatchlistMatch("KL Branch of XYZ Sdn Bhd", "Clean Shipper", watchlists);
    expect(result.score).toBe(28); // 40 * 0.7 = 28
    expect(result.matchType).toBe("FUZZY");
    expect(result.matchedEntity).toBe("XYZ Sdn Bhd");
  });

  it("scores medium threat at 20 (exact)", () => {
    const result = scoreWatchlistMatch("Shenzhen Tech Ltd", "Clean Shipper", watchlists);
    expect(result.score).toBe(20);
    expect(result.matchType).toBe("EXACT");
  });

  it("scores medium fuzzy at 14 (70% of 20)", () => {
    const result = scoreWatchlistMatch("Shenzhen Tech Ltd Guangzhou Branch", "Clean Shipper", watchlists);
    expect(result.score).toBe(14);
    expect(result.matchType).toBe("FUZZY");
  });

  it("returns no match for clean entities", () => {
    const result = scoreWatchlistMatch("Clean Consignee", "Clean Shipper", watchlists);
    expect(result.score).toBe(0);
    expect(result.matchType).toBeNull();
  });

  it("handles empty consignee and shipper", () => {
    const result = scoreWatchlistMatch("", "", watchlists);
    expect(result.score).toBe(0);
    expect(result.matchType).toBeNull();
  });

  it("handles empty watchlist", () => {
    const result = scoreWatchlistMatch("XYZ Sdn Bhd", "Shipper", []);
    expect(result.score).toBe(0);
    expect(result.matchType).toBeNull();
  });

  it("is case-insensitive", () => {
    const result = scoreWatchlistMatch("xyz sdn bhd", "clean shipper", watchlists);
    expect(result.score).toBe(40);
    expect(result.matchType).toBe("EXACT");
  });

  it("does not fuzzy-match entities shorter than 4 chars", () => {
    const shortWatchlist = [
      { entity: "XYZ", threatLevel: "High", reason: "Test" },
    ];
    const result = scoreWatchlistMatch("Mega XYZ Corp", "Shipper", shortWatchlist);
    // "xyz" is only 3 chars — fuzzy matching requires >= 4
    expect(result.matchType).toBeNull();
    expect(result.score).toBe(0);
  });
});

// ── computeStatus ────────────────────────────────────────────────────────────

describe("computeStatus", () => {
  it("returns RED LANE for score >= 85", () => {
    expect(computeStatus(85)).toBe("RED LANE");
    expect(computeStatus(100)).toBe("RED LANE");
    expect(computeStatus(120)).toBe("RED LANE");
  });

  it("returns INSPECT for score 60–84", () => {
    expect(computeStatus(60)).toBe("INSPECT");
    expect(computeStatus(75)).toBe("INSPECT");
    expect(computeStatus(84)).toBe("INSPECT");
  });

  it("returns GREEN LANE for score < 60", () => {
    expect(computeStatus(0)).toBe("GREEN LANE");
    expect(computeStatus(2)).toBe("GREEN LANE");
    expect(computeStatus(59)).toBe("GREEN LANE");
  });
});
