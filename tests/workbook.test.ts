import ExcelJS from "exceljs";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { copyViolations } from "../scripts/copy-rules.mjs";
import JSZip from "jszip";
import {
  APPLICATION_NAME,
  BANNER,
  buildWorkbook,
  buildWorkbookBuffer,
  SHEET_NAMES,
  WORKBOOK_PATH,
  type WorkbookLayout,
} from "../scripts/workbook/build-example-crisps.mts";
import {
  compsImpliedValue,
  dcfValue,
  EXAMPLE_CRISPS,
  grossToNetBridge,
  IRR_HORIZONS_YEARS,
  irrTable,
  noteAtCap,
  ownershipAtExit,
  sellThrough,
} from "../src/data/example-crisps";
import { siteConfig } from "../src/data/siteConfig";
import { CACHE_SENTINEL, cellValues, chooseEngines, formulaCount, recalculate, type CellValues } from "./workbook-recalc";

const FORMULA_FUNCTIONS = new Set(["SUM", "ROUND", "MIN", "MAX", "MEDIAN"]);
const RECALC_TIMEOUT_MS = 300_000;
/** Build, write and reload under machine load of 100–300. */
const BUILD_TIMEOUT_MS = 120_000;
const RATIO_TOLERANCE = 1e-9;

const VD_M = [
  "The platform selects valuation methods by company stage and the data available: revenue multiples, the VC method for convertible notes and SAFEs, DCF (CAPM, a VC-adjusted CAPM, or WACC when the company has debt), and a scorecard method for seed-stage companies with a benchmark.",
  "It presents every method's result, flags methods that differ by more than 50%, and recommends one method with a justification rather than blending them.",
  "For convertible notes it computes the valuation cap's implied range, discount breakeven, PIK interest, ownership at the cap and dilution from future rounds.",
  "It builds IRR sensitivity tables for 3- and 5-year exits and VC-method sensitivity tables across revenue scenarios and exit multiples.",
  "It checks revenue quality by comparing shipments with scanner sell-through and building a gross-to-net revenue bridge, and it normalizes EBITDA for quality-of-earnings adjustments as disclosures, not automated changes.",
  "Its financial models are Excel workbooks with live formulas, so the numbers in the memo can be audited cell by cell.",
];

async function readWorkbook(source: string | Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  if (typeof source === "string") await workbook.xlsx.readFile(source);
  // exceljs types its own Buffer interface, which Node's Buffer does not satisfy structurally.
  else await workbook.xlsx.load(source as unknown as ExcelJS.Buffer);
  return workbook;
}

/** Every cell as "address=JSON(value)" per sheet, formulas and cached results included. */
function snapshot(workbook: ExcelJS.Workbook): Record<string, string[]> {
  const sheets: Record<string, string[]> = {};
  workbook.eachSheet((sheet) => {
    const cells: string[] = [];
    sheet.eachRow((row) => row.eachCell((cell) => cells.push(`${cell.address}=${JSON.stringify(cell.value)}`)));
    sheets[sheet.name] = cells;
  });
  return sheets;
}

function formulas(workbook: ExcelJS.Workbook): { at: string; formula: string }[] {
  const found: { at: string; formula: string }[] = [];
  workbook.eachSheet((sheet) =>
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        const value = cell.value;
        if (typeof value !== "object" || value === null) return;
        // A shared formula is reported as "SHARED" so the whitelist check fails on it loudly.
        if ("sharedFormula" in value) found.push({ at: `${sheet.name}!${cell.address}`, formula: "SHARED" });
        else if ("formula" in value && typeof value.formula === "string") {
          found.push({ at: `${sheet.name}!${cell.address}`, formula: value.formula });
        }
      }),
    ),
  );
  return found;
}

/**
 * Problems with a formula under the whitelist: + - * / ^ ( ) , SUM ROUND MIN MAX MEDIAN, numbers,
 * cell refs and ranges (optionally sheet-qualified) and the workbook's defined names.
 */
