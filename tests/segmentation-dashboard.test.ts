import { describe, expect, it } from "vitest";
import {
  COLUMN_LABELS,
  MEASURE_LABELS,
  caption,
  compareNullsLast,
  industryRows,
  initialState,
  reduce,
  series,
  zipValues,
  type ColumnId,
  type DashboardState,
} from "../src/lib/segmentation/dashboard";
import { LATEST, PERIODS } from "../src/lib/segmentation/generate";
import { INDUSTRIES } from "../src/data/segmentation/industries";
import { getGeo } from "../src/data/segmentation/states";

const base = (over: Partial<DashboardState> = {}): DashboardState => ({ ...initialState(), ...over });

describe("reduce", () => {
  it("choosing a new column sets column and sortKey", () => {
    const s = reduce(base({ column: "value", sortKey: "value" }), { type: "column", value: "pctPrior" });
    expect(s.column).toBe("pctPrior");
    expect(s.sortKey).toBe("pctPrior");
  });
  it("clicking the selected column twice flips sortDir each time", () => {
    const s0 = base({ column: "value", sortKey: "value", sortDir: "desc" });
    const s1 = reduce(s0, { type: "column", value: "value" });
    expect(s1.sortDir).toBe("asc");
    expect(reduce(s1, { type: "column", value: "value" }).sortDir).toBe("desc");
  });
  it("changing state clears industry; other changes keep it", () => {
    const s = base({ industry: "mining" });
    expect(reduce(s, { type: "state", value: "ga" })).toMatchObject({ stateId: "ga", industry: null });
    expect(reduce(s, { type: "measure", value: "orders" }).industry).toBe("mining");
    expect(reduce(s, { type: "period", value: "Q2 Y3" }).period).toBe("Q2 Y3");
  });
  it("sets sortDir and industry directly and never mutates its input", () => {
    const s = base();
    const frozen = JSON.stringify(s);
    expect(reduce(s, { type: "sortDir", value: "asc" }).sortDir).toBe("asc");
    expect(reduce(s, { type: "industry", value: "mining" }).industry).toBe("mining");
    expect(JSON.stringify(s)).toBe(frozen);
  });
});

describe("initialState", () => {
  it("starts on the latest period, all industries, sorted by the value column", () => {
    const s = initialState();
    expect(s.period).toBe(LATEST);
    expect(s.industry).toBeNull();
    expect(s.sortKey).toBe(s.column);
  });
});

describe("industryRows", () => {
  const cols: ColumnId[] = ["value", "changePrior", "pctPrior", "changeFive", "cagr"];
  it("returns one row per industry with all five cells", () => {
    const rows = industryRows(base({ measure: "revenue" }));
    expect(rows).toHaveLength(INDUSTRIES.length);
    for (const c of cols) expect(rows[0].cells).toHaveProperty(c);
  });
  it("desc is non-increasing on a non-null column", () => {
    for (const measure of ["revenue", "linesPerOrder"] as const) {
      const rows = industryRows(base({ measure, column: "pctPrior", sortKey: "pctPrior", sortDir: "desc" }));
      const vals = rows.map((r) => r.cells.pctPrior);
      expect(vals.every((v) => v !== null)).toBe(true);
      for (let i = 1; i < vals.length; i++) expect(vals[i]!).toBeLessThanOrEqual(vals[i - 1]!);
    }
  });
  it("asc is non-decreasing", () => {
    const rows = industryRows(base({ measure: "orders", sortKey: "value", sortDir: "asc" }));
    const vals = rows.map((r) => r.cells.value as number);
    for (let i = 1; i < vals.length; i++) expect(vals[i]).toBeGreaterThanOrEqual(vals[i - 1]);
  });
  it("keeps every row when the sort column is entirely null (nulls-last is pinned by compareNullsLast)", () => {
    const rows = industryRows(base({ period: "Q1 Y1", sortKey: "changePrior", sortDir: "asc" }));
    expect(rows).toHaveLength(INDUSTRIES.length);
    expect(rows.every((r) => r.cells.changePrior === null && r.cells.value !== null)).toBe(true);
  });
  it("has null five-year cells before Y6 and non-null at the latest period (Q4 Y6)", () => {
    const early = industryRows(base({ period: "Q1 Y5", measure: "revenue" }));
    expect(early.every((r) => r.cells.changeFive === null && r.cells.cagr === null)).toBe(true);
    const latest = industryRows(base({ period: LATEST, measure: "revenue" }));
    expect(latest.some((r) => r.cells.changeFive !== null)).toBe(true);
  });
  it("value for orders equals the sum of zip orders for the state (table matches map)", () => {
    const s = base({ stateId: "oh", measure: "orders", column: "value" });
    const tableTotal = industryRows(s).reduce((t, r) => t + (r.cells.value as number), 0);
    const mapTotal = zipValues(s).reduce((t, z) => t + (z.value as number), 0);
    expect(mapTotal).toBe(tableTotal);
    expect(mapTotal).toBeGreaterThan(0);
  });
  it("one industry's orders equal the map total when that industry is selected", () => {
    const s = base({ stateId: "ga", measure: "orders", industry: "mining" });
    const row = industryRows(s).find((r) => r.id === "mining")!;
    expect(zipValues(s).reduce((t, z) => t + (z.value as number), 0)).toBe(row.cells.value);
  });
});

