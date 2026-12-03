import { describe, expect, it, vi } from "vitest";
import { INDUSTRIES } from "../src/data/segmentation/industries";
import { CELLS, companiesIn, companyFacts, type Cell } from "../src/lib/segmentation/companies";
import { LATEST, PERIODS, fiveYearsAgo, priorYear, type PeriodId } from "../src/lib/segmentation/generate";
import { ZERO_FACTS, addFacts, type BaseFacts, type MeasureId } from "../src/lib/segmentation/metrics";
import { cellsIn, children, parent, placeName, type Place } from "../src/lib/segmentation/places";
import {
  COLUMN_LABELS,
  MEASURE_LABELS,
  caption,
  cellsFrom,
  compareNullsLast,
  companyRows,
  industryRows,
  placeRows,
  pickRanked,
  placeTotal,
  rankedRows,
  series,
  sortRows,
  topN,
  type ColumnId,
  type Query,
  type Row,
} from "../src/lib/segmentation/queries";

// ---- Brute-force references, computed from companies directly (never through the query module) ----

function brute(cells: readonly Cell[], period: PeriodId, industry: string | null = null): BaseFacts {
  let total = ZERO_FACTS;
  for (const cell of cells) {
    for (const c of companiesIn(cell)) {
      if (industry === null || c.industry === industry) total = addFacts(total, companyFacts(c, period));
    }
  }
  return total;
}

const companyCount = (cells: readonly Cell[]): number => cells.reduce((n, c) => n + companiesIn(c).length, 0);

const US: Place = { level: "us" };
const OHIO: Place = { level: "state", st: "oh" };
const ZIP_432: Place = { level: "zip3", st: "oh", zip3: "432" };
const FRANKLIN: Place = { level: "county", st: "oh", county: "39049" };

const query = (place: Place, measure: MeasureId = "orders", industry: string | null = null): Query => ({
  place,
  measure,
  period: LATEST,
  industry,
});

const sumValues = (rows: Row[]): number => rows.reduce((t, r) => t + (r.cells.value ?? 0), 0);

const COLUMNS: ColumnId[] = ["value", "changePrior", "pctPrior", "changeFive", "cagr"];
const allNull = (row: Row): boolean => COLUMNS.every((c) => row.cells[c] === null);

/** A cell with no companies whose ZIP3 (within the cell's state) has other, non-empty cells. */
function emptyPart(): { cell: Cell; zip3: Place } {
  for (const cell of CELLS) {
    if (companiesIn(cell).length > 0) continue;
    const st = children(US).find((s) => s.level === "state" && cellsIn(s).includes(cell));
    if (!st || st.level !== "state") continue;
    const zip3: Place = { level: "zip3", st: st.st, zip3: cell.zip3 };
    if (companyCount(cellsIn(zip3)) > 0) return { cell, zip3 };
  }
  throw new Error("no empty county part found");
}

/** A ZIP3 holding companies of some industry, none of which has orders in LATEST. */
function inactiveIndustry(): { place: Place; industry: string } {
  for (const state of children(US)) {
    for (const place of children(state)) {
      const cells = cellsIn(place);
      for (const ind of INDUSTRIES) {
        const has = cells.some((c) => companiesIn(c).some((x) => x.industry === ind.id));
        if (has && brute(cells, LATEST, ind.id).orders === 0) return { place, industry: ind.id };
      }
    }
  }
  throw new Error("no inactive industry found");
}

/** A ZIP3 with at most 20 companies, one of which has no orders in LATEST but had some a year before. */
function inactiveCustomer(): { place: Place; company: string } {
  const prior = priorYear(LATEST) as string;
  for (const state of children(US)) {
    for (const place of children(state)) {
      const companies = cellsIn(place).flatMap((c) => companiesIn(c));
      if (companies.length > 20) continue;
      const idle = companies.find((c) => companyFacts(c, LATEST).orders === 0 && companyFacts(c, prior).orders > 0);
      if (idle) return { place, company: idle.id };
    }
  }
  throw new Error("no inactive customer found");
}

// ---- places.ts ----

