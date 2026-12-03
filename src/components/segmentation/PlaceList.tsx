import { useId } from "react";
import { STATE_LIST } from "../../data/segmentation/states";
import type { MeasureId } from "../../lib/segmentation/metrics";
import { children, type Place } from "../../lib/segmentation/places";
import type { ColumnId, Row } from "../../lib/segmentation/queries";
import { crumbName } from "./Breadcrumb";
import { cellValue, formatCell } from "./format";

interface Props {
  /** The current place; the list offers its children. */
  place: Place;
  /** placeRows for the current query: one row per child, ids as in childRowId. */
  rows: readonly Row[];
  /** The column that shades the map; the list shows the same value. */
  column: ColumnId;
  measure: MeasureId;
  /** Called with the chosen child place. */
  onSelect: (place: Place) => void;
}

/**
 * The id placeRows gives a child place's row: the state code, the ZIP3 or the county FIPS.
 * @param child A state, ZIP3 or county place.
 * @returns The row id.
 */
export function childRowId(child: Place): string {
  switch (child.level) {
    case "us":
      return "us";
    case "state":
      return child.st;
    case "zip3":
      return child.zip3;
    case "county":
      return child.county;
  }
}

const STATE_NAMES = new Map(STATE_LIST.map((s) => [s.st, s.name]));

function listTitle(place: Place): string {
  switch (place.level) {
    case "us":
      return "States";
    case "state":
      return `ZIP3 areas in ${STATE_NAMES.get(place.st) ?? place.st}`;
    case "zip3":
      return `Counties in ZIP3 ${place.zip3} (the part inside it)`;
    case "county":
      return "";
  }
}

/**
 * The keyboard and screen-reader path through the map: one button per child place with the value the
 * map shades it by. Native buttons, so Enter and Space choose a place.
 */
export default function PlaceList({ place, rows, column, measure, onSelect }: Props): JSX.Element | null {
  const titleId = useId();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const items = children(place);
  if (items.length === 0) return null;
  return (
    <div className="space-y-1">
      <p id={titleId} className="text-xs font-medium text-slate-700">
        {listTitle(place)}
      </p>
      <ul aria-labelledby={titleId} className="max-h-80 divide-y divide-slate-100 overflow-auto rounded border border-slate-200 print:max-h-none print:overflow-visible">
        {items.map((child) => {
          const id = childRowId(child);
          const value = cellValue(byId.get(id), column);
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onSelect(child)}
                className="flex w-full items-baseline justify-between gap-3 px-2 py-1 text-left text-sm hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-700"
              >
                <span className="min-w-0 truncate text-slate-900">{crumbName(child)}</span>
                <span className="shrink-0 font-mono text-xs text-slate-700">
                  {value === null ? "no data" : formatCell(value, column, measure)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
