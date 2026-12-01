// Fills workbook-viewer.html with a spreadsheet-style view of an .xlsx for the workbook clip.
// Values come from an independent HyperFormula recalculation, never from the file's cached results;
// each formula cell keeps its formula so the viewer's formula bar can show it. Dev-only: used by
// vc-workbook.capture.ts and never imported by the site.
import ExcelJS from "exceljs";
import { readFileSync } from "node:fs";
import { recalculate, type CellValues } from "../../tests/workbook-recalc";

const TEMPLATE = new URL("./workbook-viewer.html", import.meta.url);

/** Excel column width (characters) to pixels, matching Excel's default font closely enough. */
const columnPx = (width: number | undefined): number => Math.round((width ?? 9) * 7 + 5);

const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const sheetId = (index: number): string => `sheet-${index}`;

/**
 * A recalculated value as Excel shows it under the workbook's number formats.
 * @throws Error for a number format the viewer does not know, so a new format fails loudly.
 */
export function formatValue(value: ExcelJS.CellValue, numFmt: string | undefined): string {
  if (typeof value !== "number") return value === null || value === undefined ? "" : String(value);
  switch (numFmt) {
    case '"$"#,##0;-"$"#,##0': {
      const dollars = Math.round(Math.abs(value)).toLocaleString("en-US");
      return Math.round(value) < 0 ? `-$${dollars}` : `$${dollars}`;
    }
    case "0.0%":
      return `${(value * 100).toFixed(1)}%`;
    case '0.0"x"':
      return `${value.toFixed(1)}x`;
    case "0":
      return Math.round(value).toString();
    case undefined:
    case "General":
      return value.toLocaleString("en-US", { maximumFractionDigits: 4 });
    default:
      throw new Error(`workbook viewer: unknown number format ${numFmt}`);
  }
}

function formulaOf(value: ExcelJS.CellValue): string | null {
  if (typeof value === "object" && value !== null && "formula" in value && typeof value.formula === "string") {
    return value.formula;
  }
  return null;
}

/**
 * Throws when a recalculated formula result differs from the workbook's cached result, so the clip
 * can never show numbers that disagree with the downloadable file.
 */
function checkAgainstCache(key: string, cached: unknown, recalculated: ExcelJS.CellValue): void {
  if (typeof cached !== "number" || typeof recalculated !== "number") {
    if (cached !== recalculated) throw new Error(`${key}: cached ${String(cached)}, recalculated ${String(recalculated)}`);
    return;
  }
  const tolerance = 1e-9 * Math.max(1, Math.abs(cached));
  if (Math.abs(cached - recalculated) > tolerance) {
    throw new Error(`${key}: cached ${cached}, recalculated ${recalculated}`);
  }
}

function cellStyle(cell: ExcelJS.Cell): string {
  const styles: string[] = [];
  const fill = cell.fill;
  if (fill?.type === "pattern" && fill.fgColor?.argb) styles.push(`background-color:#${fill.fgColor.argb.slice(2)}`);
  if (cell.font?.bold) styles.push("font-weight:700");
  if (cell.font?.italic) styles.push("font-style:italic");
  if (cell.font?.size && cell.font.size > 11) styles.push(`font-size:${cell.font.size + 2}px`);
  if (cell.font?.color?.argb) styles.push(`color:#${cell.font.color.argb.slice(2)}`);
  return styles.join(";");
}

function renderCell(sheet: ExcelJS.Worksheet, cell: ExcelJS.Cell, values: CellValues): string {
  const key = `${sheet.name}!${cell.address}`;
  const formula = formulaOf(cell.value);
  let value: ExcelJS.CellValue = cell.value;
  if (formula !== null) {
    if (!values.has(key)) throw new Error(`${key}: no recalculated value`);
    value = values.get(key)!;
    checkAgainstCache(key, (cell.value as ExcelJS.CellFormulaValue).result, value);
  }
  const shown = formatValue(value, cell.numFmt);
  const data = formula !== null ? `data-f="${escapeHtml(`=${formula}`)}"` : `data-v="${escapeHtml(shown)}"`;
  const style = cellStyle(cell);
  const numeric = typeof value === "number" && cell.alignment?.horizontal !== "left";
  return `<td data-addr="${cell.address}" ${data}${numeric ? ' class="num"' : ""}${style ? ` style="${style}"` : ""}>${escapeHtml(shown)}</td>`;
}

function renderSheet(sheet: ExcelJS.Worksheet, index: number, values: CellValues, firstShown: boolean): string {
  const columns = sheet.columnCount;
  const view = sheet.views?.[0];
  const frozenRows = view?.state === "frozen" ? (view.ySplit ?? 0) : 0;
  const widths = Array.from({ length: columns }, (_, c) => columnPx(sheet.getColumn(c + 1).width));
  const colgroup = `<colgroup><col style="width:40px">${widths.map((w) => `<col style="width:${w}px">`).join("")}</colgroup>`;
  const head = `<thead><tr><th></th>${widths.map((_, c) => `<th>${sheet.getColumn(c + 1).letter}</th>`).join("")}</tr></thead>`;
  const rows: string[] = [];
  for (let r = 1; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const cells = Array.from({ length: columns }, (_, c) => renderCell(sheet, row.getCell(c + 1), values));
    rows.push(`<tr${r <= frozenRows ? ' class="frozen"' : ""}><th>${r}</th>${cells.join("")}</tr>`);
  }
  const tableWidth = 40 + widths.reduce((a, b) => a + b, 0);
  return `<section id="${sheetId(index)}"${firstShown ? "" : " hidden"}><table style="width:${tableWidth}px">${colgroup}${head}<tbody>${rows.join("")}</tbody></table></section>`;
}

/**
 * The complete viewer page for a workbook, opening on `firstSheet`.
 * @param xlsxPath workbook to show
 * @param firstSheet name of the sheet shown on load
 * @throws Error when `firstSheet` is missing, a formula fails to recalculate, or a recalculated
 *   result disagrees with the cached one.
 */
export async function renderWorkbookViewer(xlsxPath: string, firstSheet: string): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(xlsxPath);
  const values = await recalculate(xlsxPath, "hyperformula");
  const sheets = workbook.worksheets;
  if (!sheets.some((s) => s.name === firstSheet)) throw new Error(`workbook viewer: no sheet named ${firstSheet}`);
  const sections = sheets.map((s, i) => renderSheet(s, i, values, s.name === firstSheet));
  const tabs = sheets.map(
    (s, i) =>
      `<button role="tab" aria-controls="${sheetId(i)}" aria-selected="${s.name === firstSheet}">${escapeHtml(s.name)}</button>`,
  );
  // Replacer functions, so a "$" in a formula is never read as a replacement pattern.
  return readFileSync(TEMPLATE, "utf8")
    .replace("<!--SHEETS-->", () => sections.join("\n"))
    .replace("<!--TABS-->", () => tabs.join(""));
}