describe("cellsIn", () => {
  it("gives the US every cell, and the states partition them", () => {
    expect(cellsIn(US)).toHaveLength(CELLS.length);
    const states = children(US);
    const all = states.flatMap((s) => cellsIn(s));
    expect(all).toHaveLength(CELLS.length);
    expect(new Set(all.map((c) => `${c.county}-${c.zip3}`)).size).toBe(CELLS.length);
  });

  it("splits a ZIP3 that crosses state lines into one part per state", () => {
    const all820 = CELLS.filter((c) => c.zip3 === "820");
    const parts = ["co", "ne", "wy"].map((st) => cellsIn({ level: "zip3", st, zip3: "820" }));
    for (const part of parts) expect(part.length).toBeGreaterThan(0);
    expect(parts.flat().length).toBe(all820.length);
    expect(cellsIn({ level: "zip3", st: "wy", zip3: "820" }).every((c) => c.county.startsWith("56"))).toBe(true);
  });

  it("gives a county all its cells, whatever ZIP3 it was reached from", () => {
    const whole = cellsIn(FRANKLIN);
    expect(whole.map((c) => c.zip3)).toEqual(["430", "431", "432"]);
    expect(cellsIn({ ...FRANKLIN, zip3: "432" })).toEqual(whole);
  });

  it("gives no cells for a place that does not exist", () => {
    expect(cellsIn({ level: "zip3", st: "oh", zip3: "999" })).toEqual([]);
    expect(cellsIn({ level: "county", st: "ga", county: "39049" })).toEqual([]);
    expect(cellsIn({ level: "state", st: "zz" })).toEqual([]);
  });
});

describe("children and parent", () => {
  it("lists 51 states, a state's ZIP3s in order, and a ZIP3's county parts", () => {
    expect(children(US)).toHaveLength(51);
    const zips = children(OHIO).map((p) => (p.level === "zip3" ? p.zip3 : ""));
    expect(zips).toEqual([...new Set(cellsIn(OHIO).map((c) => c.zip3))].sort());
    expect(children({ level: "zip3", st: "oh", zip3: "430" })).toContainEqual({ ...FRANKLIN, zip3: "430" });
    expect(children(FRANKLIN)).toEqual([]);
  });

  it("walks back up: county part to ZIP3, whole county to state, then the US", () => {
    expect(parent({ ...FRANKLIN, zip3: "432" })).toEqual(ZIP_432);
    expect(parent(FRANKLIN)).toEqual(OHIO);
    expect(parent(ZIP_432)).toEqual(OHIO);
    expect(parent(OHIO)).toEqual(US);
    expect(parent(US)).toBeNull();
  });
});

describe("placeName", () => {
  it("names each level in plain words, using the county names as published", () => {
    expect(placeName(US)).toBe("the United States");
    expect(placeName(OHIO)).toBe("Ohio");
    expect(placeName(ZIP_432)).toBe("ZIP3 432 in Ohio");
    expect(placeName(FRANKLIN)).toBe("Franklin County, Ohio");
    expect(placeName({ level: "county", st: "la", county: "22071" })).toBe("Orleans Parish, Louisiana");
    expect(placeName({ level: "county", st: "md", county: "24510" })).toBe("Baltimore city, Maryland");
    expect(placeName({ level: "county", st: "dc", county: "11001" })).toBe("District of Columbia");
  });
});

// ---- queries.ts ----

