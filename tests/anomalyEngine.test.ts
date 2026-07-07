import { describe, it, expect } from "vitest";
import { detectAnomalies, toSnapshot, ShipmentSnapshot } from "../src/services/anomalyEngine";

// ── Helpers ──────────────────────────────────────────────────────────────────

function snap(overrides: Partial<ShipmentSnapshot> = {}): ShipmentSnapshot {
  return {
    mawb: "TEST-001",
    consignee: "Normal Importer Sdn Bhd",
    shipper: "Regular Exporter Co",
    commodity: "Electronics",
    origin: "PVG",
    originCountry: "China",
    declaredValue: 10000,
    weight: 200,
    flight: "MH389",
    ...overrides,
  };
}

// ── Value Spike ──────────────────────────────────────────────────────────────

describe("Value Spike detection", () => {
  it("flags when consignee value is 3× above their average", () => {
    const shipment = snap({ mawb: "SPIKE-1", consignee: "ABC Corp", declaredValue: 50000 });
    const all = [
      shipment,
      snap({ mawb: "HIST-1", consignee: "ABC Corp", declaredValue: 10000 }),
      snap({ mawb: "HIST-2", consignee: "ABC Corp", declaredValue: 8000 }),
    ];

    const result = detectAnomalies(shipment, all);
    const spike = result.flags.find((f) => f.pattern === "Value Spike");
    expect(spike).toBeDefined();
    expect(spike!.score).toBe(15);
    expect(spike!.detail).toContain("ABC Corp");
  });

  it("does not flag normal variance", () => {
    const shipment = snap({ mawb: "NORM-1", consignee: "ABC Corp", declaredValue: 12000 });
    const all = [
      shipment,
      snap({ mawb: "HIST-1", consignee: "ABC Corp", declaredValue: 10000 }),
    ];

    const result = detectAnomalies(shipment, all);
    expect(result.flags.find((f) => f.pattern === "Value Spike")).toBeUndefined();
  });

  it("does not flag first-time consignee (no history)", () => {
    const shipment = snap({ mawb: "NEW-1", consignee: "Brand New Corp", declaredValue: 50000 });
    const all = [shipment];

    const result = detectAnomalies(shipment, all);
    expect(result.flags.find((f) => f.pattern === "Value Spike")).toBeUndefined();
  });
});

// ── High-Risk Debut ──────────────────────────────────────────────────────────

describe("High-Risk Debut detection", () => {
  it("flags first-time shipper from high-risk country", () => {
    const shipment = snap({
      mawb: "DEBUT-1",
      shipper: "New Karachi Exporter",
      origin: "KHI",
      originCountry: "Pakistan",
    });
    const all = [shipment];

    const result = detectAnomalies(shipment, all);
    const debut = result.flags.find((f) => f.pattern === "High-Risk Debut");
    expect(debut).toBeDefined();
    expect(debut!.score).toBe(12);
    expect(debut!.detail).toContain("Pakistan");
  });

  it("does not flag known shipper", () => {
    const shipment = snap({
      mawb: "KNOWN-1",
      shipper: "Repeat Exporter",
      origin: "KHI",
      originCountry: "Pakistan",
    });
    const all = [
      shipment,
      snap({ mawb: "HIST-1", shipper: "Repeat Exporter" }),
    ];

    const result = detectAnomalies(shipment, all);
    expect(result.flags.find((f) => f.pattern === "High-Risk Debut")).toBeUndefined();
  });

  it("does not flag first-time shipper from low-risk country", () => {
    const shipment = snap({
      mawb: "SAFE-1",
      shipper: "New Tokyo Supplier",
      origin: "NRT",
      originCountry: "Japan",
    });
    const all = [shipment];

    const result = detectAnomalies(shipment, all);
    expect(result.flags.find((f) => f.pattern === "High-Risk Debut")).toBeUndefined();
  });
});

// ── Weight/Value Mismatch ────────────────────────────────────────────────────

