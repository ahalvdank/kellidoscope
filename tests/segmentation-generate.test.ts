import { describe, expect, it } from "vitest";
import { INDUSTRIES } from "../src/data/segmentation/industries";
import { getGeo } from "../src/data/segmentation/states";
import { LATEST, PERIODS, factsFor, fiveYearsAgo, priorYear } from "../src/lib/segmentation/generate";
import { ZERO_FACTS } from "../src/lib/segmentation/metrics";
import { leakHits, loadDenylist } from "../scripts/check-leak-denylist.mjs";

const hits: (text: string, terms: string[]) => string[] = leakHits;
const load: () => string[] | null = loadDenylist;

const STATE_IDS = ["oh", "ga", "pa"];

function latestCells(stateId: string) {
  const cells = [];
  for (const { zip3 } of getGeo(stateId).regions) {
    for (const ind of INDUSTRIES) cells.push(factsFor(stateId, zip3, ind.id, LATEST));
  }
  return cells;
}

describe("periods", () => {
  it("lists Q1-Q4 of Y1-Y6 in order", () => {
    expect(PERIODS).toHaveLength(24);
    expect(PERIODS[0]).toBe("Q1 Y1");
    expect(PERIODS[23]).toBe("Q4 Y6");
    expect(PERIODS).toContain(LATEST);
  });

  it("LATEST is the last period listed, Q4 Y6", () => {
    expect(LATEST).toBe(PERIODS[PERIODS.length - 1]);
    expect(LATEST).toBe("Q4 Y6");
  });

  it("priorYear steps back four quarters and is null in Y1", () => {
    expect(priorYear("Q1 Y1")).toBeNull();
    expect(priorYear("Q4 Y1")).toBeNull();
    expect(priorYear("Q3 Y4")).toBe("Q3 Y3");
  });

  it("fiveYearsAgo steps back five years and is null before Y6", () => {
    expect(fiveYearsAgo("Q2 Y6")).toBe("Q2 Y1");
    expect(fiveYearsAgo("Q2 Y5")).toBeNull();
  });

  it("LATEST has both a prior year and a five-years-ago period", () => {
    expect(priorYear(LATEST)).not.toBeNull();
    expect(fiveYearsAgo(LATEST)).not.toBeNull();
  });
});

describe("factsFor", () => {
  const zip = getGeo("oh").regions[3].zip3;

  it("is deterministic for the same arguments", () => {
    expect(factsFor("oh", zip, INDUSTRIES[4].id, "Q2 Y3")).toEqual(factsFor("oh", zip, INDUSTRIES[4].id, "Q2 Y3"));
  });

  it("differs across periods", () => {
    const seen = new Set(PERIODS.map((p) => JSON.stringify(factsFor("oh", zip, INDUSTRIES[4].id, p))));
    expect(seen.size).toBeGreaterThan(12);
  });

  it("has no negative or non-finite field and lines >= orders, in every cell of every state", () => {
    for (const stateId of STATE_IDS) {
      for (const { zip3 } of getGeo(stateId).regions) {
        for (const ind of INDUSTRIES) {
          for (const p of PERIODS) {
            const f = factsFor(stateId, zip3, ind.id, p);
            for (const v of Object.values(f)) {
              expect(Number.isFinite(v) && v >= 0).toBe(true);
            }
            if (f.orders > 0) expect(f.lines).toBeGreaterThanOrEqual(f.orders);
            if (f.orders === 0) expect(f).toEqual(ZERO_FACTS);
          }
        }
      }
    }
  });

  it("is sparse in LATEST: at least 5% zero-order cells and at least 50% with orders", () => {
    for (const stateId of STATE_IDS) {
      const cells = latestCells(stateId);
      const zero = cells.filter((c) => c.orders === 0).length / cells.length;
      expect(zero).toBeGreaterThanOrEqual(0.05);
      expect(1 - zero).toBeGreaterThanOrEqual(0.5);
    }
  });

  it("clusters spatially: neighbouring ZIP3 codes correlate more than distant ones", () => {
    const regions = getGeo("pa").regions;
    const total = (zip3: string) =>
      INDUSTRIES.reduce((s, i) => s + factsFor("pa", zip3, i.id, LATEST).orders, 0);
    const t = regions.map((r) => total(r.zip3));
    let near = 0;
    let far = 0;
    for (let i = 0; i + 1 < t.length; i++) near += Math.abs(t[i + 1] - t[i]);
    for (let i = 0; i + 15 < t.length; i++) far += Math.abs(t[i + 15] - t[i]);
    expect(near / (t.length - 1)).toBeLessThan(far / (t.length - 15));
  });

  it("has uneven industry growth so CAGR is not flat", () => {
    const growth = INDUSTRIES.map((ind) => {
      let a = 0;
      let b = 0;
      for (const { zip3 } of getGeo("oh").regions) {
        a += factsFor("oh", zip3, ind.id, "Q1 Y1").orders;
        b += factsFor("oh", zip3, ind.id, LATEST).orders;
      }
      return b / a;
    });
    expect(Math.max(...growth) - Math.min(...growth)).toBeGreaterThan(0.3);
  });
});

describe("INDUSTRIES", () => {
  it("has about 20 unique kebab-case ids", () => {
    expect(INDUSTRIES.length).toBeGreaterThanOrEqual(18);
    expect(INDUSTRIES.length).toBeLessThanOrEqual(22);
    const ids = INDUSTRIES.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("matches no term in the local denylist (skipped when the file is absent)", () => {
    const terms = load();
    if (terms === null) {
      console.log("leak denylist absent: industry-name check skipped");
      return;
    }
    // Assert on the count only: a failure must never print a denylist term.
    const count = INDUSTRIES.filter((i) => hits(i.name, terms).length > 0).length;
    expect(count).toBe(0);
  });
});
