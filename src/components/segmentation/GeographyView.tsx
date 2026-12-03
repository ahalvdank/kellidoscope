// The Geography tab: the drill-down map and its place list on the left, the current place's industry
// table and trend on the right. US → state → ZIP3 → county; the breadcrumb leads back up.
import { useEffect, useMemo, useState, type MutableRefObject, type RefObject } from "react";
import { placeName, type Place } from "../../lib/segmentation/places";
import { MEASURE_LABELS, industryRows, placeRows, series, sortRows, type Query } from "../../lib/segmentation/queries";
import type { View, ViewAction } from "../../lib/segmentation/view";
import Breadcrumb from "./Breadcrumb";
import DrillMap from "./DrillMap";
import IndustryTable from "./IndustryTable";
import PlaceList from "./PlaceList";
import { TrendPanel } from "./Sparkline";
import { useStateGeo } from "./useStateGeo";

export interface ViewPanelProps {
  view: View;
  /** The query for view's place, measure, quarter and industry filter (memoised by the island). */
  query: Query;
  /** Applies a user action; if it removes the focused control, focus moves to the heading. */
  act: (action: ViewAction) => void;
  /** Marks the next update as one that may remove the focused control (for actions outside `act`). */
  armFocus: () => void;
  /** Set by armFocus; cleared once the next commit has been checked. */
  focusArmed: MutableRefObject<boolean>;
  /** The panel's heading, where focus goes when the focused control disappears. */
  headingRef: RefObject<HTMLHeadingElement>;
}

/**
 * After every commit of a panel: if an armed update removed the focused control (a list item, a crumb,
 * Try again, Back), focus the panel's heading, so keyboard users do not fall back to the top of the page.
 * Runs in the panel, not the island, because some such updates (Try again) re-render only the panel.
 */
export function useFocusRescue({ focusArmed, headingRef }: Pick<ViewPanelProps, "focusArmed" | "headingRef">): void {
  useEffect(() => {
    if (!focusArmed.current) return;
    focusArmed.current = false;
    const active = document.activeElement;
    if (active === null || active === document.body || !active.isConnected) headingRef.current?.focus();
  });
}

/** The place as a heading: "United States", "Ohio", "ZIP3 432 in Ohio", "Franklin County, Ohio". */
export function headingName(place: Place): string {
  return place.level === "us" ? "United States" : placeName(place);
}

export const HEADING_CLASS = "text-base font-semibold text-slate-900 focus:outline-none";

/** Map, place list, industry table and trend for the current place. */
export default function GeographyView(props: ViewPanelProps): JSX.Element {
  const { view, query, act, armFocus, headingRef } = props;
  useFocusRescue(props);
  const { place, measure, column, sortDir, period } = view;
  const { geo, status, retry } = useStateGeo(place.level === "us" ? null : place.st);
  const [active, setActive] = useState<string | null>(null);

  // DrillMap's scene and labels are memoised on the identity of `rows`.
  const rows = useMemo(() => placeRows(query), [query]);
  const industries = useMemo(
    () => industryRows({ ...query, industry: null }),
    // The industry filter does not apply to the industry table.
    [query.place, query.measure, query.period],
  );
  const sorted = useMemo(() => sortRows(industries, column, sortDir), [industries, column, sortDir]);
  const activeRow = sorted.find((r) => r.id === active) ?? null;
  const points = useMemo(
    () => (activeRow === null ? null : series(query, { industry: activeRow.id })),
    // A trend does not depend on the quarter or the filter.
    [activeRow?.id, query.place, query.measure],
  );

  const select = (next: Place): void => act({ type: "place", place: next });
  const measureLower = MEASURE_LABELS[measure].toLowerCase();
  const name = headingName(place);

  return (
    <div className="space-y-3">
      {place.level !== "us" && <Breadcrumb place={place} onSelect={select} />}
      <h3 ref={headingRef} tabIndex={-1} className={HEADING_CLASS}>
        {name}
      </h3>
      <div className="flex flex-col gap-6 lg:flex-row">
        <div data-testid="map-panel" className="min-w-0 space-y-3 lg:w-1/3 lg:shrink-0">
          <DrillMap
            place={place}
            geo={geo}
            status={status}
            onRetry={() => {
              armFocus();
              retry();
            }}
            rows={rows}
            column={column}
            measure={measure}
            onSelect={select}
          />
          <PlaceList place={place} rows={rows} column={column} measure={measure} onSelect={select} />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <TrendPanel
            name={activeRow?.name ?? null}
            measureLower={measureLower}
            points={points}
            prompt="Hover over or focus an industry row to see its trend."
          />
          <IndustryTable
            rows={sorted}
            measure={measure}
            column={column}
            sortDir={sortDir}
            nameHeader="Industry"
            caption={`Industries in ${name}: ${measureLower}, ${period}`}
            onSort={(c) => act({ type: "column", column: c })}
            onActivateRow={setActive}
            activeRowId={active}
          />
        </div>
      </div>
    </div>
  );
}