describe("placeRows", () => {
  it("sums to the parent's total at the US, state and ZIP3 levels", () => {
    for (const place of [US, OHIO, { level: "zip3", st: "oh", zip3: "430" } as Place]) {
      const expected = brute(cellsIn(place), LATEST).orders;
      expect(expected).toBeGreaterThan(0);
      expect(sumValues(placeRows(query(place)))).toBe(expected);
      expect(placeTotal(query(place)).cells.value).toBe(expected);
    }
  });

  it("gives a ZIP3's counties only their part inside it, while the county itself is whole", () => {
    const part = placeRows(query(ZIP_432)).find((r) => r.id === "39049") as Row;
    const partCells = cellsIn(FRANKLIN).filter((c) => c.zip3 === "432");
    expect(partCells).toHaveLength(1);
    expect(part.cells.value).toBe(brute(partCells, LATEST).orders);
    const whole = placeTotal(query(FRANKLIN)).cells.value as number;
    expect(whole).toBe(brute(cellsIn(FRANKLIN), LATEST).orders);
    expect(whole).toBeGreaterThan(part.cells.value as number);
  });

  it("counts a cross-state ZIP3 only for its part in the state", () => {
    const row = placeRows(query({ level: "state", st: "wy" })).find((r) => r.id === "820") as Row;
    expect(row.cells.value).toBe(brute(cellsIn({ level: "zip3", st: "wy", zip3: "820" }), LATEST).orders);
    expect(row.cells.value).toBeLessThan(brute(CELLS.filter((c) => c.zip3 === "820"), LATEST).orders);
  });

  it("derives the prior-year and five-year columns from summed facts", () => {
    const cells = cellsIn(OHIO);
    const now = brute(cells, LATEST).revenue;
    const prior = brute(cells, priorYear(LATEST) as string).revenue;
    const five = brute(cells, fiveYearsAgo(LATEST) as string).revenue;
    const total = placeTotal(query(OHIO, "revenue")).cells;
    expect(total.changePrior).toBe(now - prior);
    expect(total.pctPrior).toBeCloseTo((now - prior) / prior, 12);
    expect(total.changeFive).toBe(now - five);
    expect(total.cagr).toBeCloseTo((now / five) ** (1 / 5) - 1, 12);
  });

  it("derives lines per order after summing, never by averaging the children", () => {
    const f = brute(cellsIn(OHIO), LATEST);
    expect(placeTotal(query(OHIO, "linesPerOrder")).cells.value).toBe(f.lines / f.orders);
    const rows = placeRows(query(OHIO, "linesPerOrder"));
    const mean = rows.reduce((t, r) => t + (r.cells.value ?? 0), 0) / rows.length;
    expect(mean).not.toBe(f.lines / f.orders);
  });

  it("applies the industry filter", () => {
    const industry = INDUSTRIES[4].id;
    const rows = placeRows(query(OHIO, "orders", industry));
    expect(sumValues(rows)).toBe(brute(cellsIn(OHIO), LATEST, industry).orders);
    expect(placeTotal(query(OHIO, "orders", industry)).cells.value).toBe(sumValues(rows));
  });

  it("gives null cells, never 0 or NaN, for a place or part without companies", () => {
    const { cell, zip3 } = emptyPart();
    const row = placeRows(query(zip3)).find((r) => r.id === cell.county) as Row;
    expect(row).toBeDefined();
    expect(allNull(row)).toBe(true);
    const nowhere: Place = { level: "zip3", st: "oh", zip3: "999" };
    expect(allNull(placeTotal(query(nowhere)))).toBe(true);
    expect(placeRows(query(nowhere))).toEqual([]);
    expect(industryRows(query(nowhere)).every(allNull)).toBe(true);
    expect(placeRows(query(FRANKLIN))).toEqual([]);
  });

  it("stays exact after switching quarter and industry once the memo is warm", () => {
    placeRows(query(US, "profit"));
    placeRows(query(OHIO, "profit"));
    const period = "Q2 Y4";
    const industry = INDUSTRIES[3].id;
    for (const place of [US, OHIO]) {
      const q: Query = { place, measure: "revenue", period, industry };
      const rows = placeRows(q);
      const now = brute(cellsIn(place), period, industry).revenue;
      const prior = brute(cellsIn(place), priorYear(period) as string, industry).revenue;
      expect(now).toBeGreaterThan(0);
      expect(sumValues(rows)).toBe(now);
      expect(placeTotal(q).cells.changePrior).toBe(now - prior);
      for (const child of children(place).slice(0, 5)) {
        const id = child.level === "state" ? child.st : child.level === "zip3" ? child.zip3 : "";
        const row = rows.find((r) => r.id === id) as Row;
        const present = cellsIn(child).some((c) => companiesIn(c).some((x) => x.industry === industry));
        expect(row.cells.value).toBe(present ? brute(cellsIn(child), period, industry).revenue : null);
      }
    }
  });

  it("throws on an unknown industry", () => {
    expect(() => placeRows(query(OHIO, "orders", "not-an-industry"))).toThrow(/industry/i);
  });
});

