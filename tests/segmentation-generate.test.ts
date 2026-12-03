import { describe, expect, it } from "vitest";
import { INDUSTRIES } from "../src/data/segmentation/industries";
import { LATEST, PERIODS, fiveYearsAgo, priorYear } from "../src/lib/segmentation/generate";
import { leakHits, loadDenylist } from "../scripts/check-leak-denylist.mjs";

const hits: (text: string, terms: string[]) => string[] = leakHits;
const load: () => string[] | null = loadDenylist;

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
