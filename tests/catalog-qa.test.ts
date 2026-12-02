import { describe, expect, it } from "vitest";
import { FLOORS, QA_FAMILIES, type QaAttribute } from "../src/data/catalog/qaDataset";
import { familyRollup, isKept, summary } from "../src/lib/catalog/qaStats";

const attr = (role: QaAttribute["role"], confidence: number, runsAgreeing = 5): QaAttribute => ({
  name: "Test Attribute",
  role,
  confidence,
  runsAgreeing,
});

describe("FLOORS", () => {
  it("matches the standalone page's per-role floors", () => {
    expect(FLOORS).toEqual({ ORGANIZING: 0.5, COMPARING: 0.5, CONFIRMING: 0.65 });
  });
});

describe("isKept", () => {
  it("excludes a CONFIRMING attribute below its 0.65 floor", () => {
    expect(isKept(attr("CONFIRMING", 0.6))).toBe(false);
  });
  it("keeps a CONFIRMING attribute at exactly 0.65 (floor is inclusive)", () => {
    expect(isKept(attr("CONFIRMING", 0.65))).toBe(true);
  });
  it("keeps ORGANIZING and COMPARING at exactly 0.5 and excludes them just below", () => {
    expect(isKept(attr("ORGANIZING", 0.5))).toBe(true);
    expect(isKept(attr("COMPARING", 0.5))).toBe(true);
    expect(isKept(attr("ORGANIZING", 0.49))).toBe(false);
    expect(isKept(attr("COMPARING", 0.49))).toBe(false);
  });
  it("keeps a 0.6 COMPARING attribute that a CONFIRMING one would lose", () => {
    expect(isKept(attr("COMPARING", 0.6))).toBe(true);
  });
});

describe("summary", () => {
  it("reproduces the standalone page's headline counts for the synthetic data", () => {
    // Hand count: 9 presentations, 41 candidates, 34 kept, 7 excluded,
    // 24 of the kept agree in 4+ runs -> round(100 * 24 / 34) = round(70.59) = 71.
    expect(summary(QA_FAMILIES)).toEqual({
      presentations: 9,
      candidates: 41,
      kept: 34,
      excluded: 7,
      keptStablePct: 71,
    });
  });
  it("returns zeros, not NaN, for no families", () => {
    expect(summary([])).toEqual({ presentations: 0, candidates: 0, kept: 0, excluded: 0, keptStablePct: 0 });
  });
  it("returns 0% stable when nothing is kept", () => {
    const family = {
      name: "Empty",
      presentations: [
        { name: "P", nearestNeighbor: "N", neighborAttributeCount: 1, runCounts: [0], attributes: [attr("CONFIRMING", 0.1)] },
      ],
    };
    expect(summary([family])).toEqual({ presentations: 1, candidates: 1, kept: 0, excluded: 1, keptStablePct: 0 });
  });
});

describe("familyRollup", () => {
  const byName = (name: string) => {
    const family = QA_FAMILIES.find((f) => f.name === name);
    if (!family) throw new Error(`missing family ${name}`);
    return familyRollup(family);
  };

  it("rolls up Cordless Rotary Tools: 12 kept over 3, 9 of 12 stable, 3 excluded", () => {
    const r = byName("Cordless Rotary Tools");
    expect(r.presentations).toBe(3);
    expect(r.avgKept).toBeCloseTo(12 / 3, 1);
    expect(r.keptStablePct).toBe(75);
    expect(r.excluded).toBe(3);
  });
  it("rolls up Pneumatic Fastening: 11 kept over 3, 8 of 11 stable, 3 excluded", () => {
    const r = byName("Pneumatic Fastening");
    expect(r.presentations).toBe(3);
    expect(r.avgKept).toBeCloseTo(11 / 3, 1);
    expect(r.avgKept.toFixed(1)).toBe("3.7");
    expect(r.keptStablePct).toBe(73);
    expect(r.excluded).toBe(3);
  });
  it("rolls up Storage Cabinets: 11 kept over 3, 7 of 11 stable, 1 excluded", () => {
    const r = byName("Storage Cabinets");
    expect(r.presentations).toBe(3);
    expect(r.avgKept).toBeCloseTo(11 / 3, 1);
    expect(r.keptStablePct).toBe(64);
    expect(r.excluded).toBe(1);
  });
  it("returns zeros, not NaN, for a family with no presentations", () => {
    expect(familyRollup({ name: "Empty", presentations: [] })).toEqual({
      presentations: 0,
      avgKept: 0,
      keptStablePct: 0,
      excluded: 0,
    });
  });
});

describe("QA_FAMILIES", () => {
  it("has three families of three presentations, each with five run counts", () => {
    expect(QA_FAMILIES.map((f) => f.name)).toEqual(["Cordless Rotary Tools", "Pneumatic Fastening", "Storage Cabinets"]);
    for (const f of QA_FAMILIES) {
      expect(f.presentations).toHaveLength(3);
      for (const p of f.presentations) expect(p.runCounts).toHaveLength(5);
    }
  });
  it("keeps every confidence in [0, 1] and every runsAgreeing in 1..5", () => {
    for (const f of QA_FAMILIES)
      for (const p of f.presentations)
        for (const a of p.attributes) {
          expect(a.confidence).toBeGreaterThanOrEqual(0);
          expect(a.confidence).toBeLessThanOrEqual(1);
          expect(Number.isInteger(a.runsAgreeing)).toBe(true);
          expect(a.runsAgreeing).toBeGreaterThanOrEqual(1);
          expect(a.runsAgreeing).toBeLessThanOrEqual(5);
        }
  });
});
