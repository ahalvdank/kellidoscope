import type { MeasureId } from "../../lib/segmentation/metrics";
import { COLUMN_LABELS, MEASURE_LABELS, type ColumnId, type Row } from "../../lib/segmentation/queries";
import { cellValue, formatCell } from "./format";

export const COLUMNS: readonly ColumnId[] = ["value", "changePrior", "pctPrior", "changeFive", "cagr"];

interface Props {
  rows: readonly Row[];
  measure: MeasureId;
  /** The selected column: it carries the sort arrow and aria-sort. */
  column: ColumnId;
  /** The order the rows are in, for the arrow and aria-sort ("desc" for Top N, "asc" for Bottom N). */
  sortDir: "asc" | "desc";
  /** Header of the name column, for example "Industry" or "Company". */
  nameHeader: string;
  /** The table's caption, read by screen readers. */
  caption: string;
  onSort: (column: ColumnId) => void;
  /** Called when a row is hovered or focused, so the view can show its trend. */
  onActivateRow: (id: string) => void;
  activeRowId: string | null;
  /** When given, each row's name is a button that opens the row (an industry's companies). */
  onOpenRow?: (id: string) => void;
  /** Show a rank column (Top / Bottom N). */
  ranked?: boolean;
}

/** Header text for a column: the value column is named after the measure. */
export function columnLabel(column: ColumnId, measure: MeasureId): string {
  return column === "value" ? MEASURE_LABELS[measure] : COLUMN_LABELS[column];
}

/**
 * A sortable table of rows (industries, companies, customers) with the five measure columns. Every
 * value goes through cellValue, so a missing or non-finite number shows as "n/a", never NaN.
 */
export default function IndustryTable(props: Props): JSX.Element {
  const { rows, measure, column, sortDir, onSort, onActivateRow, activeRowId, onOpenRow, ranked } = props;
  return (
    <div data-testid="table-scroll" className="max-w-full overflow-x-auto rounded border border-slate-200 print:overflow-visible">
      <table className="w-full border-collapse text-left text-xs">
        <caption className="sr-only">{props.caption}</caption>
        <thead className="bg-slate-50">
          <tr>
            {ranked && (
              <th scope="col" className="whitespace-nowrap px-2 py-2 text-right font-medium text-slate-700">
                Rank
              </th>
            )}
            <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium text-slate-700">
              {props.nameHeader}
            </th>
            {COLUMNS.map((c) => {
              const selected = c === column;
              return (
                <th
                  key={c}
                  scope="col"
                  aria-sort={selected ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                  className="px-0.5 py-1 text-right align-bottom"
                >
                  <button
                    type="button"
                    onClick={() => onSort(c)}
                    className={`whitespace-nowrap rounded px-1.5 py-1 font-medium hover:bg-slate-200 lg:max-w-[7rem] lg:whitespace-normal lg:leading-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 ${
                      selected ? "text-green-800 underline decoration-2 underline-offset-4" : "text-slate-700"
                    }`}
                  >
                    {columnLabel(c, measure)}
                    <span aria-hidden="true" className={`ml-1 inline-block w-2 ${selected ? "" : "text-slate-400"}`}>
                      {selected ? (sortDir === "asc" ? "▲" : "▼") : "↕"}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={row.id}
              data-row-id={row.id}
              // A row with an open button is reached through the button (focus bubbles to the row).
              tabIndex={onOpenRow ? undefined : 0}
              onMouseEnter={() => onActivateRow(row.id)}
              onFocus={() => onActivateRow(row.id)}
              className={`border-t border-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 motion-safe:transition-colors ${
                row.id === activeRowId ? "bg-green-50" : "hover:bg-slate-50"
              }`}
            >
              {ranked && <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-slate-700">{i + 1}</td>}
              <th scope="row" className="whitespace-nowrap px-3 py-1.5 font-normal text-slate-900 lg:min-w-[9rem] lg:whitespace-normal">
                {onOpenRow ? (
                  <button
                    type="button"
                    onClick={() => onOpenRow(row.id)}
                    className="rounded text-left text-green-800 underline underline-offset-2 hover:text-green-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700"
                  >
                    {row.name}
                  </button>
                ) : (
                  row.name
                )}
              </th>
              {COLUMNS.map((c) => (
                <td key={c} className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-slate-800">
                  {formatCell(cellValue(row, c), c, measure)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
