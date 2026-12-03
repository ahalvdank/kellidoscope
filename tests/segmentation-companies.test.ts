import { describe, expect, it, vi } from "vitest";
import cells from "../src/data/segmentation/geo/cells.json";
import { INDUSTRIES } from "../src/data/segmentation/industries";
import { NAME_ENDS, NAME_KINDS, NAME_STARTS } from "../src/data/segmentation/nameParts";
import { CELLS, companiesIn, companyFacts, type Company } from "../src/lib/segmentation/companies";
import { LATEST, PERIODS, fiveYearsAgo, priorYear } from "../src/lib/segmentation/generate";
import { ZERO_FACTS } from "../src/lib/segmentation/metrics";
import { leakHits, loadDenylist } from "../scripts/check-leak-denylist.mjs";

const hits: (text: string, terms: string[]) => string[] = leakHits;
const load: () => string[] | null = loadDenylist;

const all = (): Company[] => CELLS.flatMap((c) => companiesIn(c));

describe("CELLS", () => {
  it("is every (county, ZIP3) pair of cells.json, in order", () => {
    expect(CELLS).toHaveLength(5360);
    expect(CELLS.map((c) => [c.county, c.zip3])).toEqual(cells.cells);
  });
});

describe("companiesIn", () => {
  it("makes between 25,000 and 40,000 companies nationally", () => {
    const n = all().length;
    expect(n).toBeGreaterThanOrEqual(25000);
    expect(n).toBeLessThanOrEqual(40000);
  });

  it("returns deep-equal companies for the same cell", async () => {
    const cell = CELLS.slice(1234).find((c) => companiesIn(c).length > 0) ?? CELLS[1234];
    const first = structuredClone(companiesIn(cell));
    expect(first.length).toBeGreaterThan(0);
    expect(companiesIn({ ...cell })).toEqual(first);
    // A fresh module instance, asked in a different order, generates the same companies and facts.
    vi.resetModules();
    const fresh = await import("../src/lib/segmentation/companies");
    fresh.companiesIn(CELLS[5000]);
    expect(fresh.companiesIn(cell)).toEqual(first);
    for (const c of first) expect(fresh.companyFacts(c, LATEST)).toEqual(companyFacts(c, LATEST));
  });

  it("returns every company with the cell asked for and a known industry", () => {
    const known = new Set(INDUSTRIES.map((i) => i.id));
    let wrongCell = 0;
    let unknownIndustry = 0;
    for (const cell of CELLS) {
      for (const c of companiesIn(cell)) {
        if (c.county !== cell.county || c.zip3 !== cell.zip3) wrongCell++;
        if (!known.has(c.industry)) unknownIndustry++;
      }
    }
    expect(all().length).toBeGreaterThan(0);
    expect(wrongCell).toBe(0);
    expect(unknownIndustry).toBe(0);
    expect(new Set(all().map((c) => c.industry)).size).toBe(INDUSTRIES.length);
  });

  it("returns frozen arrays and companies, so a caller cannot change the cache", () => {
    const cell = CELLS.find((c) => companiesIn(c).length > 0) as (typeof CELLS)[number];
    const companies = companiesIn(cell);
    expect(Object.isFrozen(companies)).toBe(true);
    expect(() => (companies as Company[]).push(companies[0])).toThrow(TypeError);
    expect(() => {
      (companies[0] as { name: string }).name = "Changed";
    }).toThrow(TypeError);
    expect(companiesIn(cell)[0].name).not.toBe("Changed");
  });

  it("freezes CELLS and each cell", () => {
    expect(Object.isFrozen(CELLS)).toBe(true);
    expect(() => {
      (CELLS[0] as { zip3: string }).zip3 = "000";
    }).toThrow(TypeError);
  });

  it("returns no companies for a pair that is not a cell", () => {
    expect(companiesIn({ county: "01001", zip3: "999" })).toEqual([]);
  });

  it("has nationally unique ids and names unique within a county", () => {
    const companies = all();
    expect(companies.length).toBeGreaterThan(0);
    expect(new Set(companies.map((c) => c.id)).size).toBe(companies.length);
    expect(new Set(companies.map((c) => `${c.county}|${c.name}`)).size).toBe(companies.length);
  });

  it("puts at least one company in every county and leaves some cells empty", () => {
    const counties = new Set(all().map((c) => c.county));
    expect(counties.size).toBe(cells.counties.length);
    const empty = CELLS.filter((c) => companiesIn(c).length === 0).length;
    expect(empty).toBeGreaterThanOrEqual(20);
    expect(empty / CELLS.length).toBeLessThan(0.15);
  });

  it("varies density between counties", () => {
    const perCell = new Map<string, { n: number; cells: number }>();
    for (const cell of CELLS) {
      const e = perCell.get(cell.county) ?? { n: 0, cells: 0 };
      e.n += companiesIn(cell).length;
      e.cells += 1;
      perCell.set(cell.county, e);
    }
    const means = [...perCell.values()].map((e) => e.n / e.cells).sort((a, b) => a - b);
    const q = (p: number) => means[Math.floor(p * (means.length - 1))];
    expect(q(0.9)).toBeGreaterThan(3 * q(0.1));
  });
});

