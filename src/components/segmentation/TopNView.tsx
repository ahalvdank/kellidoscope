// The Top / Bottom N tab: customers or industries of the current place ranked by the selected column.
// Rows whose ranked value is n/a never appear, so fewer than N may be shown; the count line says so.
import { useMemo, useState } from "react";
import { INDUSTRIES } from "../../data/segmentation/industries";
import { CAPTION_PHRASES, MEASURE_LABELS, pickRanked, rankedRows, series } from "../../lib/segmentation/queries";
import { placeName, type Place } from "../../lib/segmentation/places";
import type { View } from "../../lib/segmentation/view";
import Breadcrumb from "./Breadcrumb";
import { HEADING_CLASS, useFocusRescue, type ViewPanelProps } from "./GeographyView";
import { SYNTHETIC_COMPANIES } from "./IndustriesView";
import IndustryTable from "./IndustryTable";
import { TrendPanel } from "./Sparkline";

const TOGGLE =
  "rounded border border-slate-300 px-2 py-1 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700";

/** A row of mutually exclusive buttons; the chosen one is pressed. */
function Toggle<T extends string | number>(props: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}): JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-slate-700">{props.label}</span>
      <div role="group" aria-label={props.label} className="flex gap-1">
        {props.options.map((o) => {
          const pressed = o.value === props.value;
          return (
            <button
              key={String(o.value)}
              type="button"
              aria-pressed={pressed}
              onClick={() => props.onChange(o.value)}
              className={`${TOGGLE} ${pressed ? "bg-green-800 text-white" : "bg-white text-slate-800"}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * What is ranked: "customers", "Manufacturing customers" (customer rankings follow the industry filter,
 * so it is named) or "industries" (the filter does not apply).
 */
export function rankKind(view: Pick<View, "topKind" | "industry">): string {
  const industry = view.topKind === "customers" ? INDUSTRIES.find((i) => i.id === view.industry) : undefined;
  return industry ? `${industry.name} ${view.topKind}` : view.topKind;
}

/** "Top 10 customers", "Top 10 Manufacturing customers", "Bottom 5 industries". */
export function rankTitle(view: Pick<View, "topDir" | "topCount" | "topKind" | "industry">): string {
  return `${view.topDir === "top" ? "Top" : "Bottom"} ${view.topCount} ${rankKind(view)}`;
}

/** What the ranking is by: "revenue", "percent change from prior year in revenue". */
export function rankSubject(view: Pick<View, "column" | "measure">): string {
  const measure = MEASURE_LABELS[view.measure].toLowerCase();
  return view.column === "value" ? measure : `${CAPTION_PHRASES[view.column]} in ${measure}`;
}

/** Ranked customers or industries of the current place, with the toggles that choose them. */
export default function TopNView(props: ViewPanelProps): JSX.Element {
  const { view, query, act, headingRef } = props;
  useFocusRescue(props);
  const { place, measure, column, period, topKind, topDir, topCount } = view;
  const [active, setActive] = useState<string | null>(null);
  // Reading every company is the slow part; End and How many only re-sort what it found.
  const candidates = useMemo(() => rankedRows(query, topKind, column), [query, topKind, column]);
  const rows = useMemo(() => pickRanked(candidates, column, topDir, topCount), [candidates, column, topDir, topCount]);
  const activeRow = rows.find((r) => r.id === active) ?? null;
  const points = useMemo(() => {
    if (activeRow === null) return null;
    return series(query, topKind === "customers" ? { company: activeRow.id } : { industry: activeRow.id });
  }, [activeRow?.id, topKind, query.place, query.measure]);

  const name = placeName(place);
  const subject = rankSubject(view);
  const select = (next: Place): void => act({ type: "place", place: next });
  const kind = rankKind(view);
  const count =
    rows.length === topCount
      ? `${rows.length} ${kind} shown.`
      : rows.length === 0
        ? `No ${kind} in ${name} have a value for ${subject} in ${period}.`
        : `Only ${rows.length} ${kind} in ${name} have a value for ${subject} in ${period}.`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-4">
        <Toggle
          label="Rank"
          value={topKind}
          options={[
            { value: "customers", label: "Customers" },
            { value: "industries", label: "Industries" },
          ]}
          onChange={(v) => act({ type: "topKind", topKind: v })}
        />
        <Toggle
          label="End"
          value={topDir}
          options={[
            { value: "top", label: "Top" },
            { value: "bottom", label: "Bottom" },
          ]}
          onChange={(v) => act({ type: "topDir", topDir: v })}
        />
        <Toggle
          label="How many"
          value={topCount}
          options={[5, 10, 20].map((n) => ({ value: n as 5 | 10 | 20, label: String(n) }))}
          onChange={(v) => act({ type: "topCount", topCount: v })}
        />
      </div>
      {place.level !== "us" && (
        <div className="flex flex-wrap items-center gap-3">
          <Breadcrumb place={place} onSelect={select} />
          <button
            type="button"
            onClick={() => select({ level: "us" })}
            className={`${TOGGLE} bg-white text-slate-800 hover:bg-slate-50`}
          >
            Whole US
          </button>
        </div>
      )}
      <h3 ref={headingRef} tabIndex={-1} className={HEADING_CLASS}>
        {rankTitle(view)} by {subject} in {name}
      </h3>
      {topKind === "customers" && <p className="text-xs font-medium text-slate-800">{SYNTHETIC_COMPANIES}</p>}
      <p data-testid="topn-count" className="text-xs text-slate-700">
        {count}
      </p>
      {rows.length > 0 && (
        <>
          <TrendPanel
            name={activeRow?.name ?? null}
            measureLower={MEASURE_LABELS[measure].toLowerCase()}
            points={points}
            prompt={`Hover over or focus ${topKind === "customers" ? "a customer" : "an industry"} to see its trend.`}
          />
          <IndustryTable
            rows={rows}
            measure={measure}
            column={column}
            sortDir={topDir === "top" ? "desc" : "asc"}
            nameHeader={topKind === "customers" ? "Customer" : "Industry"}
            caption={`${rankTitle(view)} by ${subject} in ${name}, ${period}`}
            // The selected column's header switches between Top and Bottom; another header ranks by it.
            onSort={(c) =>
              c === column ? act({ type: "topDir", topDir: topDir === "top" ? "bottom" : "top" }) : act({ type: "column", column: c })
            }
            onActivateRow={setActive}
            activeRowId={active}
            ranked
          />
        </>
      )}
    </div>
  );
}