describe("zipValues", () => {
  it("lists every ZIP3 of the state", () => {
    const s = base({ stateId: "pa" });
    expect(zipValues(s).map((z) => z.zip3)).toEqual(getGeo("pa").regions.map((r) => r.zip3));
  });
  it("gives null, never NaN, for ZIP3s with zero orders on lines per order", () => {
    const s = base({ measure: "linesPerOrder", column: "value", industry: "mining" });
    const vals = zipValues(s);
    expect(vals.some((z) => z.value === null)).toBe(true);
    expect(vals.every((z) => z.value === null || Number.isFinite(z.value))).toBe(true);
  });
  it("uses s.column: change columns differ from the value column", () => {
    const v = zipValues(base({ measure: "revenue", column: "value" }));
    const p = zipValues(base({ measure: "revenue", column: "changePrior" }));
    expect(p).not.toEqual(v);
  });
});

describe("series", () => {
  it("has one point per period, in order", () => {
    const pts = series(base({ measure: "revenue" }), "mining");
    expect(pts).toHaveLength(PERIODS.length);
    expect(pts.map((p) => p.period)).toEqual(PERIODS);
  });
  it("matches the table's value cell at the selected period", () => {
    const s = base({ measure: "orders" });
    const pt = series(s, "mining").find((p) => p.period === s.period)!;
    expect(pt.value).toBe(industryRows(s).find((r) => r.id === "mining")!.cells.value);
  });
});

describe("labels", () => {
  it("exposes the agreed column and measure labels", () => {
    expect(COLUMN_LABELS.changeFive).toBe("Change from five years ago");
    expect(COLUMN_LABELS.value).toBe("Value");
    expect(MEASURE_LABELS.linesPerOrder).toBe("Lines per order");
  });
});

describe("compareNullsLast", () => {
  const sorted = (dir: "asc" | "desc") => [3, null, 1, null, 2].sort((a, b) => compareNullsLast(a, b, dir));
  it("puts nulls last when ascending", () => {
    expect(sorted("asc")).toEqual([1, 2, 3, null, null]);
  });
  it("puts nulls last when descending", () => {
    expect(sorted("desc")).toEqual([3, 2, 1, null, null]);
  });
});

describe("caption", () => {
  it("names state, measure, period and all industries when none is selected", () => {
    const c = caption(base({ stateId: "oh", measure: "revenue", period: "Q2 Y3" }));
    expect(c).toContain("Ohio");
    expect(c).toContain("revenue");
    expect(c).toContain("Q2 Y3");
    expect(c).toContain("all industries");
    expect(c).toContain("Darker greens correspond with greater revenue.");
  });
  it("value column does not repeat the measure", () => {
    const c = caption(base({ measure: "linesPerOrder", column: "value", stateId: "oh" }));
    expect(c).toContain("This is the distribution of the lines per order in Ohio in Q4 Y6");
    expect(c).toContain("greater lines per order.");
  });
  it("other columns use their phrase before the measure", () => {
    expect(caption(base({ measure: "orders", column: "changeFive" }))).toContain(
      "distribution of the change from five years ago in orders in",
    );
  });
  it("keeps CAGR capitalised", () => {
    const c = caption(base({ measure: "revenue", column: "cagr" }));
    expect(c).toContain("distribution of the 5-year CAGR in revenue in");
    expect(c).toContain("greater 5-year CAGR.");
  });
  it("names the selected industry", () => {
    expect(caption(base({ industry: "health-care" }))).toContain("across Health Care.");
  });
});