describe("Weight/Value Mismatch detection", () => {
  it("flags abnormally high value per kg", () => {
    const shipment = snap({ declaredValue: 30000, weight: 10 });
    const result = detectAnomalies(shipment, [shipment]);
    const flag = result.flags.find((f) => f.pattern === "Value/Weight Mismatch");
    expect(flag).toBeDefined();
    expect(flag!.score).toBe(10);
    expect(flag!.detail).toContain("3000");
  });

  it("flags abnormally low value per kg", () => {
    const shipment = snap({ declaredValue: 1000, weight: 5000 });
    const result = detectAnomalies(shipment, [shipment]);
    const flag = result.flags.find((f) => f.pattern === "Value/Weight Mismatch");
    expect(flag).toBeDefined();
    expect(flag!.detail).toContain("0.20");
  });

  it("does not flag normal value per kg", () => {
    const shipment = snap({ declaredValue: 10000, weight: 200 }); // $50/kg
    const result = detectAnomalies(shipment, [shipment]);
    expect(result.flags.find((f) => f.pattern === "Value/Weight Mismatch")).toBeUndefined();
  });

  it("skips when weight is missing", () => {
    const shipment = snap({ weight: undefined });
    const result = detectAnomalies(shipment, [shipment]);
    expect(result.flags.find((f) => f.pattern === "Value/Weight Mismatch")).toBeUndefined();
  });
});

// ── Round-Dollar Declaration ─────────────────────────────────────────────────

describe("Round-Dollar Declaration detection", () => {
  it("flags exact $10,000", () => {
    const shipment = snap({ declaredValue: 10000 });
    const result = detectAnomalies(shipment, [shipment]);
    const flag = result.flags.find((f) => f.pattern === "Round-Dollar Declaration");
    expect(flag).toBeDefined();
    expect(flag!.score).toBe(8);
  });

  it("flags exact $25,000", () => {
    const shipment = snap({ declaredValue: 25000 });
    const result = detectAnomalies(shipment, [shipment]);
    expect(result.flags.find((f) => f.pattern === "Round-Dollar Declaration")).toBeDefined();
  });

  it("does not flag $9,999", () => {
    const shipment = snap({ declaredValue: 9999 });
    const result = detectAnomalies(shipment, [shipment]);
    expect(result.flags.find((f) => f.pattern === "Round-Dollar Declaration")).toBeUndefined();
  });

  it("does not flag values under $5,000", () => {
    const shipment = snap({ declaredValue: 4000 }); // divisible by 1000 but too small
    const result = detectAnomalies(shipment, [shipment]);
    expect(result.flags.find((f) => f.pattern === "Round-Dollar Declaration")).toBeUndefined();
  });
});

// ── Frequency Burst ──────────────────────────────────────────────────────────

describe("Frequency Burst detection", () => {
  it("flags consignee with 3+ shipments", () => {
    const consignee = "Frequent Importer";
    const shipment = snap({ mawb: "FREQ-1", consignee });
    const all = [
      shipment,
      snap({ mawb: "FREQ-2", consignee }),
      snap({ mawb: "FREQ-3", consignee }),
    ];

    const result = detectAnomalies(shipment, all);
    const flag = result.flags.find((f) => f.pattern === "Frequency Burst");
    expect(flag).toBeDefined();
    expect(flag!.score).toBe(10);
  });

  it("does not flag consignee with 2 shipments", () => {
    const consignee = "Occasional Importer";
    const shipment = snap({ mawb: "OCC-1", consignee });
    const all = [
      shipment,
      snap({ mawb: "OCC-2", consignee }),
    ];

    const result = detectAnomalies(shipment, all);
    expect(result.flags.find((f) => f.pattern === "Frequency Burst")).toBeUndefined();
  });
});

// ── Commodity/Origin Mismatch ────────────────────────────────────────────────