describe("industryRows", () => {
  it("has one row per industry, summing to the place total", () => {
    for (const place of [US, OHIO, ZIP_432, FRANKLIN]) {
      const rows = industryRows(query(place));
      expect(rows.map((r) => r.id)).toEqual(INDUSTRIES.map((i) => i.id));
      expect(sumValues(rows)).toBe(brute(cellsIn(place), LATEST).orders);
    }
  });

  it("gives null cells for an industry with no companies in the place", () => {
    const rows = industryRows(query(ZIP_432));
    const present = new Set(cellsIn(ZIP_432).flatMap((c) => companiesIn(c).map((x) => x.industry)));
    expect(present.size).toBeGreaterThan(0);
    expect(present.size).toBeLessThan(INDUSTRIES.length);
    for (const r of rows) expect(allNull(r)).toBe(!present.has(r.id));
  });
});

describe("companyRows", () => {
  it("lists the place's companies in an industry, summing to that industry's row", () => {
    const industry = industryRows(query(OHIO)).find((r) => (r.cells.value ?? 0) > 0)?.id as string;
    const rows = companyRows(query(OHIO), industry);
    const expected = cellsIn(OHIO).flatMap((c) => companiesIn(c).filter((x) => x.industry === industry));
    expect(rows.map((r) => r.id).sort()).toEqual(expected.map((c) => c.id).sort());
    const industryRow = industryRows(query(OHIO)).find((r) => r.id === industry) as Row;
    expect(sumValues(rows)).toBe(industryRow.cells.value);
    for (const r of rows) expect(r.name).toBe(expected.find((c) => c.id === r.id)?.name);
  });
});

describe("series", () => {
  it("gives one point per quarter for the place, an industry or a company", () => {
    const industry = INDUSTRIES[0].id;
    const total = series(query(ZIP_432), {});
    expect(total.map((p) => p.period)).toEqual(PERIODS);
    expect(total.at(-1)?.value).toBe(placeTotal(query(ZIP_432)).cells.value);
    const ind = series(query(ZIP_432), { industry });
    expect(ind.at(-1)?.value).toBe(industryRows(query(ZIP_432)).find((r) => r.id === industry)?.cells.value);
    const company = companiesIn(cellsIn(ZIP_432)[0])[0];
    const pts = series(query(ZIP_432, "revenue"), { company: company.id });
    expect(pts.map((p) => p.value)).toEqual(PERIODS.map((p) => companyFacts(company, p).revenue));
  });

  it("throws on an unknown company", () => {
    expect(() => series(query(ZIP_432), { company: "39049-432-99999" })).toThrow(/company/i);
  });
});

