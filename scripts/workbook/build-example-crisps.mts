// Builds public/media/example-crisps-model.xlsx: the Example Crisps Co. synthetic model as an Excel
// workbook with live formulas. Inputs come from src/data/example-crisps.ts and are written to the
// Assumptions sheet as values; every other number is a formula. Cached results are computed from the
// same TypeScript so preview apps show numbers; tests/workbook.test.ts recalculates independently.
//
// Formulas mirror the TypeScript's operation order so results agree to the cent: money is in dollars
// in the sheet, and every rounded money value is ROUND(<expression in cents>, 0) / 100.
//
// Run: npm run workbook
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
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
  type ExampleCrispsInputs,
} from "../../src/data/example-crisps";

export const WORKBOOK_PATH = "public/media/example-crisps-model.xlsx";
export const BANNER = "Synthetic example · Example Crisps Co. is fictional · not a real model";
export const SHEET_NAMES = [
  "README",
  "Assumptions",
  "Cap table & note",
  "VC method",
  "IRR sensitivity",
  "Comps",
  "DCF",
  "Revenue quality",
] as const;

/** Fixed document dates, so a rebuild with unchanged inputs produces the same workbook. */
const FIXED_DATE = new Date("2026-01-01T00:00:00.000Z");

/** Cell keys ("Sheet name!A1") of the outputs tests/workbook.test.ts compares with the TypeScript. */
export type WorkbookLayout = {
  accruedPrincipal: string;
  conversionPreMoney: string;
  discountBreakeven: string;
  ownership: string;
  ownershipAtExit: string;
  /** [scenario][multiple], in EXAMPLE_CRISPS order. */
  proceeds: string[][];
  /** Keyed by horizon in years: [scenario][multiple]. */
  irr: Record<number, string[][]>;
  sellThrough: string[];
  netRevenue: string;
  netPctOfGross: string;
  compsMedian: string;
  compsImpliedValue: string;
  dcfPresentValues: string[];
  dcfTerminalPresentValue: string;
  dcfEnterpriseValue: string;
};

// Method sentences agreed for public copy (VD-M1 to VD-M6), verbatim.
const METHOD_SENTENCES = [
  "The platform selects valuation methods by company stage and the data available: revenue multiples, the VC method for convertible notes and SAFEs, DCF (CAPM, a VC-adjusted CAPM, or WACC when the company has debt), and a scorecard method for seed-stage companies with a benchmark.",
  "It presents every method's result, flags methods that differ by more than 50%, and recommends one method with a justification rather than blending them.",
  "For convertible notes it computes the valuation cap's implied range, discount breakeven, PIK interest, ownership at the cap and dilution from future rounds.",
  "It builds IRR sensitivity tables for 3- and 5-year exits and VC-method sensitivity tables across revenue scenarios and exit multiples.",
  "It checks revenue quality by comparing shipments with scanner sell-through and building a gross-to-net revenue bridge, and it normalizes EBITDA for quality-of-earnings adjustments as disclosures, not automated changes.",
  "Its financial models are Excel workbooks with live formulas, so the numbers in the memo can be audited cell by cell.",
];

const FMT = {
  money: '"$"#,##0;-"$"#,##0',
  pct: "0.0%",
  multiple: '0.0"x"',
  years: "0",
} as const;

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
const BANNER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
const INPUT_FONT: Partial<ExcelJS.Font> = { color: { argb: "FF1D4ED8" } };

const dollars = (cents: number): number => cents / 100;

/** A sheet-qualified reference, quoting sheet names that are not plain words. */
function ref(sheet: ExcelJS.Worksheet, address: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(sheet.name) ? `${sheet.name}!${address}` : `'${sheet.name}'!${address}`;
}

/** Layout key for a cell: "Sheet name!A1". */
const key = (sheet: ExcelJS.Worksheet, address: string): string => `${sheet.name}!${address}`;