describe("companyFacts", () => {
  it("is deterministic, and does not depend on object identity", () => {
    const c = companiesIn(CELLS[10])[0];
    expect(c).toBeDefined();
    for (const p of PERIODS) {
      expect(companyFacts(c, p)).toEqual(companyFacts(c, p));
      expect(companyFacts({ ...c }, p)).toEqual(companyFacts(c, p));
    }
    expect(new Set(PERIODS.map((p) => JSON.stringify(companyFacts(c, p)))).size).toBeGreaterThan(1);
  });

  it("throws on an unknown period", () => {
    const c = companiesIn(CELLS[10])[0];
    expect(() => companyFacts(c, "Q5 Y1")).toThrow(/period/i);
  });

  it("is finite, non-negative, whole, with lines >= orders and all zero without orders", { timeout: 120_000 }, () => {
    let checked = 0;
    let bad = 0;
    for (const c of all()) {
      for (const p of PERIODS) {
        const f = companyFacts(c, p);
        checked++;
        // Integers (money in whole dollars) keep every sum of companies exact in any order.
        const whole = [f.orders, f.lines, f.revenue, f.profit].every((v) => Number.isSafeInteger(v) && v >= 0);
        const shape =
          f.orders > 0 ? f.lines >= f.orders : f.lines === 0 && f.revenue === 0 && f.profit === 0;
        if (!whole || !shape) bad++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(25000 * PERIODS.length);
    expect(bad).toBe(0);
  });

  it("has new customers: at least 2% with zero facts five years before LATEST and orders in LATEST", () => {
    const base = fiveYearsAgo(LATEST) as string;
    const companies = all();
    const fresh = companies.filter(
      (c) => companyFacts(c, base).orders === 0 && companyFacts(c, LATEST).orders > 0,
    ).length;
    expect(companies.length).toBeGreaterThan(0);
    expect(fresh / companies.length).toBeGreaterThanOrEqual(0.02);
    const zeroThen = companies.find((c) => companyFacts(c, base).orders === 0) as Company;
    expect(companyFacts(zeroThen, base)).toEqual(ZERO_FACTS);
  });

  it("keeps most companies active in LATEST and its prior year", () => {
    const companies = all();
    expect(companies.length).toBeGreaterThan(0);
    for (const p of [LATEST, priorYear(LATEST) as string]) {
      expect(companies.filter((c) => companyFacts(c, p).orders > 0).length / companies.length).toBeGreaterThan(0.7);
    }
  });

  it("grows unevenly across industries so CAGR is not flat", () => {
    const base = fiveYearsAgo(LATEST) as string;
    const then = new Map<string, number>();
    const now = new Map<string, number>();
    for (const c of all()) {
      then.set(c.industry, (then.get(c.industry) ?? 0) + companyFacts(c, base).orders);
      now.set(c.industry, (now.get(c.industry) ?? 0) + companyFacts(c, LATEST).orders);
    }
    const growth = INDUSTRIES.map((i) => (now.get(i.id) ?? 0) / (then.get(i.id) ?? 1));
    expect(Math.max(...growth) - Math.min(...growth)).toBeGreaterThan(0.3);
  });
});

describe("company names", () => {
  it("are built from the invented parts with a number", () => {
    const names = all().map((c) => c.name);
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((n) => !/^[A-Z][a-z]+ [A-Z][a-z]+ [1-9]\d*$/.test(n)).length).toBe(0);
  });

  it("match no term in the local denylist (skipped when the file is absent)", () => {
    const terms = load();
    if (terms === null) {
      console.log("leak denylist absent: company-name check skipped");
      return;
    }
    const names = all().map((c) => c.name);
    expect(names.length).toBeGreaterThan(0);
    // One pass over all names and over each part on its own (the parts ship as standalone strings).
    // Assert on the count only, so a failure never prints a term.
    const text = [...names, ...NAME_STARTS, ...NAME_ENDS, ...NAME_KINDS].join("\n");
    const count = hits(text, terms).length;
    expect(count).toBe(0);
  });
});
