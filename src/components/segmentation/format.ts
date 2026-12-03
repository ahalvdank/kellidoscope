import type { ColumnId } from "../../lib/segmentation/queries";
import type { MeasureId } from "../../lib/segmentation/metrics";

// Locale is pinned: the island is server-rendered in Node and hydrated in the browser, so a
// browser-default locale would cause a hydration mismatch.
const LOCALE = "en-US";

const MEASURE_FORMATS: Record<MeasureId, Intl.NumberFormatOptions> = {
  linesPerOrder: { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  orders: { maximumFractionDigits: 0 },
  revenue: { style: "currency", currency: "USD", maximumFractionDigits: 0 },
  profit: { style: "currency", currency: "USD", maximumFractionDigits: 0 },
};

const PERCENT: Intl.NumberFormatOptions = { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" };

/**
 * Formats one table or legend value. Nulls (undefined ratios, missing or non-positive bases)
 * render as "n/a".
 * @param value The cell value.
 * @param column Which column it belongs to: changes are signed, rates are percentages.
 * @param measure The measure, which sets the unit of value and change columns.
 * @returns Display text.
 */
export function formatCell(value: number | null, column: ColumnId, measure: MeasureId): string {
  if (value === null) return "n/a";
  // Always one decimal in tables ("+5.0%", not "+5%"), so percentages in a column line up.
  if (column === "pctPrior" || column === "cagr") {
    return new Intl.NumberFormat(LOCALE, { ...PERCENT, minimumFractionDigits: 1 }).format(value);
  }
  const options = MEASURE_FORMATS[measure];
  if (column === "value") return new Intl.NumberFormat(LOCALE, options).format(value);
  return new Intl.NumberFormat(LOCALE, { ...options, signDisplay: "exceptZero" }).format(value);
}

/**
 * Short form of a value for a label drawn on a map shape: "$1.2M", "4.5K", "+3%". Same units and signs
 * as formatCell, fewer digits; the shape's title and the place list carry the full value.
 * @param value The value (callers do not label nulls).
 * @param column Which column it belongs to.
 * @param measure The measure, which sets the unit.
 * @returns Display text.
 */
export function formatCompact(value: number, column: ColumnId, measure: MeasureId): string {
  const sign: Intl.NumberFormatOptions = column === "value" ? {} : { signDisplay: "exceptZero" };
  if (column === "pctPrior" || column === "cagr") {
    return new Intl.NumberFormat(LOCALE, { ...PERCENT, maximumFractionDigits: 0 }).format(value);
  }
  if (measure === "linesPerOrder") return new Intl.NumberFormat(LOCALE, { ...MEASURE_FORMATS.linesPerOrder, ...sign }).format(value);
  // Abbreviated money keeps one decimal ("$4.0M", never "$4M"), so a synthetic label never reads like a
  // round deal figure; the rendered-copy check bans those on the page.
  const money: Intl.NumberFormatOptions =
    measure === "orders"
      ? {}
      : { style: "currency", currency: "USD", minimumFractionDigits: Math.abs(value) >= 999.5 ? 1 : 0 };
  return new Intl.NumberFormat(LOCALE, { ...money, notation: "compact", maximumFractionDigits: 1, ...sign }).format(value);
}

/**
 * The one place a row's cell becomes a shown value: missing rows and non-finite numbers are "no data".
 * Map fills, titles, labels and the place list all read values through this.
 * @param row The row, or undefined when the place has none.
 * @param column The column to read.
 * @returns A finite number, or null.
 */
export function cellValue(row: { cells: Record<ColumnId, number | null> } | undefined, column: ColumnId): number | null {
  const v = row?.cells[column] ?? null;
  return v !== null && Number.isFinite(v) ? v : null;
}