describe("Commodity/Origin Mismatch detection", () => {
  it("flags luxury goods from Pakistan (atypical origin)", () => {
    const shipment = snap({
      commodity: "Designer Luxury Handbags",
      origin: "KHI",
      originCountry: "Pakistan",
    });
    const result = detectAnomalies(shipment, [shipment]);
    const flag = result.flags.find((f) => f.pattern === "Commodity/Origin Mismatch");
    expect(flag).toBeDefined();
    expect(flag!.score).toBe(8);
    expect(flag!.detail).toContain("atypical");
  });

  it("does not flag electronics from China (typical)", () => {
    const shipment = snap({ commodity: "Mobile Phones", originCountry: "China" });
    const result = detectAnomalies(shipment, [shipment]);
    expect(result.flags.find((f) => f.pattern === "Commodity/Origin Mismatch")).toBeUndefined();
  });

  it("does not flag medical supplies from Japan (typical)", () => {
    const shipment = snap({ commodity: "Surgical Instruments", originCountry: "Japan" });
    const result = detectAnomalies(shipment, [shipment]);
    expect(result.flags.find((f) => f.pattern === "Commodity/Origin Mismatch")).toBeUndefined();
  });

  it("skips countries with no commodity data", () => {
    const shipment = snap({ commodity: "Anything", originCountry: "UnknownLand" });
    const result = detectAnomalies(shipment, [shipment]);
    expect(result.flags.find((f) => f.pattern === "Commodity/Origin Mismatch")).toBeUndefined();
  });
});

// ─── Multiple Anomalies ──────────────────────────────────────────────────────

describe("Multiple anomaly detection", () => {
  it("can trigger multiple anomaly flags on one shipment", () => {
    const consignee = "Multi Flag Corp";
    const shipment = snap({
      mawb: "MULTI-1",
      consignee,
      declaredValue: 50000,
      weight: 10,                    // triggers value/weight mismatch
      origin: "KHI",
      originCountry: "Pakistan",
      commodity: "Luxury Watches",   // atypical for Pakistan
    });
    const all = [
      shipment,
      snap({ mawb: "HIST-1", consignee, declaredValue: 8000 }),  // triggers value spike
      snap({ mawb: "HIST-2", consignee, declaredValue: 9000 }),
      snap({ mawb: "HIST-3", consignee }),  // triggers frequency burst
    ];

    const result = detectAnomalies(shipment, all);
    expect(result.flags.length).toBeGreaterThanOrEqual(3);
    expect(result.totalScore).toBeGreaterThanOrEqual(30);
    expect(result.flags.map((f) => f.pattern)).toContain("Value Spike");
    expect(result.flags.map((f) => f.pattern)).toContain("Value/Weight Mismatch");
    expect(result.flags.map((f) => f.pattern)).toContain("Frequency Burst");
  });

  it("returns clean result for normal shipment", () => {
    const shipment = snap({
      declaredValue: 9876.54,   // not round, not suspicious
      originCountry: "Japan",   // low risk (2), won't trigger debut
      origin: "NRT",
      weight: 200,              // $49/kg — normal
      commodity: "Electronics", // typical for Japan
    });
    const all = [shipment];

    const result = detectAnomalies(shipment, all);
    expect(result.flags).toHaveLength(0);
    expect(result.totalScore).toBe(0);
  });
});

// ─── toSnapshot ──────────────────────────────────────────────────────────────

describe("toSnapshot", () => {
  it("converts a DB-style shipment to a snapshot", () => {
    const db = {
      mawb: "DB-001",
      consignee: "Test Corp",
      shipper: "Shipper Inc",
      commodity: "Widgets",
      origin: "PVG",
      originCountry: "China",
      declaredValue: "15000.00",
      weight: 350,
      flight: "CX729",
    };

    const snap = toSnapshot(db);
    expect(snap.mawb).toBe("DB-001");
    expect(snap.declaredValue).toBe(15000);
    expect(snap.weight).toBe(350);
  });

  it("handles missing fields gracefully", () => {
    const snap = toSnapshot({ mawb: "MIN-1" });
    expect(snap.consignee).toBe("");
    expect(snap.declaredValue).toBe(0);
    expect(snap.weight).toBeUndefined();
  });
});