function newSheet(workbook: ExcelJS.Workbook, name: (typeof SHEET_NAMES)[number], title: string, widths: number[]) {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = widths.map((width) => ({ width }));
  const banner = sheet.getCell("A1");
  banner.value = BANNER;
  banner.font = { bold: true, italic: true };
  banner.fill = BANNER_FILL;
  const heading = sheet.getCell("A2");
  heading.value = title;
  heading.font = { bold: true, size: 13 };
  return sheet;
}

function header(sheet: ExcelJS.Worksheet, row: number, labels: string[]): void {
  labels.forEach((label, i) => {
    const cell = sheet.getCell(row, i + 1);
    cell.value = label;
    cell.font = { bold: true };
    cell.fill = HEADER_FILL;
  });
}

function formula(sheet: ExcelJS.Worksheet, address: string, text: string, result: number, numFmt: string): void {
  const cell = sheet.getCell(address);
  cell.value = { formula: text, result };
  cell.numFmt = numFmt;
}

function input(sheet: ExcelJS.Worksheet, row: number, label: string, value: number, numFmt: string, unit = ""): string {
  sheet.getCell(row, 1).value = label;
  const cell = sheet.getCell(row, 2);
  cell.value = value;
  cell.numFmt = numFmt;
  cell.font = INPUT_FONT;
  if (unit) sheet.getCell(row, 3).value = unit;
  return cell.address;
}

const freeze = (sheet: ExcelJS.Worksheet, ySplit: number, xSplit = 0): void => {
  sheet.views = [{ state: "frozen", ySplit, xSplit }];
};

const colLetter = (col: number): string => String.fromCharCode(64 + col);

/**
 * Build the workbook in memory.
 * @param inputs the synthetic inputs; EXAMPLE_CRISPS by default
 * @returns the workbook and the cell keys of its compared outputs
 */
