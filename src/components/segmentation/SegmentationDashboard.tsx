// The segmentation dashboard island: three tabs (Geography, Industries, Top / Bottom N) over one view
// state (lib/segmentation/view.ts), mirrored in the URL hash so a view can be linked. All data is
// synthetic. The file name sets the built chunk name (SegmentationDashboard.*.js), which
// scripts/check-bundle-budget.mjs measures.
import { useCallback, useEffect, useId, useMemo, useReducer, useRef, type KeyboardEvent } from "react";
import { INDUSTRIES } from "../../data/segmentation/industries";
import { STATE_LIST } from "../../data/segmentation/states";
import { LATEST, PERIODS } from "../../lib/segmentation/generate";
import type { MeasureId } from "../../lib/segmentation/metrics";
import { placeName } from "../../lib/segmentation/places";
import { MEASURE_LABELS, caption, placeTotal, type Query } from "../../lib/segmentation/queries";
import { decodeHash, encodeHash, initialView, reduceView, type View, type ViewAction } from "../../lib/segmentation/view";
import LoadingHint from "../LoadingHint";
import GeographyView from "./GeographyView";
import IndustriesView from "./IndustriesView";
import { columnLabel } from "./IndustryTable";
import TopNView, { rankSubject, rankTitle } from "./TopNView";

const MEASURES = Object.keys(MEASURE_LABELS) as MeasureId[];
const TABS: { id: View["tab"]; label: string }[] = [
  { id: "geography", label: "Geography" },
  { id: "industries", label: "Industries" },
  { id: "topn", label: "Top / Bottom N" },
];
const DASHBOARD_ANCHOR = "#dashboard";
const DASHBOARD_HASH = `${DASHBOARD_ANCHOR}/`;