describe("topN", () => {
  const ranked = (rows: Row[], column: ColumnId): number[] => rows.map((r) => r.cells[column] as number);

  it("returns at most n customers, largest first, with no null ranked cell", () => {
    for (const n of [5, 10, 20] as const) {
      const rows = topN(query(OHIO), { kind: "customers", direction: "top", n, column: "pctPrior" });
      expect(rows).toHaveLength(n);
      const values = ranked(rows, "pctPrior");
      expect(values.every((v) => v !== null && Number.isFinite(v))).toBe(true);
      expect(values).toEqual([...values].sort((a, b) => b - a));
    }
  });

  it("takes the ascending end for bottom", () => {
    const rows = topN(query(OHIO), { kind: "industries", direction: "bottom", n: 5, column: "value" });
    const all = industryRows(query(OHIO))
      .filter((r) => brute(cellsIn(OHIO), LATEST, r.id).orders > 0)
      .map((r) => r.cells.value)
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b);
    expect(ranked(rows, "value")).toEqual(all.slice(0, 5));
  });

  it("ranks by value only customers with orders in the quarter", () => {
    const companies = cellsIn(OHIO).flatMap((c) => companiesIn(c));
    expect(companies.some((c) => companyFacts(c, LATEST).orders === 0)).toBe(true);
    for (const measure of ["orders", "revenue", "profit"] as const) {
      const rows = topN(query(OHIO, measure), { kind: "customers", direction: "bottom", n: 20, column: "value" });
      expect(rows).toHaveLength(20);
      for (const r of rows) {
        const company = companies.find((c) => c.id === r.id) as (typeof companies)[number];
        expect(companyFacts(company, LATEST).orders).toBeGreaterThan(0);
      }
    }
  });

  it("ranks by value only active industries, but keeps inactive ones for change columns", () => {
    const { place, industry } = inactiveIndustry();
    const byValue = topN(query(place), { kind: "industries", direction: "bottom", n: 20, column: "value" });
    expect(byValue.map((r) => r.id)).not.toContain(industry);
    expect(byValue.length).toBeGreaterThan(0);
    const byChange = topN(query(place), { kind: "industries", direction: "bottom", n: 20, column: "changePrior" });
    expect(byChange.map((r) => r.id)).toContain(industry);
  });

  it("keeps a customer without orders in the quarter when ranking by change", () => {
    const { place, company } = inactiveCustomer();
    const byValue = topN(query(place), { kind: "customers", direction: "bottom", n: 20, column: "value" });
    expect(byValue.map((r) => r.id)).not.toContain(company);
    const byChange = topN(query(place), { kind: "customers", direction: "bottom", n: 20, column: "changePrior" });
    expect(byChange.map((r) => r.id)).toContain(company);
  });

  it("excludes rows whose ranked cell is null and returns fewer than n when that is all there is", () => {
    const { zip3 } = emptyPart();
    const eligible = industryRows(query(zip3)).filter((r) => r.cells.pctPrior !== null);
    const rows = topN(query(zip3), { kind: "industries", direction: "top", n: 20, column: "pctPrior" });
    expect(rows).toHaveLength(Math.min(20, eligible.length));
    expect(rows.every((r) => r.cells.pctPrior !== null)).toBe(true);
  });

  it("ranks customers in the selected industry only when one is set", () => {
    const industry = INDUSTRIES[4].id;
    const rows = topN(query(US, "revenue", industry), { kind: "customers", direction: "top", n: 10, column: "value" });
    const ids = new Set(cellsIn(US).flatMap((c) => companiesIn(c).filter((x) => x.industry === industry).map((x) => x.id)));
    expect(rows).toHaveLength(10);
    expect(rows.every((r) => ids.has(r.id))).toBe(true);
  });
});