export function buildWorkbook(inputs: ExampleCrispsInputs = EXAMPLE_CRISPS): {
  workbook: ExcelJS.Workbook;
  layout: WorkbookLayout;
} {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Example Crisps synthetic model";
  workbook.lastModifiedBy = "Example Crisps synthetic model";
  workbook.title = "Example Crisps Co. synthetic model";
  workbook.subject = "Synthetic convertible-note diligence example for a fictional company";
  workbook.description = "Every number is invented. Example Crisps Co. is a fictional company.";
  workbook.keywords = "synthetic, example, fictional";
  workbook.created = FIXED_DATE;
  workbook.modified = FIXED_DATE;
  workbook.calcProperties.fullCalcOnLoad = true;

  const note = noteAtCap(inputs);
  const exitOwnership = ownershipAtExit(inputs);
  const scenarios = inputs.revenueScenarios;
  const multiples = inputs.exitMultiples;

  // README ---------------------------------------------------------------------------------------
  const readme = newSheet(workbook, "README", "Example Crisps Co.: synthetic diligence model", [120]);
  const readmeLines: [string, boolean][] = [
    ["Every number in this workbook is invented. Example Crisps Co. is a fictional company, and this is not a real model.", false],
    ["Inputs are on Assumptions, in blue. Every calculated number is a live formula. Money is in US dollars.", false],
    ["", false],
    ["How the platform works", true],
    ...METHOD_SENTENCES.map((s): [string, boolean] => [s, false]),
    ["", false],
    ["Sheets", true],
    ["Assumptions: every input, in one place.", false],
    ["Cap table & note: the convertible note's accrued principal, conversion pre-money, discount breakeven and ownership.", false],
    ["VC method: exit value and investor proceeds across revenue scenarios and exit multiples.", false],
    [`IRR sensitivity: IRR for ${IRR_HORIZONS_YEARS.join("- and ")}-year exits, as (proceeds ÷ principal)^(1 ÷ years) − 1.`, false],
    ["Comps: invented peer multiples (Peer A to Peer E), with the median applied to an illustrative revenue base.", false],
    ["DCF: illustrative five-year free cash flow, VC-adjusted discount rate and terminal growth.", false],
    ["Revenue quality: shipments against scanner sell-through, and the gross-to-net bridge.", false],
  ];
  readmeLines.forEach(([text, bold], i) => {
    if (text === "") return;
    const cell = readme.getCell(4 + i, 1);
    cell.value = text;
    cell.alignment = { wrapText: true, vertical: "top" };
    if (bold) {
      cell.font = { bold: true };
      cell.fill = HEADER_FILL;
    }
  });

  // Assumptions ----------------------------------------------------------------------------------
  const asm = newSheet(workbook, "Assumptions", "Assumptions (inputs)", [52, 16, 30]);
  header(asm, 4, ["Input", "Value", "Unit"]);
  freeze(asm, 4);
  let row = 5;
  const named: [string, string][] = [];
  const nameInput = (name: string, label: string, value: number, numFmt: string, unit: string) => {
    named.push([name, input(asm, row++, label, value, numFmt, unit)]);
  };
  nameInput("Principal", "Note principal", dollars(inputs.note.principalCents), FMT.money, "US dollars");
  nameInput("Cap", "Valuation cap (pre-money)", dollars(inputs.note.capPreMoneyCents), FMT.money, "US dollars");
  nameInput("Discount", "Discount to the next-round price", inputs.note.discountPct, FMT.pct, "fraction");
  nameInput("PIK", "PIK interest, compounded annually", inputs.note.pikRatePct, FMT.pct, "fraction a year");
  nameInput("Term", "Years to conversion", inputs.note.termYears, FMT.years, "years");
  nameInput("NextPreMoney", "Next priced round pre-money", dollars(inputs.nextRoundPreMoneyCents), FMT.money, "US dollars");
  nameInput("FutureDilution", "Dilution from future rounds before exit", inputs.futureDilutionPct, FMT.pct, "fraction");
  for (const [name, address] of named) {
    workbook.definedNames.add(`${asm.name}!$${address.replace(/([A-Z]+)(\d+)/, "$1$$$2")}`, name);
  }

  row += 1;
  header(asm, row++, ["Revenue scenario", "Exit revenue", "Unit"]);
  const scenarioRevenue = scenarios.map((s) => input(asm, row++, s.name, dollars(s.exitRevenueCents), FMT.money, "US dollars"));
  row += 1;
  header(asm, row++, ["Exit multiple (EV ÷ revenue)", "Multiple", ""]);
  const multipleCells = multiples.map((m, i) => input(asm, row++, `Exit multiple ${i + 1}`, m, FMT.multiple));
  row += 1;
  header(asm, row++, ["IRR horizon", "Years", ""]);
  const horizonCells = IRR_HORIZONS_YEARS.map((y, i) => input(asm, row++, `Exit horizon ${i + 1}`, y, FMT.years, "years"));
  row += 1;
  header(asm, row++, ["Comparable peer (invented)", "EV ÷ revenue", ""]);
  const peerCells = inputs.comps.peers.map((p) => input(asm, row++, p.name, p.evToRevenue, FMT.multiple));
  const revenueBaseCell = input(asm, row++, "Revenue base (illustrative forward twelve-month net revenue)", dollars(inputs.comps.revenueBaseCents), FMT.money, "US dollars");
  row += 1;
  header(asm, row++, ["DCF input (illustrative)", "Value", "Unit"]);
  const fcfCells = inputs.dcf.freeCashFlowCents.map((c, i) => input(asm, row++, `Free cash flow, Year ${i + 1}`, dollars(c), FMT.money, "US dollars"));
  const rateCell = input(asm, row++, "VC-adjusted discount rate", inputs.dcf.discountRatePct, FMT.pct, "fraction a year");
  const growthCell = input(asm, row++, "Terminal growth after Year 5", inputs.dcf.terminalGrowthPct, FMT.pct, "fraction a year");
  row += 1;
  header(asm, row++, ["Month", "Shipments", "Scanner sales"]);
  const monthCells = inputs.shipmentsByMonth.map((m) => {
    const shipments = input(asm, row, m.month, dollars(m.shipmentsCents), FMT.money);
    const scanner = asm.getCell(row, 3);
    scanner.value = dollars(m.scannerCents);
    scanner.numFmt = FMT.money;
    scanner.font = INPUT_FONT;
    row += 1;
    return { month: m.month, shipments, scanner: scanner.address };
  });
  row += 1;
  header(asm, row++, ["Gross-to-net, Months 1–9", "Amount", "Unit"]);
  const grossCell = input(asm, row++, "Gross sales at shipment", dollars(inputs.grossToNet.grossCents), FMT.money, "US dollars");
  const deductionCells = inputs.grossToNet.lines.map((l) => ({
    label: l.label,
    cents: l.cents,
    address: input(asm, row++, l.label, dollars(l.cents), FMT.money, "US dollars"),
  }));

  // Cap table & note ------------------------------------------------------------------------------
  const cap = newSheet(workbook, "Cap table & note", "Convertible note at the next priced round", [56, 18, 14]);
  header(cap, 4, ["Item", "Value", ""]);
  freeze(cap, 4);
  cap.getCell("A5").value = "Note principal";
  formula(cap, "B5", "Principal", dollars(inputs.note.principalCents), FMT.money);
  cap.getCell("A6").value = "Accrued principal at conversion (principal × (1 + PIK)^years)";
  formula(cap, "B6", "ROUND(Principal*100*(1+PIK)^Term,0)/100", dollars(note.accruedPrincipalCents), FMT.money);
  const discountedCents = Math.round(inputs.nextRoundPreMoneyCents * (1 - inputs.note.discountPct));
  cap.getCell("A7").value = "Discounted next-round pre-money (next round × (1 − discount))";
  formula(cap, "B7", "ROUND(NextPreMoney*100*(1-Discount),0)/100", dollars(discountedCents), FMT.money);
  cap.getCell("A8").value = "Conversion pre-money (lower of the cap and the discounted price)";
  formula(cap, "B8", "MIN(Cap,B7)", dollars(note.conversionPreMoneyCents), FMT.money);
  cap.getCell("A9").value = "Discount breakeven pre-money (cap ÷ (1 − discount))";
  formula(cap, "B9", "ROUND(Cap*100/(1-Discount),0)/100", dollars(note.discountBreakevenPreMoneyCents), FMT.money);
  cap.getCell("A10").value = "Discounted price less the cap (above zero: the cap binds)";
  formula(cap, "B10", "B7-Cap", dollars(discountedCents - inputs.note.capPreMoneyCents), FMT.money);

  header(cap, 12, ["Cap table at conversion (before new-round money)", "Value", "Ownership"]);
  const postCents = note.conversionPreMoneyCents + note.accruedPrincipalCents;
  cap.getCell("A13").value = "Existing shareholders (conversion pre-money)";
  formula(cap, "B13", "B8", dollars(note.conversionPreMoneyCents), FMT.money);
  formula(cap, "C13", "B13/B15", note.conversionPreMoneyCents / postCents, FMT.pct);
  cap.getCell("A14").value = "Noteholders (accrued principal)";
  formula(cap, "B14", "B6", dollars(note.accruedPrincipalCents), FMT.money);
  formula(cap, "C14", "B14/B15", note.ownershipPct, FMT.pct);
  cap.getCell("A15").value = "Post-conversion value (before new-round money)";
  formula(cap, "B15", "B13+B14", dollars(postCents), FMT.money);
  formula(cap, "C15", "C13+C14", note.conversionPreMoneyCents / postCents + note.ownershipPct, FMT.pct);

  header(cap, 17, ["Ownership", "Value", ""]);
  cap.getCell("A18").value = "Noteholder ownership at conversion (before new-round money)";
  formula(cap, "B18", "C14", note.ownershipPct, FMT.pct);
  cap.getCell("A19").value = "Dilution from future rounds";
  formula(cap, "B19", "FutureDilution", inputs.futureDilutionPct, FMT.pct);
  cap.getCell("A20").value = "Noteholder ownership at exit (at conversion × (1 − dilution))";
  formula(cap, "B20", "B18*(1-FutureDilution)", exitOwnership, FMT.pct);
  const ownershipAtExitRef = ref(cap, "$B$20");

  // VC method -------------------------------------------------------------------------------------
  const vc = newSheet(workbook, "VC method", "VC method: exit value and investor proceeds", [34, 16, 16, 16, 16, 16]);
  const firstMultipleCol = 3;
  const scenarioTable = (top: number, title: string) => {
    header(vc, top, [title, "Exit revenue", ...multiples.map(() => "")]);
    multiples.forEach((m, j) => formula(vc, `${colLetter(firstMultipleCol + j)}${top}`, ref(asm, multipleCells[j]), m, FMT.multiple));
    scenarios.forEach((s, i) => {
      const r = top + 1 + i;
      vc.getCell(r, 1).value = s.name;
      formula(vc, `B${r}`, ref(asm, scenarioRevenue[i]), dollars(s.exitRevenueCents), FMT.money);
    });
  };
  freeze(vc, 4, 1);
  scenarioTable(4, "Exit enterprise value");
  scenarios.forEach((s, i) =>
    multiples.forEach((m, j) => {
      const col = colLetter(firstMultipleCol + j);
      formula(vc, `${col}${5 + i}`, `$B${5 + i}*${col}$4`, dollars(s.exitRevenueCents) * m, FMT.money);
    }),
  );
  const irr3 = irrTable(inputs, IRR_HORIZONS_YEARS[0]);
  const proceedsTop = 5 + scenarios.length + 1;
  scenarioTable(proceedsTop, "Investor proceeds (ownership at exit × value)");
  const proceeds: string[][] = scenarios.map((_, i) =>
    multiples.map((_m, j) => {
      const col = colLetter(firstMultipleCol + j);
      const r = proceedsTop + 1 + i;
      // ownership × (revenue in cents) × multiple: the TypeScript's multiplication order.
      formula(vc, `${col}${r}`, `ROUND(${ownershipAtExitRef}*($B${r}*100)*${col}$${proceedsTop},0)/100`, dollars(irr3[i].byMultiple[j].proceedsCents), FMT.money);
      return `${col}${r}`;
    }),
  );
  const moicTop = proceedsTop + scenarios.length + 2;
  scenarioTable(moicTop, "Money multiple (proceeds ÷ principal)");
  scenarios.forEach((_, i) =>
    multiples.forEach((_m, j) => {
      const col = colLetter(firstMultipleCol + j);
      formula(vc, `${col}${moicTop + 1 + i}`, `${proceeds[i][j]}/Principal`, irr3[i].byMultiple[j].proceedsCents / inputs.note.principalCents, FMT.multiple);
    }),
  );

  // IRR sensitivity -------------------------------------------------------------------------------
  const irrSheet = newSheet(workbook, "IRR sensitivity", "IRR sensitivity: (proceeds ÷ principal)^(1 ÷ years) − 1", [34, 16, 16, 16, 16]);
  freeze(irrSheet, 3, 1);
  const irr: Record<number, string[][]> = {};
  let top = 4;
  IRR_HORIZONS_YEARS.forEach((years, h) => {
    const table = irrTable(inputs, years);
    irrSheet.getCell(top, 1).value = "Exit after (years)";
    formula(irrSheet, `B${top}`, ref(asm, horizonCells[h]), years, FMT.years);
    const headRow = top + 1;
    header(irrSheet, headRow, ["IRR by scenario", ...multiples.map(() => "")]);
    multiples.forEach((m, j) => formula(irrSheet, `${colLetter(2 + j)}${headRow}`, ref(asm, multipleCells[j]), m, FMT.multiple));
    irr[years] = scenarios.map((s, i) => {
      const r = headRow + 1 + i;
      irrSheet.getCell(r, 1).value = s.name;
      return multiples.map((_m, j) => {
        const col = colLetter(2 + j);
        formula(irrSheet, `${col}${r}`, `(${ref(vc, proceeds[i][j])}/Principal)^(1/$B$${top})-1`, table[i].byMultiple[j].irr, FMT.pct);
        return key(irrSheet, `${col}${r}`);
      });
    });
    top = headRow + scenarios.length + 2;
  });

  // Comps -----------------------------------------------------------------------------------------
  const comps = compsImpliedValue(inputs);
  const compsSheet = newSheet(workbook, "Comps", "Comps: invented peers, illustrative only", [52, 18]);
  header(compsSheet, 4, ["Peer", "EV ÷ revenue"]);
  freeze(compsSheet, 4);
  inputs.comps.peers.forEach((p, i) => {
    compsSheet.getCell(5 + i, 1).value = p.name;
    formula(compsSheet, `B${5 + i}`, ref(asm, peerCells[i]), p.evToRevenue, FMT.multiple);
  });
  const lastPeer = 4 + inputs.comps.peers.length;
  const medianRow = lastPeer + 1;
  compsSheet.getCell(medianRow, 1).value = "Median multiple";
  formula(compsSheet, `B${medianRow}`, `MEDIAN(B5:B${lastPeer})`, comps.medianMultiple, FMT.multiple);
  compsSheet.getCell(medianRow + 1, 1).value = "Revenue base (illustrative forward twelve-month net revenue)";
  formula(compsSheet, `B${medianRow + 1}`, ref(asm, revenueBaseCell), dollars(inputs.comps.revenueBaseCents), FMT.money);
  compsSheet.getCell(medianRow + 2, 1).value = "Implied enterprise value (median × revenue base)";
  formula(compsSheet, `B${medianRow + 2}`, `ROUND(B${medianRow}*(B${medianRow + 1}*100),0)/100`, dollars(comps.impliedValueCents), FMT.money);

  // DCF -------------------------------------------------------------------------------------------
  const dcf = dcfValue(inputs);
  const dcfSheet = newSheet(workbook, "DCF", "DCF: illustrative five-year free cash flow", [44, 18, 18]);
  header(dcfSheet, 4, ["Year", "Free cash flow", "Present value"]);
  freeze(dcfSheet, 4);
  const yearsRows = inputs.dcf.freeCashFlowCents.length;
  const rateRow = 5 + yearsRows + 1;
  const dcfPresentValues = inputs.dcf.freeCashFlowCents.map((c, i) => {
    const r = 5 + i;
    const yearCell = dcfSheet.getCell(`A${r}`);
    yearCell.value = i + 1;
    yearCell.alignment = { horizontal: "left" };
    formula(dcfSheet, `B${r}`, ref(asm, fcfCells[i]), dollars(c), FMT.money);
    formula(dcfSheet, `C${r}`, `B${r}/(1+$B$${rateRow})^A${r}`, dollars(dcf.presentValuesCents[i]), FMT.money);
    return key(dcfSheet, `C${r}`);
  });
  const lastYearRow = 4 + yearsRows;
  dcfSheet.getCell(rateRow, 1).value = "VC-adjusted discount rate (illustrative)";
  formula(dcfSheet, `B${rateRow}`, ref(asm, rateCell), inputs.dcf.discountRatePct, FMT.pct);
  dcfSheet.getCell(rateRow + 1, 1).value = "Terminal growth (illustrative)";
  formula(dcfSheet, `B${rateRow + 1}`, ref(asm, growthCell), inputs.dcf.terminalGrowthPct, FMT.pct);
  dcfSheet.getCell(rateRow + 2, 1).value = `Terminal value at Year ${yearsRows}`;
  formula(dcfSheet, `B${rateRow + 2}`, `B${lastYearRow}*(1+B${rateRow + 1})/(B${rateRow}-B${rateRow + 1})`, dollars(dcf.terminalValueCents), FMT.money);
  dcfSheet.getCell(rateRow + 3, 1).value = "Present value of the terminal value";
  formula(dcfSheet, `B${rateRow + 3}`, `B${rateRow + 2}/(1+B${rateRow})^A${lastYearRow}`, dollars(dcf.terminalPresentValueCents), FMT.money);
  dcfSheet.getCell(rateRow + 4, 1).value = "Enterprise value (PV of Years 1–5 plus terminal value)";
  formula(dcfSheet, `B${rateRow + 4}`, `ROUND((SUM(C5:C${lastYearRow})+B${rateRow + 3})*100,0)/100`, dollars(dcf.enterpriseValueCents), FMT.money);

  // Revenue quality -------------------------------------------------------------------------------
  const bridge = grossToNetBridge(inputs);
  const ratios = sellThrough(inputs);
  const rq = newSheet(workbook, "Revenue quality", "Revenue quality: sell-through and gross-to-net", [44, 16, 16, 16]);
  header(rq, 4, ["Month", "Shipments", "Scanner sales", "Sell-through"]);
  freeze(rq, 4);
  const sellThroughKeys = monthCells.map((m, i) => {
    const r = 5 + i;
    rq.getCell(r, 1).value = m.month;
    const month = inputs.shipmentsByMonth[i];
    formula(rq, `B${r}`, ref(asm, m.shipments), dollars(month.shipmentsCents), FMT.money);
    formula(rq, `C${r}`, ref(asm, m.scanner), dollars(month.scannerCents), FMT.money);
    formula(rq, `D${r}`, `C${r}/B${r}`, ratios[i].ratio, FMT.pct);
    return key(rq, `D${r}`);
  });
  const lastMonth = 4 + monthCells.length;
  const totalRow = lastMonth + 1;
  const shippedCents = inputs.shipmentsByMonth.reduce((sum, m) => sum + m.shipmentsCents, 0);
  const scannedCents = inputs.shipmentsByMonth.reduce((sum, m) => sum + m.scannerCents, 0);
  rq.getCell(totalRow, 1).value = "Total";
  rq.getCell(totalRow, 1).font = { bold: true };
  formula(rq, `B${totalRow}`, `SUM(B5:B${lastMonth})`, dollars(shippedCents), FMT.money);
  formula(rq, `C${totalRow}`, `SUM(C5:C${lastMonth})`, dollars(scannedCents), FMT.money);
  formula(rq, `D${totalRow}`, `C${totalRow}/B${totalRow}`, scannedCents / shippedCents, FMT.pct);

  const bridgeTop = totalRow + 2;
  header(rq, bridgeTop, ["Gross-to-net bridge, Months 1–9", "Amount", "% of gross", ""]);
  const grossRow = bridgeTop + 1;
  rq.getCell(grossRow, 1).value = "Gross sales at shipment";
  formula(rq, `B${grossRow}`, ref(asm, grossCell), dollars(inputs.grossToNet.grossCents), FMT.money);
  formula(rq, `C${grossRow}`, `B${grossRow}/B${grossRow}`, 1, FMT.pct);
  deductionCells.forEach((d, i) => {
    const r = grossRow + 1 + i;
    rq.getCell(r, 1).value = `Less: ${d.label}`;
    formula(rq, `B${r}`, ref(asm, d.address), dollars(d.cents), FMT.money);
    formula(rq, `C${r}`, `B${r}/$B$${grossRow}`, d.cents / inputs.grossToNet.grossCents, FMT.pct);
  });
  const lastDeduction = grossRow + deductionCells.length;
  const deductionsCents = inputs.grossToNet.grossCents - bridge.netCents;
  const deductionsRow = lastDeduction + 1;
  rq.getCell(deductionsRow, 1).value = "Total deductions";
  formula(rq, `B${deductionsRow}`, `SUM(B${grossRow + 1}:B${lastDeduction})`, dollars(deductionsCents), FMT.money);
  formula(rq, `C${deductionsRow}`, `B${deductionsRow}/$B$${grossRow}`, deductionsCents / inputs.grossToNet.grossCents, FMT.pct);
  const netRow = deductionsRow + 1;
  rq.getCell(netRow, 1).value = "Net revenue";
  rq.getCell(netRow, 1).font = { bold: true };
  formula(rq, `B${netRow}`, `B${grossRow}-B${deductionsRow}`, dollars(bridge.netCents), FMT.money);
  formula(rq, `C${netRow}`, `B${netRow}/B${grossRow}`, bridge.netPctOfGross, FMT.pct);
  // A ratio, not a difference: exceljs drops a cached result of 0, which preview apps then show blank.
  rq.getCell(netRow + 2, 1).value = "Check: gross sales ÷ total shipments (100% when they agree)";
  formula(rq, `B${netRow + 2}`, `B${grossRow}/B${totalRow}`, inputs.grossToNet.grossCents / shippedCents, FMT.pct);

  return {
    workbook,
    layout: {
      accruedPrincipal: key(cap, "B6"),
      conversionPreMoney: key(cap, "B8"),
      discountBreakeven: key(cap, "B9"),
      ownership: key(cap, "C14"),
      ownershipAtExit: key(cap, "B20"),
      proceeds: proceeds.map((r) => r.map((address) => key(vc, address))),
      irr,
      sellThrough: sellThroughKeys,
      netRevenue: key(rq, `B${netRow}`),
      netPctOfGross: key(rq, `C${netRow}`),
      compsMedian: key(compsSheet, `B${medianRow}`),
      compsImpliedValue: key(compsSheet, `B${medianRow + 2}`),
      dcfPresentValues,
      dcfTerminalPresentValue: key(dcfSheet, `B${rateRow + 3}`),
      dcfEnterpriseValue: key(dcfSheet, `B${rateRow + 4}`),
    },
  };
}