/** Replaces the URL hash without a history entry or a scroll jump; does nothing if it is already `hash`. */
function writeHash(hash: string): void {
  if (window.location.hash === hash) return;
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}${hash}`);
}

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
  /** When set, the select is disabled and this note, shown under it, says why. */
  disabledNote?: string;
}): JSX.Element {
  const noteId = `${props.id}-note`;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={props.id} className="text-xs font-medium text-slate-700">
        {props.label}
      </label>
      <select
        id={props.id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        disabled={props.disabledNote !== undefined}
        aria-describedby={props.disabledNote !== undefined ? noteId : undefined}
        className={`${SELECT_CLASS} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500`}
      >
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {props.disabledNote !== undefined && (
        <p id={noteId} className="text-xs text-slate-600">
          {props.disabledNote}
        </p>
      )}
    </div>
  );
}

/** The sentence in the live region: the map caption on Geography, a summary on the other tabs. */
function liveCaption(view: View, query: Query): string {
  if (view.tab === "geography") return caption(query, view.column);
  const where = `${placeName(view.place)}, ${view.period}`;
  if (view.tab === "topn") return `${rankTitle(view)} by ${rankSubject(view)} in ${where}.`;
  const open = INDUSTRIES.find((i) => i.id === view.openIndustry);
  const measure = MEASURE_LABELS[view.measure].toLowerCase();
  return open
    ? `${open.name} companies in ${where}, by ${measure}. Hovering over a company shows a line chart of the measure.`
    : `Industries in ${where}, by ${measure}. Choose an industry to list its companies; hovering over one shows a line chart of the measure.`;
}

/** The longest idle period a browser grants is 50 ms; an item of unknown cost waits for one this long. */
export const FULL_IDLE_MS = 45;
/** Without requestIdleCallback (Safari), the gap between items, so they never crowd user input. */
export const FALLBACK_GAP_MS = 250;

/**
 * Runs `work` for each item while the browser is idle, at most one item per idle period. An item starts
 * only when the period has room for it: as long as the previous item took (capped at FULL_IDLE_MS), or
 * a nearly full period for the first. Without requestIdleCallback, one item runs every FALLBACK_GAP_MS.
 * @param items Items, worked through in order.
 * @param work Called once per item.
 * @returns A function that cancels the remaining work.
 */
export function eachWhenIdle<T>(items: readonly T[], work: (item: T) => void): () => void {
  const idle = typeof window.requestIdleCallback === "function";
  let handle: number | undefined;
  let i = 0;
  let lastCost: number | null = null;
  const runOne = (): void => {
    const start = performance.now();
    work(items[i++]);
    lastCost = performance.now() - start;
  };
  const onIdle = (deadline: IdleDeadline): void => {
    const needed = lastCost === null ? FULL_IDLE_MS : Math.min(lastCost, FULL_IDLE_MS);
    if (deadline.timeRemaining() >= needed) runOne();
    schedule();
  };
  const onTimeout = (): void => {
    runOne();
    schedule();
  };
  const schedule = (): void => {
    if (i >= items.length) {
      handle = undefined;
      return;
    }
    handle = idle ? window.requestIdleCallback(onIdle) : window.setTimeout(onTimeout, FALLBACK_GAP_MS);
  };
  schedule();
  return () => {
    if (handle === undefined) return;
    if (idle) window.cancelIdleCallback(handle);
    else window.clearTimeout(handle);
    handle = undefined;
  };
}

/** Interactive map, tables and rankings of synthetic segment measures, from the whole US down to a county. */
export default function SegmentationDashboard(): JSX.Element {
  // Always start from the initial view so server and client markup match; a linked view is restored
  // after hydration.
  const [view, dispatch] = useReducer(reduceView, undefined, initialView);
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const rootRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /** True once the hash belongs to the dashboard: it was a dashboard link, or the user changed the view. */
  const ownsHash = useRef(false);
  /** True between the mount-time restore of a linked view and the render that shows it: nothing is written meanwhile. */
  const restoring = useRef(false);
  /** The view of the latest render, for the hashchange listener. */
  const viewRef = useRef(view);
  viewRef.current = view;
  /** True when the update in flight may remove the focused control. */
  const focusArmed = useRef(false);

  const armFocus = useCallback(() => {
    const active = document.activeElement;
    focusArmed.current = active !== null && active !== document.body && (rootRef.current?.contains(active) ?? false);
  }, []);

  const act = useCallback(
    (action: ViewAction) => {
      ownsHash.current = true;
      armFocus();
      dispatch(action);
    },
    [armFocus],
  );

  // Restore a linked view (#dashboard/...) after hydration, and follow later dashboard links.
  useEffect(() => {
    const restore = (onMount: boolean): void => {
      const hash = window.location.hash;
      if (hash.startsWith(DASHBOARD_HASH)) {
        ownsHash.current = true;
        // Only the mount-time restore shares a commit with the write effect below, which still sees the
        // initial view; a later link is dispatched outside a commit, so the next render writes it back
        // in canonical form.
        if (onMount) restoring.current = true;
        dispatch({ type: "restore", view: decodeHash(hash) });
        const frame = rootRef.current?.closest("#dashboard") ?? rootRef.current;
        frame?.scrollIntoView?.({ block: "start" });
        return;
      }
      // The bare "#dashboard" jump link keeps the view; once the dashboard owns the hash, put the view
      // back into it (the view did not change, so the write effect does not run).
      if (!onMount && ownsHash.current && hash === DASHBOARD_ANCHOR) writeHash(encodeHash(viewRef.current));
    };
    const onHashChange = (): void => restore(false);
    restore(true);
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Mirror the view in the hash without a history entry or a scroll jump; never overwrite another
  // anchor until the dashboard owns the hash.
  useEffect(() => {
    if (!ownsHash.current) return;
    // The mount-time restore runs in the same commit as this effect, which still sees the initial
    // view; the next render (the restored view) may write, but the incoming link is never overwritten.
    if (restoring.current) {
      restoring.current = false;
      return;
    }
    writeHash(encodeHash(view));
  }, [view]);

  // The first US trend sums every state in every quarter; do it a quarter at a time while idle.
  useEffect(
    () =>
      eachWhenIdle(PERIODS, (period) => {
        placeTotal({ place: { level: "us" }, measure: "revenue", period, industry: null });
      }),
    [],
  );

  const query = useMemo<Query>(
    () => ({ place: view.place, measure: view.measure, period: view.period, industry: view.industry }),
    [view.place, view.measure, view.period, view.industry],
  );

  const tabIndex = TABS.findIndex((t) => t.id === view.tab);
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    const keys: Record<string, number> = {
      ArrowRight: (tabIndex + 1) % TABS.length,
      ArrowLeft: (tabIndex + TABS.length - 1) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    const next = keys[e.key];
    if (next === undefined) return;
    e.preventDefault();
    act({ type: "tab", tab: TABS[next].id });
    tabRefs.current[next]?.focus();
  };

  // Industry tables and industry rankings always list every industry, so the filter is set aside there.
  const filterApplies = !(view.tab === "industries" || (view.tab === "topn" && view.topKind === "industries"));
  const panelProps = { view, query, act, armFocus, focusArmed, headingRef };
  const measureLabel = MEASURE_LABELS[view.measure];
  const shadedBy =
    view.column === "value" ? measureLabel : `${columnLabel(view.column, view.measure)} in ${measureLabel.toLowerCase()}`;

  return (
    <div ref={rootRef} className="space-y-4 p-4 text-sm text-slate-900">
      <p className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
        <span className="rounded-full border border-green-700 px-2 py-0.5 font-medium text-green-800">Synthetic data</span>
        <span>Periods are fictional: {LATEST} is the latest quarter.</span>
      </p>
      <LoadingHint />

      <div className="space-y-0.5">
        <h2 className="text-lg font-semibold tracking-tight">
          {measureLabel}, {view.period}
        </h2>
        <p className="text-xs text-slate-700">Color scale and sort: {shadedBy}</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Field
          id={`seg-state-${uid}`}
          label="State"
          value={view.place.level === "us" ? "" : view.place.st}
          onChange={(st) => act({ type: "place", place: st === "" ? { level: "us" } : { level: "state", st } })}
          options={[{ value: "", label: "United States" }, ...STATE_LIST.map((s) => ({ value: s.st, label: s.name }))]}
        />
        <Field
          id={`seg-measure-${uid}`}
          label="Measure"
          value={view.measure}
          onChange={(m) => act({ type: "measure", measure: m as MeasureId })}
          options={MEASURES.map((m) => ({ value: m, label: MEASURE_LABELS[m] }))}
        />
        <Field
          id={`seg-period-${uid}`}
          label="Period"
          value={view.period}
          onChange={(period) => act({ type: "period", period })}
          options={PERIODS.map((p) => ({ value: p, label: p }))}
        />
        <Field
          id={`seg-industry-${uid}`}
          label="Industry"
          value={view.industry ?? ""}
          onChange={(id) => act({ type: "industry", industry: id === "" ? null : id })}
          options={[{ value: "", label: "All industries" }, ...INDUSTRIES.map((i) => ({ value: i.id, label: i.name }))]}
          disabledNote={filterApplies ? undefined : "Industry filter does not apply to this view"}
        />
        {view.tab !== "topn" && (
          <div role="group" aria-label="Sort direction" className="flex gap-1">
            {(["asc", "desc"] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                aria-pressed={view.sortDir === dir}
                onClick={() => act({ type: "sortDir", sortDir: dir })}
                className={`${BUTTON_CLASS} ${view.sortDir === dir ? "bg-green-800 text-white" : "bg-white text-slate-800"}`}
              >
                {dir === "asc" ? "Sort ascending" : "Sort descending"}
              </button>
            ))}
          </div>
        )}
        {/* Always enabled: a disabled button would drop out of the tab order. */}
        <button
          type="button"
          onClick={() => act({ type: "restore", view: { ...view, tab: "geography", industry: null, openIndustry: null } })}
          className={`${BUTTON_CLASS} bg-white text-slate-800`}
        >
          Return to geography
        </button>
      </div>

      <div role="tablist" aria-label="Dashboard views" className="flex flex-nowrap gap-1 border-b border-slate-200">
        {TABS.map((t, i) => {
          const selected = t.id === view.tab;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`seg-tab-${t.id}-${uid}`}
              aria-selected={selected}
              aria-controls={`seg-panel-${uid}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => act({ type: "tab", tab: t.id })}
              onKeyDown={onTabKey}
              className={`-mb-px whitespace-nowrap rounded-t border px-2 py-1.5 text-sm sm:px-3 font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 ${
                selected ? "border-slate-200 border-b-white bg-white text-green-800" : "border-transparent text-slate-700 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <p aria-live="polite" className="max-w-3xl text-xs leading-relaxed text-slate-700">
        {liveCaption(view, query)}
      </p>

      <div role="tabpanel" id={`seg-panel-${uid}`} aria-labelledby={`seg-tab-${view.tab}-${uid}`}>
        {view.tab === "geography" && <GeographyView {...panelProps} />}
        {view.tab === "industries" && <IndustriesView {...panelProps} />}
        {view.tab === "topn" && <TopNView {...panelProps} />}
      </div>
    </div>
  );
}
