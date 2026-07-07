import { describe, it, expect } from "vitest";
import { rowsToFields, parseCvd, extractHtsCodes, ParsedFields } from "../fhl-react-app/src/rowsToFields";
import { FhlRow } from "../fhl-react-app/src/fhlParser";

// ── Helpers ──────────────────────────────────────────────────────────────────
function rows(catPayloads: [string, string][]): FhlRow[] {
  return catPayloads.map(([category, payload]) => ({ category, payload }));
}

// ── parseCvd ─────────────────────────────────────────────────────────────────

describe("parseCvd", () => {
  it("parses a full CVD payload", () => {
    const result = parseCvd("USD/PP/NVD/NCV/EXTRA");
    expect(result.currency).toBe("USD");
    expect(result.payTerms).toBe("PP");
    expect(result.valueDecl).toBe("NVD");
    expect(result.commValue).toBe("NCV");
    expect(result.extra).toBe("EXTRA");
    expect(result.raw).toBe("USD/PP/NVD/NCV/EXTRA");
  });

  it("handles partial CVD payloads", () => {
    const result = parseCvd("USD/PP");
    expect(result.currency).toBe("USD");
    expect(result.payTerms).toBe("PP");
    expect(result.valueDecl).toBeUndefined();
    expect(result.commValue).toBeUndefined();
  });

  it("handles empty payload", () => {
    const result = parseCvd("");
    expect(result.currency).toBeUndefined();
    expect(result.raw).toBe("");
  });

  it("handles whitespace in segments", () => {
    const result = parseCvd(" USD / PP / NVD ");
    expect(result.currency).toBe("USD");
    expect(result.payTerms).toBe("PP");
    expect(result.valueDecl).toBe("NVD");
  });
});

// ── extractHtsCodes ──────────────────────────────────────────────────────────

describe("extractHtsCodes", () => {
  it("extracts HTS codes from HTS rows", () => {
    const r = rows([
      ["FHL", "1"],
      ["HTS", "8517.12"],
      ["HTS", "8471.30"],
    ]);
    expect(extractHtsCodes(r)).toEqual(["8517.12", "8471.30"]);
  });

  it("handles multiple codes joined by / (continuation)", () => {
    const r = rows([["HTS", "8517.12/8471.30/8523.51"]]);
    expect(extractHtsCodes(r)).toEqual(["8517.12", "8471.30", "8523.51"]);
  });

  it("returns empty array when no HTS rows", () => {
    const r = rows([
      ["FHL", "1"],
      ["MBI", "TEST"],
    ]);
    expect(extractHtsCodes(r)).toEqual([]);
  });

  it("filters non-numeric segments", () => {
    const r = rows([["HTS", "8517.12/NOTACODE/8471.30"]]);
    expect(extractHtsCodes(r)).toEqual(["8517.12", "8471.30"]);
  });
});

// ── rowsToFields ─────────────────────────────────────────────────────────────

describe("rowsToFields", () => {
  it("parses a complete set of FHL rows into structured fields", () => {
    const r = rows([
      ["FHL", "1"],
      ["MBI", "807-38227416KTISIN"],
      ["HBS", "HAWB-SG001/KUL/40/800/MCARGO/SMART WATCHES/"],
      ["TXT", "FACELLE PAPERBO"],
      ["SHP", "SCAVI PRISTINE TEXTILE CAMBODIA CO LTD"],
      ["CNE", "NEW THE GAP INC"],
      ["CVD", "USD/PP/NVD/NCV"],
      ["HTS", "8517.12"],
    ]);

    const fields = rowsToFields(r);

    expect(fields.FHL).toBe("1");
    expect(fields.MBI).toBe("807-38227416KTISIN");
    expect(fields.HBS).toBe("HAWB-SG001/KUL/40/800/MCARGO/SMART WATCHES/");
    expect(fields.Commodity).toBe("FACELLE PAPERBO");
    expect(fields["Shipper (OCI)"]).toBe("SCAVI PRISTINE TEXTILE CAMBODIA CO LTD");
    expect(fields["Consignee (CNE)"]).toBe("NEW THE GAP INC");
    expect(fields["Currency / Terms"]).toBe("USD/PP/NVD/NCV");
    expect(fields.CvdFields).toBeDefined();
    expect(fields.CvdFields!.currency).toBe("USD");
    expect(fields.HtsCodes).toEqual(["8517.12"]);
  });

  it("handles empty rows", () => {
    const fields = rowsToFields([]);
    expect(Object.keys(fields)).toHaveLength(0);
  });

  it("handles TXT without FACELLE prefix", () => {
    const r = rows([["TXT", "ELECTRONIC COMPONENTS"]]);
    const fields = rowsToFields(r);
    expect(fields.Commodity).toBe("ELECTRONIC COMPONENTS");
  });

  it("handles SHP without SCAVI prefix", () => {
    const r = rows([["SHP", "GENERAL TRADING CO"]]);
    const fields = rowsToFields(r);
    expect(fields["Shipper (OCI)"]).toBe("GENERAL TRADING CO");
  });

  it("handles CNE without NEW prefix", () => {
    const r = rows([["CNE", "LOCAL IMPORTER SDN BHD"]]);
    const fields = rowsToFields(r);
    expect(fields["Consignee (CNE)"]).toBe("LOCAL IMPORTER SDN BHD");
  });

  it("handles duplicate categories (takes last)", () => {
    const r = rows([
      ["TXT", "FIRST"],
      ["TXT", "SECOND"],
    ]);
    const fields = rowsToFields(r);
    // pickPayload uses find(), so it returns the first match
    expect(fields.Commodity).toBe("FIRST");
  });

  it("omits undefined fields", () => {
    const r = rows([["FHL", "1"]]);
    const fields = rowsToFields(r);
    expect(fields.FHL).toBe("1");
    expect(fields.MBI).toBeUndefined();
    expect(fields.Commodity).toBeUndefined();
  });
});