// exceljs always writes docProps/app.xml claiming Application "Microsoft Excel" and an Excel
// AppVersion. Neither is true of this file, so both are replaced or removed after writing.
const EXCEL_APPLICATION = "<Application>Microsoft Excel</Application>";
const EXCEL_APP_VERSION = /<AppVersion>[^<]*<\/AppVersion>/;
export const APPLICATION_NAME = "Example Crisps synthetic model generator";

/**
 * The finished .xlsx bytes: the exceljs output with truthful app properties and fixed zip entry dates.
 * @throws Error when exceljs's app.xml no longer has the expected Application or AppVersion element,
 *   so a library change cannot silently reintroduce the false claim.
 */
export async function buildWorkbookBuffer(inputs: ExampleCrispsInputs = EXAMPLE_CRISPS): Promise<Buffer> {
  const raw = await buildWorkbook(inputs).workbook.xlsx.writeBuffer();
  const zip = await JSZip.loadAsync(raw as ArrayBuffer);
  const appFile = zip.file("docProps/app.xml");
  if (!appFile) throw new Error("exceljs wrote no docProps/app.xml");
  const app = await appFile.async("string");
  if (!app.includes(EXCEL_APPLICATION) || !EXCEL_APP_VERSION.test(app)) {
    throw new Error("docProps/app.xml changed shape; update the provenance rewrite");
  }
  zip.file("docProps/app.xml", app.replace(EXCEL_APPLICATION, `<Application>${APPLICATION_NAME}</Application>`).replace(EXCEL_APP_VERSION, ""));
  for (const file of Object.values(zip.files)) file.date = FIXED_DATE;
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/** Build the workbook and write it to `path`. */
export async function writeWorkbook(path: string = WORKBOOK_PATH): Promise<void> {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, await buildWorkbookBuffer());
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await writeWorkbook();
  console.log(`Wrote ${WORKBOOK_PATH}`);
}
