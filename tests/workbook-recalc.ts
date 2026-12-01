// Independent recalculation of an .xlsx for tests/workbook.test.ts. Never trusts cached results:
// every formula cell's cached value is overwritten with CACHE_SENTINEL in a temp copy before an
// engine recalculates it, so a value that survives unchanged proves the engine did not recalculate.
import ExcelJS from "exceljs";
import { HyperFormula } from "hyperformula";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

export type RecalcEngine = "soffice" | "hyperformula";

/** Written over every cached formula result before recalculation; must never appear afterwards. */
export const CACHE_SENTINEL = -987_654;

const HOMEBREW_SOFFICE = "/opt/homebrew/bin/soffice";

/** Path of a LibreOffice binary at the Homebrew path or on PATH; null when none is installed. */
export function findSoffice(): string | null {
  if (existsSync(HOMEBREW_SOFFICE)) return HOMEBREW_SOFFICE;
  const which = spawnSync("which", ["soffice"], { encoding: "utf8" });
  const found = which.status === 0 ? which.stdout.trim() : "";
  return found === "" ? null : found;
}

/**
 * The engines the consistency tests run: WORKBOOK_RECALC ("soffice" or "hyperformula") selects one;
 * when unset, hyperformula always runs and soffice runs as well when it is installed, so neither
 * path can rot.
 * @throws Error for any other WORKBOOK_RECALC value, or "soffice" when it is not installed.
 */
export function chooseEngines(requested: string | undefined = process.env.WORKBOOK_RECALC): RecalcEngine[] {
  if (requested === undefined || requested === "") {
    return findSoffice() ? ["hyperformula", "soffice"] : ["hyperformula"];
  }
  if (requested === "hyperformula") return ["hyperformula"];
  if (requested === "soffice") {
    if (!findSoffice()) throw new Error("WORKBOOK_RECALC=soffice but soffice is not installed");
    return ["soffice"];
  }
  throw new Error(`WORKBOOK_RECALC must be "soffice" or "hyperformula", got "${requested}"`);
}

/** Recalculated values keyed "Sheet name!A1". Formula cells map to their recalculated result. */
export type CellValues = Map<string, ExcelJS.CellValue>;

function isFormulaValue(value: ExcelJS.CellValue): value is ExcelJS.CellFormulaValue | ExcelJS.CellSharedFormulaValue {
  return typeof value === "object" && value !== null && ("formula" in value || "sharedFormula" in value);
}

/** Every cell's value, with formula cells replaced by their cached result. */
export function cellValues(workbook: ExcelJS.Workbook): CellValues {
  const values: CellValues = new Map();
  workbook.eachSheet((sheet) => {
    sheet.eachRow({ includeEmpty: false }, (row) => {
      row.eachCell({ includeEmpty: false }, (cell) => {
        const value = cell.value;
        values.set(`${sheet.name}!${cell.address}`, isFormulaValue(value) ? (value.result as ExcelJS.CellValue) : value);
      });
    });
  });
  return values;
}

/** Number of formula cells in a workbook. */
export function formulaCount(workbook: ExcelJS.Workbook): number {
  let count = 0;
  workbook.eachSheet((sheet) =>
    sheet.eachRow((row) => row.eachCell((cell) => {
      if (isFormulaValue(cell.value)) count += 1;
    })),
  );
  return count;
}

/** Overwrite every cached formula result with CACHE_SENTINEL (in memory). */
function poisonCachedResults(workbook: ExcelJS.Workbook): void {
  workbook.eachSheet((sheet) =>
    sheet.eachRow((row) => row.eachCell((cell) => {
      const value = cell.value;
      if (isFormulaValue(value) && typeof value.formula === "string") {
        cell.value = { formula: value.formula, result: CACHE_SENTINEL };
      }
    })),
  );
}