function formulaProblems(formula: string, definedNames: Set<string>, sheetNames: Set<string>): string[] {
  const problems: string[] = [];
  // Sheet prefixes first: a quoted name may contain characters (such as &) banned elsewhere.
  const unprefixed = formula.replace(/'([^']+)'!|([A-Za-z_][A-Za-z0-9_]*)!/g, (_match, quoted, bare) => {
    const sheet = quoted ?? bare;
    if (!sheetNames.has(sheet)) problems.push(`unknown sheet ${sheet}`);
    return "";
  });
  const bad = unprefixed.match(/[^A-Za-z0-9_$.:,()+\-*/^ ]/g);
  if (bad) problems.push(`banned characters ${[...new Set(bad)].join("")}`);
  for (const match of unprefixed.matchAll(/\$?[A-Za-z_][A-Za-z0-9_.]*\$?[0-9]*(\s*\()?/g)) {
    const token = match[0].replace(/\s*\($/, "");
    if (match[1]) {
      if (!FORMULA_FUNCTIONS.has(token)) problems.push(`function ${token}`);
    } else if (!/^\$?[A-Z]{1,3}\$?[0-9]+$/.test(token) && !definedNames.has(token)) {
      problems.push(`identifier ${token}`);
    }
  }
  return problems;
}

const cents = (dollars: unknown): number => {
  expect(typeof dollars, "a recalculated money cell must be a number").toBe("number");
  return Math.round((dollars as number) * 100);
};
const num = (value: unknown): number => {
  expect(typeof value, "a recalculated cell must be a number").toBe("number");
  return value as number;
};

describe("formulaProblems", () => {
  const names = new Set(["Principal", "Cap"]);
  const sheets = new Set(["Assumptions", "Cap table & note"]);

  it("accepts whitelisted functions, refs, ranges, sheet prefixes and defined names", () => {
    expect(formulaProblems("ROUND(Principal*100*(1+Assumptions!B8)^2,0)/100", names, sheets)).toEqual([]);
    expect(formulaProblems("MIN(Cap,'Cap table & note'!$B$7)+MEDIAN(B5:B9)-SUM(C1:C3)", names, sheets)).toEqual([]);
  });

  it("rejects banned functions, operators, unknown names and unknown sheets", () => {
    expect(formulaProblems("IRR(B1:B3)", names, sheets)).toEqual(["function IRR"]);
    expect(formulaProblems("IF(B1>0,1,2)", names, sheets)).toContain("function IF");
    expect(formulaProblems("IF(B1>0,1,2)", names, sheets)).toContain("banned characters >");
    expect(formulaProblems('B1&"x"', names, sheets)[0]).toMatch(/^banned characters/);
    expect(formulaProblems("Principle*2", names, sheets)).toEqual(["identifier Principle"]);
    expect(formulaProblems("Other!B1", names, sheets)).toEqual(["unknown sheet Other"]);
  });
});

describe("committed workbook", () => {
  let committed: ExcelJS.Workbook;
  let fresh: ExcelJS.Workbook;
  let layout: WorkbookLayout;

  beforeAll(async () => {
    committed = await readWorkbook(WORKBOOK_PATH);
    layout = buildWorkbook().layout;
    // The fresh build goes through the same writer as `npm run workbook`, so both sides read the same way.
    fresh = await readWorkbook(await buildWorkbookBuffer());
  }, BUILD_TIMEOUT_MS);

  it("is served from the path siteConfig links to and stays well under 1 MB", () => {
    expect(siteConfig.vcModelWorkbook).toBe("/media/example-crisps-model.xlsx");
    expect(join("public", siteConfig.vcModelWorkbook)).toBe(WORKBOOK_PATH);
    expect(existsSync(WORKBOOK_PATH)).toBe(true);
    expect(statSync(WORKBOOK_PATH).size).toBeLessThan(200_000);
  });

  it("equals a fresh build: sheet names, cell values and formulas (run `npm run workbook` after changing inputs)", () => {
    expect(snapshot(committed)).toEqual(snapshot(fresh));
  });

  it("has the sheets in order", () => {
    expect(committed.worksheets.map((s) => s.name)).toEqual([...SHEET_NAMES]);
    expect(SHEET_NAMES).toEqual([
      "README",
      "Assumptions",
      "Cap table & note",
      "VC method",
      "IRR sensitivity",
      "Comps",
      "DCF",
      "Revenue quality",
    ]);
  });

  it("labels every sheet as synthetic in A1", () => {
    expect(BANNER).toBe("Synthetic example · Example Crisps Co. is fictional · not a real model");
    for (const sheet of committed.worksheets) expect(sheet.getCell("A1").value, sheet.name).toBe(BANNER);
  });

  it("names the note input cells on Assumptions", () => {
    const names = Object.fromEntries(committed.definedNames.model.map((d) => [d.name, d.ranges]));
    const expected = ["Principal", "Cap", "Discount", "PIK", "Term", "NextPreMoney", "FutureDilution"];
    expect(Object.keys(names).sort()).toEqual([...expected].sort());
    for (const name of expected) {
      expect(names[name]).toHaveLength(1);
      expect(names[name][0]).toMatch(/^'?Assumptions'?!\$[A-Z]+\$[0-9]+$/);
    }
    const value = (name: string) => {
      const [, address] = names[name][0].split("!");
      return committed.getWorksheet("Assumptions")!.getCell(address.replaceAll("$", "")).value;
    };
    const { note } = EXAMPLE_CRISPS;
    expect(value("Principal")).toBe(note.principalCents / 100);
    expect(value("Cap")).toBe(note.capPreMoneyCents / 100);
    expect(value("Discount")).toBe(note.discountPct);
    expect(value("PIK")).toBe(note.pikRatePct);
    expect(value("Term")).toBe(note.termYears);
    expect(value("NextPreMoney")).toBe(EXAMPLE_CRISPS.nextRoundPreMoneyCents / 100);
    expect(value("FutureDilution")).toBe(EXAMPLE_CRISPS.futureDilutionPct);
  });

  it("computes every derived cell with whitelisted formulas only (no IRR, NPV, IF or text operators)", () => {
    const names = new Set(committed.definedNames.model.map((d) => d.name));
    const sheets = new Set(committed.worksheets.map((s) => s.name));
    const all = formulas(committed);
    expect(all.length).toBeGreaterThan(80);
    const problems = all.flatMap(({ at, formula }) => formulaProblems(formula, names, sheets).map((p) => `${at}: ${p}`));
    expect(problems).toEqual([]);
  });

  it("writes only inputs as plain numbers: every number outside Assumptions is a formula", () => {
    const literals: string[] = [];
    for (const sheet of committed.worksheets) {
      if (sheet.name === "Assumptions") continue;
      sheet.eachRow((row) =>
        row.eachCell((cell) => {
          if (typeof cell.value === "number") literals.push(`${sheet.name}!${cell.address}=${cell.value}`);
        }),
      );
    }
    // DCF year numbers 1–5 are the only structural constants (they are the discounting exponents).
    expect(literals).toEqual(["DCF!A5=1", "DCF!A6=2", "DCF!A7=3", "DCF!A8=4", "DCF!A9=5"]);
  });

  it("caches a result on every formula cell so preview apps show numbers", () => {
    const missing = formulas(committed).filter(({ at }) => {
      const [sheet, address] = [at.slice(0, at.lastIndexOf("!")), at.slice(at.lastIndexOf("!") + 1)];
      const value = committed.getWorksheet(sheet)!.getCell(address).value as ExcelJS.CellFormulaValue;
      return typeof value.result !== "number";
    });
    expect(missing).toEqual([]);
  });

  it("keeps the README's method text to exactly the agreed sentences, in order, and says every number is invented", () => {
    const readme = committed.getWorksheet("README")!;
    const rows: string[] = [];
    readme.eachRow((row) => rows.push(String(row.getCell(1).value)));
    const start = rows.indexOf("How the platform works");
    const end = rows.indexOf("Sheets");
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    expect(rows.slice(start + 1, end)).toEqual(VD_M);
    const text = rows.join("\n");
    expect(text).toMatch(/Every number in this workbook is invented/);
    expect(text).toMatch(/Example Crisps Co\. is a fictional company/);
  });

  it("passes the rendered copy rules in every cell string and document property", () => {
    const strings: string[] = [];
    committed.eachSheet((sheet) => {
      strings.push(sheet.name);
      sheet.eachRow((row) => row.eachCell((cell) => {
        if (typeof cell.value === "string") strings.push(cell.value);
      }));
    });
    const props = committed as unknown as Record<string, unknown>;
    for (const key of ["creator", "lastModifiedBy", "company", "title", "subject", "description", "keywords"]) {
      const value = props[key];
      if (value !== undefined && value !== null) strings.push(String(value));
    }
    expect(["Andrew Kell", "Example Crisps synthetic model"]).toContain(committed.creator);
    for (const text of strings) {
      expect(copyViolations(text, { rendered: true }), text).toEqual([]);
      expect(text, text).not.toMatch(/beckett/i);
    }
    expect(strings.length).toBeGreaterThan(60);
  });

  it("passes the rendered copy rules in every text node of the raw docProps parts, and claims no Excel provenance", async () => {
    const zip = await JSZip.loadAsync(readFileSync(WORKBOOK_PATH));
    const parts = Object.keys(zip.files).filter((name) => /^docProps\/[^/]+\.xml$/.test(name)).sort();
    expect(parts).toEqual(["docProps/app.xml", "docProps/core.xml"]);
    const texts: string[] = [];
    for (const part of parts) {
      const xml = await zip.file(part)!.async("string");
      for (const match of xml.matchAll(/>([^<]+)</g)) texts.push(match[1].trim());
    }
    for (const text of texts) {
      expect(copyViolations(text, { rendered: true }), text).toEqual([]);
      expect(text, text).not.toMatch(/beckett|microsoft|excel/i);
    }
    expect(texts).toContain(APPLICATION_NAME);
    expect(texts).toContain("Example Crisps synthetic model");
    const app = await zip.file("docProps/app.xml")!.async("string");
    expect(app).not.toMatch(/<AppVersion>/);
  });

  it("fixes the created and modified dates so rebuilds are stable", () => {
    expect(committed.created.toISOString()).toBe(fresh.created.toISOString());
    expect(committed.modified.toISOString()).toBe(fresh.modified.toISOString());
  });

  describe.each(chooseEngines())("recalculated independently (%s)", (engine) => {
    let values: CellValues;
    let cached: CellValues;

    beforeAll(async () => {
      values = await recalculate(WORKBOOK_PATH, engine);
      cached = cellValues(committed);
    }, RECALC_TIMEOUT_MS);

    const at = (key: string): unknown => {
      expect(values.has(key), `${key} missing after recalculation`).toBe(true);
      return values.get(key);
    };

    it("recalculated every formula: no cell kept the poisoned cache or an error", () => {
      const count = formulaCount(committed);
      const poisoned = [...values].filter(([, v]) => v === CACHE_SENTINEL).map(([k]) => k);
      expect(poisoned).toEqual([]);
      const formulaKeys = formulas(committed).map(({ at: key }) => key);
      expect(formulaKeys).toHaveLength(count);
      for (const key of formulaKeys) expect(typeof at(key), key).toBe("number");
    });

    it("converts the note exactly as noteAtCap and ownershipAtExit do", () => {
      const note = noteAtCap(EXAMPLE_CRISPS);
      expect(cents(at(layout.accruedPrincipal))).toBe(note.accruedPrincipalCents);
      expect(cents(at(layout.conversionPreMoney))).toBe(note.conversionPreMoneyCents);
      expect(cents(at(layout.discountBreakeven))).toBe(note.discountBreakevenPreMoneyCents);
      expect(Math.abs(num(at(layout.ownership)) - note.ownershipPct)).toBeLessThan(RATIO_TOLERANCE);
      expect(Math.abs(num(at(layout.ownershipAtExit)) - ownershipAtExit(EXAMPLE_CRISPS))).toBeLessThan(RATIO_TOLERANCE);
    });

    it.each(IRR_HORIZONS_YEARS)("matches irrTable proceeds to the cent and IRR at %i years", (years) => {
      const table = irrTable(EXAMPLE_CRISPS, years);
      for (const [s, row] of table.entries()) {
        for (const [m, cell] of row.byMultiple.entries()) {
          expect(cents(at(layout.proceeds[s][m])), `${row.scenario} ${cell.multiple}x`).toBe(cell.proceedsCents);
          const irr = num(at(layout.irr[years][s][m]));
          expect(Math.abs(irr - cell.irr), `${row.scenario} ${cell.multiple}x ${years}y`).toBeLessThan(RATIO_TOLERANCE);
        }
      }
    });

    it("matches sellThrough and grossToNetBridge", () => {
      for (const [i, month] of sellThrough(EXAMPLE_CRISPS).entries()) {
        expect(Math.abs(num(at(layout.sellThrough[i])) - month.ratio), month.month).toBeLessThan(RATIO_TOLERANCE);
      }
      const bridge = grossToNetBridge(EXAMPLE_CRISPS);
      expect(cents(at(layout.netRevenue))).toBe(bridge.netCents);
      expect(Math.abs(num(at(layout.netPctOfGross)) - bridge.netPctOfGross)).toBeLessThan(RATIO_TOLERANCE);
    });

    it("matches compsImpliedValue and dcfValue", () => {
      const comps = compsImpliedValue(EXAMPLE_CRISPS);
      expect(num(at(layout.compsMedian))).toBe(comps.medianMultiple);
      expect(cents(at(layout.compsImpliedValue))).toBe(comps.impliedValueCents);
      const dcf = dcfValue(EXAMPLE_CRISPS);
      for (const [i, pv] of dcf.presentValuesCents.entries()) {
        expect(Math.abs(num(at(layout.dcfPresentValues[i])) * 100 - pv), `year ${i + 1}`).toBeLessThan(1e-6);
      }
      expect(Math.abs(num(at(layout.dcfTerminalPresentValue)) * 100 - dcf.terminalPresentValueCents)).toBeLessThan(1e-6);
      expect(cents(at(layout.dcfEnterpriseValue))).toBe(dcf.enterpriseValueCents);
    });

    it("caches the same results the engine computes, so preview apps show correct numbers", () => {
      const stale = formulas(committed)
        .map(({ at: key }) => key)
        .filter((key) => {
          const fromCache = cached.get(key) as number;
          const recalculated = values.get(key) as number;
          return !(Math.abs(fromCache - recalculated) <= 1e-9 * Math.max(1, Math.abs(recalculated)));
        })
        .map((key) => `${key}: cached ${cached.get(key)} vs ${values.get(key)}`);
      expect(stale).toEqual([]);
    });
  });
});

describe("workbook file", () => {
  it("is an xlsx zip with the content-types part", () => {
    const bytes = readFileSync(WORKBOOK_PATH);
    expect(bytes.subarray(0, 2).toString("latin1")).toBe("PK");
    expect(bytes.includes(Buffer.from("[Content_Types].xml"))).toBe(true);
  });
});