describe("rankedRows and pickRanked", () => {
  const row = (id: string, value: number): Row => ({
    id,
    name: id,
    cells: { value, changePrior: null, pctPrior: null, changeFive: null, cagr: null },
  });

  it("rankedRows keeps only rows with a ranked value, and topN is pickRanked of them", () => {
    for (const kind of ["customers", "industries"] as const) {
      for (const column of ["value", "pctPrior"] as const) {
        const rows = rankedRows(query(OHIO), kind, column);
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.every((r) => r.cells[column] !== null)).toBe(true);
        for (const direction of ["top", "bottom"] as const) {
          for (const n of [5, 10, 20] as const) {
            expect(pickRanked(rows, column, direction, n)).toEqual(topN(query(OHIO), { kind, direction, n, column }));
          }
        }
      }
    }
  });

  it("breaks ties by ascending id in both directions and never changes its input", () => {
    const rows = [row("d", 2), row("b", 1), row("c", 2), row("a", 1), row("e", 3)];
    const before = rows.map((r) => r.id);
    expect(pickRanked(rows, "value", "top", 5).map((r) => r.id)).toEqual(["e", "c", "d", "a", "b"]);
    expect(pickRanked(rows, "value", "bottom", 5).map((r) => r.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(pickRanked(rows, "value", "bottom", 3).map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(rows.map((r) => r.id)).toEqual(before);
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

describe("cellsFrom", () => {
  const facts = (orders: number): BaseFacts => ({ orders, lines: orders * 2, revenue: orders * 10, profit: orders });
  it("derives the change columns from the prior-year and five-year facts", () => {
    const cells = cellsFrom("orders", facts(121), facts(110), facts(100));
    expect(cells.value).toBe(121);
    expect(cells.changePrior).toBe(11);
    expect(cells.pctPrior).toBeCloseTo(0.1, 12);
    expect(cells.changeFive).toBe(21);
    expect(cells.cagr).toBeCloseTo(1.21 ** (1 / 5) - 1, 12);
  });
  it("gives null change cells when the counterpart quarter is missing", () => {
    expect(cellsFrom("revenue", facts(5), null, null)).toEqual({
      value: 50,
      changePrior: null,
      pctPrior: null,
      changeFive: null,
      cagr: null,
    });
  });
});

describe("sortRows", () => {
  const row = (id: string, value: number | null): Row => ({
    id,
    name: id,
    cells: { value, changePrior: null, pctPrior: null, changeFive: null, cagr: null },
  });
  const rows = [row("a", 2), row("b", null), row("c", 5), row("d", 1)];

  it("sorts both ways with nulls last and leaves the input alone", () => {
    expect(sortRows(rows, "value", "desc").map((r) => r.id)).toEqual(["c", "a", "d", "b"]);
    expect(sortRows(rows, "value", "asc").map((r) => r.id)).toEqual(["d", "a", "c", "b"]);
    expect(rows.map((r) => r.id)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("caption", () => {
  it("restates the selection without repeating the instructions", () => {
    for (const place of [US, FRANKLIN]) {
      expect(caption(query(place), "value")).not.toMatch(/click|hover/i);
    }
  });

  it("names the place, measure, quarter and column", () => {
    const text = caption(query(FRANKLIN, "revenue"), "pctPrior");
    expect(text).toContain("Franklin County, Ohio");
    expect(text).toContain("revenue");
    expect(text).toContain(LATEST);
    expect(text).toContain("percent change from prior year");
    expect(caption(query(US, "linesPerOrder"), "value")).toContain("lines per order in the United States");
    expect(caption(query(ZIP_432, "orders", INDUSTRIES[0].id), "cagr")).toContain(INDUSTRIES[0].name);
  });

  it("uses none of the banned words at any level or column", () => {
    const banned = /\b(wrote|coded|redesign\w*|production|my team)\b/i;
    for (const place of [US, OHIO, ZIP_432, FRANKLIN, { ...FRANKLIN, zip3: "432" } as Place]) {
      for (const column of COLUMNS) expect(caption(query(place), column)).not.toMatch(banned);
    }
  });
});

describe("performance", () => {
  /** CPU time (user + system, microseconds) that `fn` takes; never wall-clock time. */
  function cpu(fn: () => void): number {
    const start = process.cpuUsage();
    fn();
    const used = process.cpuUsage(start);
    return used.user + used.system;
  }

  it("computes US place rows from cold in a small multiple of summing every company once, then from memory", async () => {
    vi.resetModules();
    const fresh = await import("../src/lib/segmentation/queries");
    const atoms = await import("../src/lib/segmentation/companies");
    // Generate every company first (untimed), so both timings below measure only summing facts.
    for (const cell of atoms.CELLS) atoms.companiesIn(cell);
    const periods = [LATEST, priorYear(LATEST)!, fiveYearsAgo(LATEST)!];
    let sink = 0;
    // The least work US rows need: the quarter, a year earlier and five years earlier for every company.
    const reference = cpu(() => {
      for (const cell of atoms.CELLS) {
        for (const c of atoms.companiesIn(cell)) for (const p of periods) sink += atoms.companyFacts(c, p).revenue;
      }
    });
    const q: Query = { place: { level: "us" }, measure: "revenue", period: LATEST, industry: null };
    let rows: Row[] = [];
    const cold = cpu(() => {
      rows = fresh.placeRows(q);
    });
    // Averaged over repeats, so one garbage-collection pause cannot dominate a sub-millisecond reading.
    const REPEATS = 20;
    const warm =
      cpu(() => {
        for (let i = 0; i < REPEATS; i++) fresh.placeRows(q);
      }) / REPEATS;
    expect(sink).toBeGreaterThan(0);
    expect(rows).toHaveLength(51);
    // Ratios of CPU time on the same machine, so load and hardware cancel out.
    expect(cold / reference).toBeLessThan(3);
    expect(warm / cold).toBeLessThan(0.2);
  });
});