// A fresh LibreOffice profile set to recalculate OOXML files on load ("always"), so it never reuses
// cached values and never collides with another LibreOffice instance using the shared profile.
const RECALC_ALWAYS_XCU = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item>
</oor:items>
`;

/**
 * Run LibreOffice headless with an isolated profile.
 * @param args conversion arguments after the profile and --headless flags
 * @throws Error when soffice is missing, times out or exits non-zero.
 */
export function runSoffice(args: string[], timeoutMs = 280_000): void {
  const soffice = findSoffice();
  if (!soffice) throw new Error("soffice is not installed");
  const profile = mkdtempSync(join(tmpdir(), "wb-lo-profile-"));
  try {
    mkdirSync(join(profile, "user"), { recursive: true });
    writeFileSync(join(profile, "user", "registrymodifications.xcu"), RECALC_ALWAYS_XCU);
    const result = spawnSync(soffice, [`-env:UserInstallation=file://${profile}`, "--headless", ...args], {
      encoding: "utf8",
      timeout: timeoutMs,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`soffice exited ${result.status}: ${result.stderr}`);
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
}

async function recalcWithSoffice(poisoned: string, workDir: string): Promise<ExcelJS.Workbook> {
  const outDir = join(workDir, "out");
  mkdirSync(outDir);
  runSoffice(["--calc", "--convert-to", "xlsx", "--outdir", outDir, poisoned]);
  const out = join(outDir, basename(poisoned));
  if (!existsSync(out)) throw new Error(`soffice wrote no ${out}`);
  const recalculated = new ExcelJS.Workbook();
  await recalculated.xlsx.readFile(out);
  return recalculated;
}

function recalcWithHyperFormula(workbook: ExcelJS.Workbook): CellValues {
  // smartRounding off: report raw IEEE results, not values rounded to 10 significant digits.
  const hf = HyperFormula.buildEmpty({ licenseKey: "gpl-v3", smartRounding: false });
  const sheetIds = new Map<string, number>();
  workbook.eachSheet((sheet) => {
    hf.addSheet(sheet.name);
    sheetIds.set(sheet.name, hf.getSheetId(sheet.name)!);
  });
  for (const { name, ranges } of workbook.definedNames.model) {
    if (ranges.length !== 1) throw new Error(`defined name ${name} must have one range`);
    hf.addNamedExpression(name, `=${ranges[0]}`);
  }
  const addresses: [string, number, number, number][] = [];
  hf.batch(() => {
    workbook.eachSheet((sheet) => {
      const sheetId = sheetIds.get(sheet.name)!;
      sheet.eachRow((row) =>
        row.eachCell((cell) => {
          const value = cell.value;
          let content: string | number | boolean | null;
          if (isFormulaValue(value)) {
            if (typeof value.formula !== "string" || "sharedFormula" in value) {
              throw new Error(`shared formula at ${sheet.name}!${cell.address}`);
            }
            content = `=${value.formula}`;
          } else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
            content = value;
          } else if (value === null) {
            content = null;
          } else {
            throw new Error(`unsupported cell value at ${sheet.name}!${cell.address}`);
          }
          hf.setCellContents({ sheet: sheetId, row: Number(cell.row) - 1, col: Number(cell.col) - 1 }, content);
          addresses.push([`${sheet.name}!${cell.address}`, sheetId, Number(cell.row) - 1, Number(cell.col) - 1]);
        }),
      );
    });
  });
  const values: CellValues = new Map();
  for (const [key, sheet, row, col] of addresses) {
    const value = hf.getCellValue({ sheet, row, col });
    if (typeof value === "object" && value !== null) throw new Error(`${key} evaluated to ${String(value.value)}`);
    values.set(key, value as ExcelJS.CellValue);
  }
  hf.destroy();
  return values;
}

/**
 * Recalculate a workbook independently of its cached results.
 *
 * The workbook is copied to a temp dir with every cached result overwritten by CACHE_SENTINEL;
 * the chosen engine then recalculates the copy. HyperFormula evaluates the formulas directly and
 * never sees cached results at all.
 * @returns recalculated values keyed "Sheet!A1"
 */
export async function recalculate(xlsxPath: string, engine: RecalcEngine): Promise<CellValues> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(xlsxPath);
  if (engine === "hyperformula") return recalcWithHyperFormula(workbook);
  const workDir = mkdtempSync(join(tmpdir(), "wb-recalc-"));
  try {
    poisonCachedResults(workbook);
    const poisoned = join(workDir, basename(xlsxPath));
    await workbook.xlsx.writeFile(poisoned);
    return cellValues(await recalcWithSoffice(poisoned, workDir));
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}
