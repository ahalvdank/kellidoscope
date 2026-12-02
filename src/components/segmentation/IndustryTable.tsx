import { COLUMN_LABELS, MEASURE_LABELS, type ColumnId, type DashboardState } from "../../lib/segmentation/dashboard";
import { formatCell } from "./format";

const COLUMNS: ColumnId[] = ["value", "changePrior", "pctPrior", "changeFive", "cagr"];

interface Props {
  state: DashboardState;
  rows: { id: string; name: string; cells: Record<ColumnId, number | null> }[];
  onSort: (column: ColumnId) => void;
  /** Called when a row is hovered or focused, so the dashboard can show its sparkline. */
  onActivateRow: (industryId: string) => void;
  activeRowId: string | null;
}

/** Header text for a column: the value column is named after the measure. */
export function columnLabel(column: ColumnId, state: DashboardState): string {
  return column === "value" ? MEASURE_LABELS[state.measure] : COLUMN_LABELS[column];
}

function ariaSort(column: ColumnId, state: DashboardState): "ascending" | "descending" | "none" {
  if (column !== state.sortKey) return "none";
  return state.sortDir === "asc" ? "ascending" : "descending";
}

/** The accessible equivalent of the map: one row per industry, every column sortable. */
export default function IndustryTable({ state, rows, onSort, onActivateRow, activeRowId }: Props): JSX.Element {
  return (
    <div data-testid="table-scroll" className="max-w-full overflow-x-auto rounded border border-slate-200">
      <table className="w-full border-collapse text-left text-xs">
        <thead className="bg-slate-50">
          <tr>
            <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium text-slate-700">
              Industry
            </th>
            {COLUMNS.map((column) => {
              const selected = column === state.column;
              return (
                <th key={column} scope="col" aria-sort={ariaSort(column, state)} className="whitespace-nowrap px-1 py-1 text-right">
                  <button
                    type="button"
                    onClick={() => onSort(column)}
                    className={`rounded px-2 py-1 font-medium hover:bg-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 ${
                      selected ? "text-green-800 underline decoration-2 underline-offset-4" : "text-slate-700"
                    }`}
                  >
                    {columnLabel(column, state)}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              tabIndex={0}
              onMouseEnter={() => onActivateRow(row.id)}
              onFocus={() => onActivateRow(row.id)}
              className={`border-t border-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 motion-safe:transition-colors ${
                row.id === activeRowId ? "bg-green-50" : "hover:bg-slate-50"
              }`}
            >
              <th scope="row" className="whitespace-nowrap px-3 py-1.5 font-normal text-slate-900">
                {row.name}
              </th>
              {COLUMNS.map((column) => (
                <td key={column} className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-slate-800">
                  {formatCell(row.cells[column], column, state.measure)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
