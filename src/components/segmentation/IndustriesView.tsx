// The Industries tab: the industry table for the current place; choosing an industry lists its
// companies there, with the same columns and a trend for the hovered or focused company.
import { useMemo, useState } from "react";
import { INDUSTRIES } from "../../data/segmentation/industries";
import { MEASURE_LABELS, companyRows, industryRows, series, sortRows } from "../../lib/segmentation/queries";
import { placeName, type Place } from "../../lib/segmentation/places";
import Breadcrumb from "./Breadcrumb";
import { HEADING_CLASS, useFocusRescue, type ViewPanelProps } from "./GeographyView";
import IndustryTable from "./IndustryTable";
import { TrendPanel } from "./Sparkline";

/** Shown with every list of companies. */
export const SYNTHETIC_COMPANIES = "Synthetic data. Company names are invented.";

/**
 * At most this many companies are drawn at once (an industry has about 1,500 nationally); the rest
 * are reached by sorting or by choosing a smaller place.
 */
export const COMPANY_LIMIT = 100;

const LINK_BUTTON =
  "rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700";

const numberText = (n: number): string => new Intl.NumberFormat("en-US").format(n);

/** Industry table, or the opened industry's companies, for the current place. */
export default function IndustriesView(props: ViewPanelProps): JSX.Element {
  const { view, query, act, headingRef } = props;
  useFocusRescue(props);
  const { place, measure, column, sortDir, period, openIndustry } = view;
  const [active, setActive] = useState<string | null>(null);
  const measureLower = MEASURE_LABELS[measure].toLowerCase();
  const name = placeName(place);
  const industry = INDUSTRIES.find((i) => i.id === openIndustry) ?? null;

  const rows = useMemo(() => {
    const all = industry === null ? industryRows(query) : companyRows(query, industry.id);
    return sortRows(all, column, sortDir);
    // The industry filter does not apply to either table.
  }, [industry, query.place, query.measure, query.period, column, sortDir]);
  const shown = industry === null ? rows : rows.slice(0, COMPANY_LIMIT);
  const activeRow = shown.find((r) => r.id === active) ?? null;
  const points = useMemo(() => {
    if (activeRow === null) return null;
    return series(query, industry === null ? { industry: activeRow.id } : { company: activeRow.id });
  }, [activeRow?.id, industry, query.place, query.measure]);

  const select = (next: Place): void => act({ type: "place", place: next });
  const sort = (c: typeof column): void => act({ type: "column", column: c });

  if (industry === null) {
    return (
      <div className="space-y-3">
        {place.level !== "us" && <Breadcrumb place={place} onSelect={select} />}
        <h3 ref={headingRef} tabIndex={-1} className={HEADING_CLASS}>
          Industries in {name}
        </h3>
        <p className="text-xs text-slate-700">Choose an industry to list its companies in {name}.</p>
        <TrendPanel
          name={activeRow?.name ?? null}
          measureLower={measureLower}
          points={points}
          prompt="Hover over or focus an industry to see its trend."
        />
        <IndustryTable
          rows={shown}
          measure={measure}
          column={column}
          sortDir={sortDir}
          nameHeader="Industry"
          caption={`Industries in ${name}: ${measureLower}, ${period}`}
          onSort={sort}
          onActivateRow={setActive}
          activeRowId={active}
          onOpenRow={(id) => act({ type: "openIndustry", industry: id })}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {place.level !== "us" && <Breadcrumb place={place} onSelect={select} />}
      <button type="button" onClick={() => act({ type: "openIndustry", industry: null })} className={LINK_BUTTON}>
        <span aria-hidden="true">← </span>Back to industries
      </button>
      <h3 ref={headingRef} tabIndex={-1} className={HEADING_CLASS}>
        {industry.name} companies in {name}
      </h3>
      <p className="text-xs font-medium text-slate-800">{SYNTHETIC_COMPANIES}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-700">
          There are no {industry.name} companies in {name}.
        </p>
      ) : (
        <>
          <p className="text-xs text-slate-700">
            {rows.length > shown.length
              ? `Showing the first ${numberText(shown.length)} of ${numberText(rows.length)} companies, in table order. Sort by a column, or choose a smaller place, to see others.`
              : `${numberText(rows.length)} ${rows.length === 1 ? "company" : "companies"}.`}
          </p>
          <TrendPanel
            name={activeRow?.name ?? null}
            measureLower={measureLower}
            points={points}
            prompt="Hover over or focus a company to see its trend."
          />
          <IndustryTable
            rows={shown}
            measure={measure}
            column={column}
            sortDir={sortDir}
            nameHeader="Company"
            caption={`${industry.name} companies in ${name}: ${measureLower}, ${period}`}
            onSort={sort}
            onActivateRow={setActive}
            activeRowId={active}
          />
        </>
      )}
    </div>
  );
}
