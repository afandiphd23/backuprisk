import { describe, it, expect } from "vitest";
import { parseFhlEml, FhlRow } from "../fhl-react-app/src/fhlParser";

// ── Helpers ──────────────────────────────────────────────────────────────────
function buildEml(body: string): string {
  return `From: cargo@example.com
To: customs@example.com
Subject: FHL Manifest
Date: Sat, 20 Jun 2026 10:00:00 +0800
Content-Type: text/plain; charset="utf-8"

${body}`;
}

function categories(rows: FhlRow[]): string[] {
  return rows.map((r) => r.category);
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe("parseFhlEml", () => {
  it("parses a basic FHL eml with headers", () => {
    const eml = buildEml(`FHL/1
MBI/23212345678/SINKUL/T120K2400/MCARGO/SMART WATCHES/
HBS/HAWB-SG001/KUL/40/800/MCARGO/SMART WATCH SERIES X/
SHP/SGP WEARABLES SUPPLIERS/SIN
CNE/XYZ SDN BHD/KUL`);

    const rows = parseFhlEml(eml);

    expect(rows).toHaveLength(5);
    expect(categories(rows)).toEqual(["FHL", "MBI", "HBS", "SHP", "CNE"]);
    expect(rows[0]).toEqual({ category: "FHL", payload: "1" });
    expect(rows[1].category).toBe("MBI");
    expect(rows[1].payload).toContain("23212345678");
    expect(rows[4]).toEqual({ category: "CNE", payload: "XYZ SDN BHD/KUL" });
  });

  it("parses FFM format", () => {
    const eml = buildEml(`FFM/1
1/MH389/22Jun26/PVG/KUL
MAW/23212345680/PVGKUL/T180K3400/MCARGO/LITHIUM CELL BATTERIES/
SHP/ANHUI ENERGY CO/PVG
CNE/XYZ SDN BHD/KUL`);

    const rows = parseFhlEml(eml);

    // "1/" is only 1 char before slash — parser requires ≥2 char categories
    // so the flight header line is skipped, yielding 4 rows
    expect(rows).toHaveLength(4);
    expect(rows[0]).toEqual({ category: "FFM", payload: "1" });
    expect(rows[1].category).toBe("MAW");
  });

  it("handles empty input", () => {
    const rows = parseFhlEml("");
    expect(rows).toHaveLength(0);
  });

  it("handles whitespace-only input", () => {
    const rows = parseFhlEml("   \n  \n  ");
    expect(rows).toHaveLength(0);
  });

  it("parses text without email headers (raw payload)", () => {
    const text = `FHL/4
MBI/807-38227416KTISIN
TXT/FACELLE PAPERBO
SHP/PRISTINE TEXTILE CAMBODIA CO LTD
CNE/THE GAP INC`;

    const rows = parseFhlEml(text);

    expect(rows).toHaveLength(5);
    expect(rows[0].category).toBe("FHL");
    expect(rows[2].category).toBe("TXT");
  });

  it("handles continuation lines starting with /", () => {
    const eml = buildEml(`FHL/1
MBI/807-38227416KTISIN/T100K500/MCARGO/TEXTILES/
/EXTRA-DATA
SHP/SHIPPER NAME`);

    const rows = parseFhlEml(eml);

    // The continuation should be appended to the MBI payload
    const mbi = rows.find((r) => r.category === "MBI");
    expect(mbi).toBeDefined();
    expect(mbi!.payload).toContain("/EXTRA-DATA");
  });

  it("skips residual email header lines in body", () => {
    const eml = buildEml(`Precedence: bulk
Mailing-list: cargo-list
List-Unsubscribe: <mailto:unsub@example.com>
FHL/1
MBI/ABC123`);

    const rows = parseFhlEml(eml);

    // Header noise should be filtered out
    expect(rows.some((r) => r.category === "Precedence")).toBe(false);
    expect(rows.some((r) => r.category === "Mailing-list")).toBe(false);
    expect(rows.some((r) => r.category === "List-Unsubscribe")).toBe(false);
    expect(rows.some((r) => r.category === "FHL")).toBe(true);
  });

  it("handles CRLF line endings", () => {
    const eml = "From: test@test.com\r\nTo: test@test.com\r\nSubject: Test\r\n\r\nFHL/1\r\nMBI/TEST\r\n";

    const rows = parseFhlEml(eml);

    expect(rows).toHaveLength(2);
    expect(rows[0].category).toBe("FHL");
  });

  it("returns empty array for email with no FHL content", () => {
    const eml = `From: test@test.com
To: test@test.com
Subject: No cargo data here
Date: Sat, 20 Jun 2026

Hello world
This is just a regular email.`;

    const rows = parseFhlEml(eml);

    expect(rows).toHaveLength(0);
  });

  it("parses category with numeric characters (e.g. 1/)", () => {
    // The regex requires ≥2 alphanumeric chars before "/", so "1/" is skipped.
    // But "12/MH389/..." would be parsed as category "12".
    const text = `FHL/4
12/MH389/SOME DATA`;

    const rows = parseFhlEml(text);

    expect(rows).toHaveLength(2);
    expect(rows[0].category).toBe("FHL");
    expect(rows[1].category).toBe("12");
    expect(rows[1].payload).toBe("MH389/SOME DATA");
  });

  it("handles multiple blank lines before body", () => {
    const eml = `From: test@test.com
Subject: Test


FHL/1
MBI/ABC`;

    const rows = parseFhlEml(eml);

    expect(rows).toHaveLength(2);
    expect(rows[0].category).toBe("FHL");
  });
});
