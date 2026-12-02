// The segmentation dashboard island. A thin view over the pure functions in
// lib/segmentation/dashboard.ts: every visible value is derived from one reducer state.
// All data is synthetic. The file name sets the built chunk name (SegmentationDashboard.*.js),
// which scripts/check-bundle-budget.mjs measures.
import { useReducer, useState } from "react";
import { INDUSTRIES } from "../../data/segmentation/industries";
import { STATES, getGeo } from "../../data/segmentation/states";
import {
  MEASURE_LABELS,
  caption,
  industryLabel,
  industryRows,
  initialState,
  reduce,
  series,
  zipValues,
} from "../../lib/segmentation/dashboard";
import { LATEST, PERIODS } from "../../lib/segmentation/generate";
import type { MeasureId } from "../../lib/segmentation/metrics";
import LoadingHint from "../LoadingHint";
import IndustryTable, { columnLabel } from "./IndustryTable";
import MapView from "./MapView";
import Sparkline from "./Sparkline";
import ZipValuesTable from "./ZipValuesTable";
import { formatCell } from "./format";

const MEASURES = Object.keys(MEASURE_LABELS) as MeasureId[];
const SELECT_CLASS =
  "max-w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700";
const BUTTON_CLASS =
  "rounded border border-slate-300 px-2 py-1 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700";

/** One labelled select; the label text is the control's accessible name. */
function Field(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}): JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={props.id} className="text-xs font-medium text-slate-700">
        {props.label}
      </label>
      <select id={props.id} value={props.value} onChange={(e) => props.onChange(e.target.value)} className={SELECT_CLASS}>
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Interactive map and table of synthetic segment measures by state, ZIP3 and industry. */
export default function SegmentationDashboard(): JSX.Element {
  const [state, dispatch] = useReducer(reduce, undefined, initialState);
  const [activeRowId, setActiveRowId] = useState<string | null>(null);

  const stateName = STATES.find((s) => s.id === state.stateId)?.name ?? state.stateId;
  const rows = industryRows(state);
  const activeRow = rows.find((r) => r.id === activeRowId) ?? null;
  const measureLower = MEASURE_LABELS[state.measure].toLowerCase();
  const legendTitle =
    state.column === "value" ? MEASURE_LABELS[state.measure] : `${columnLabel(state.column, state)}, ${measureLower}`;
  const formatMapValue = (v: number): string => formatCell(v, state.column, state.measure);
  const mapValues = zipValues(state);

  return (
    <div className="space-y-4 p-4 text-sm text-slate-900">
      <p className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
        <span className="rounded-full border border-green-700 px-2 py-0.5 font-medium text-green-800">Synthetic data</span>
        <span>Periods are fictional: {LATEST} is the latest quarter.</span>
      </p>
      <LoadingHint />

      <div className="flex flex-wrap items-end gap-3">
        <Field
          id="seg-state"
          label="State"
          value={state.stateId}
          onChange={(value) => dispatch({ type: "state", value })}
          options={STATES.map((s) => ({ value: s.id, label: s.name }))}
        />
        <Field
          id="seg-measure"
          label="Measure"
          value={state.measure}
          onChange={(value) => dispatch({ type: "measure", value })}
          options={MEASURES.map((m) => ({ value: m, label: MEASURE_LABELS[m] }))}
        />
        <Field
          id="seg-period"
          label="Period"
          value={state.period}
          onChange={(value) => dispatch({ type: "period", value })}
          options={PERIODS.map((p) => ({ value: p, label: p }))}
        />
        <Field
          id="seg-industry"
          label="Industry"
          value={state.industry ?? ""}
          onChange={(value) => dispatch({ type: "industry", value: value === "" ? null : value })}
          options={[{ value: "", label: "All industries" }, ...INDUSTRIES.map((i) => ({ value: i.id, label: i.name }))]}
        />
        <div role="group" aria-label="Sort direction" className="flex gap-1">
          {(["asc", "desc"] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              aria-pressed={state.sortDir === dir}
              onClick={() => dispatch({ type: "sortDir", value: dir })}
              className={`${BUTTON_CLASS} ${state.sortDir === dir ? "bg-green-800 text-white" : "bg-white text-slate-800"}`}
            >
              {dir === "asc" ? "Sort ascending" : "Sort descending"}
            </button>
          ))}
        </div>
        {/* Always enabled: a disabled button would drop out of the tab order. */}
        <button type="button" onClick={() => dispatch({ type: "industry", value: null })} className={`${BUTTON_CLASS} bg-white text-slate-800`}>
          Return to full state
        </button>
      </div>

      <p aria-live="polite" className="max-w-3xl text-xs leading-relaxed text-slate-700">
        {caption(state)}
      </p>

      <div className="flex flex-col gap-6 lg:flex-row">
        <div data-testid="map-panel" className="lg:w-5/12 lg:shrink-0">
          <MapView
            geo={getGeo(state.stateId)}
            stateName={stateName}
            values={mapValues}
            format={formatMapValue}
            legendTitle={legendTitle}
          />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="min-h-[5rem] rounded border border-slate-200 p-2">
            {activeRow ? (
              <>
                <p className="text-xs font-medium text-slate-700">
                  {activeRow.name}: {measureLower} by quarter
                </p>
                <Sparkline
                  label={`${activeRow.name}: ${measureLower} by quarter, ${PERIODS[0]} to ${PERIODS[PERIODS.length - 1]}`}
                  points={series(state, activeRow.id)}
                />
              </>
            ) : (
              <p className="text-xs text-slate-600">Hover over or focus an industry row to see its trend.</p>
            )}
          </div>
          <IndustryTable
            state={state}
            rows={rows}
            onSort={(value) => dispatch({ type: "column", value })}
            onActivateRow={setActiveRowId}
            activeRowId={activeRowId}
          />
        </div>
      </div>

      <ZipValuesTable
        values={mapValues}
        format={formatMapValue}
        valueLabel={legendTitle}
        caption={`${legendTitle} by three-digit ZIP code in ${stateName}, ${state.period}, ${industryLabel(state)}`}
      />
    </div>
  );
}
