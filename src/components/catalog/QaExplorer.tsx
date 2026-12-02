// The attribute-discovery QA explorer island. A view over the synthetic QA_FAMILIES data and the pure
// counts in lib/catalog/qaStats.ts: filter by family and by kept/excluded, expand a presentation to
// see each candidate attribute's role, confidence and run-to-run stability. All data is synthetic.
import { useId, useState } from "react";
import { FLOORS, QA_FAMILIES, type QaAttribute, type QaPresentation, type Role } from "../../data/catalog/qaDataset";
import { STABLE_RUNS, familyRollup, isKept, summary } from "../../lib/catalog/qaStats";
import LoadingHint from "../LoadingHint";

type Show = "all" | "kept" | "excluded";

const ALL_FAMILIES = "all";
const RUNS = 5;

const SHOW_OPTIONS: { value: Show; label: string }[] = [
  { value: "all", label: "All attributes" },
  { value: "kept", label: "Kept only" },
  { value: "excluded", label: "Excluded only" },
];

const FLOORS_LEGEND = `Floors in this synthetic view: ${FLOORS.ORGANIZING.toFixed(2)} organizing and comparing, ${FLOORS.CONFIRMING.toFixed(2)} confirming`;

/** Role badge colours; the role name is always shown as text too. Full class strings so Tailwind keeps them. */
const ROLE_CLASS: Record<Role, string> = {
  ORGANIZING: "border-indigo-300 bg-indigo-50 text-indigo-800",
  COMPARING: "border-teal-300 bg-teal-50 text-teal-800",
  CONFIRMING: "border-amber-300 bg-amber-50 text-amber-800",
};

const SELECT_CLASS =
  "max-w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700";
const BUTTON_CLASS =
  "rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700";

/** Whether the kept/excluded filter lets an attribute through. */
function matches(a: QaAttribute, show: Show): boolean {
  if (show === "all") return true;
  return show === "kept" ? isKept(a) : !isKept(a);
}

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

/** One candidate attribute: role badge, confidence bar and value, stability badge, excluded tag. */
function AttributeRow({ attribute }: { attribute: QaAttribute }): JSX.Element {
  const kept = isKept(attribute);
  const stable = attribute.runsAgreeing >= STABLE_RUNS;
  return (
    <li
      data-attribute
      className="grid grid-cols-1 gap-x-3 gap-y-1 border-t border-slate-200 py-2 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto_8rem_auto] sm:items-center"
    >
      <span className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
        {attribute.name}
        {!kept && (
          <span className="rounded border border-dashed border-slate-500 px-1.5 text-[11px] font-normal text-slate-700">
            excluded
          </span>
        )}
      </span>
      <span
        className={`w-fit rounded-full border px-2 py-px font-mono text-[10px] font-semibold ${ROLE_CLASS[attribute.role]}`}
      >
        {attribute.role}
      </span>
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
          <span
            className={`block h-full rounded-full ${kept ? "bg-slate-700" : "bg-slate-400"}`}
            style={{ width: `${Math.round(attribute.confidence * 100)}%` }}
          />
        </span>
        <span className="font-mono text-xs text-slate-800">
          <span className="sr-only">Confidence </span>
          {attribute.confidence.toFixed(2)}
        </span>
      </span>
      <span
        className={`w-fit rounded border px-1.5 font-mono text-xs ${
          stable ? "border-green-700 text-green-800" : "border-slate-400 text-slate-700"
        }`}
      >
        {attribute.runsAgreeing}/{RUNS}
        <span className="sr-only"> runs agreed</span>
      </span>
    </li>
  );
}

/** One presentation: a native button header that expands a region listing its attributes. */
function PresentationCard(props: {
  presentation: QaPresentation;
  idBase: string;
  expanded: boolean;
  onToggle: () => void;
  show: Show;
}): JSX.Element {
  const { presentation: p, idBase, expanded, show } = props;
  const nameId = `${idBase}-name`;
  const bodyId = `${idBase}-body`;
  const visible = p.attributes.filter((a) => matches(a, show));
  return (
    <li className="rounded-md border border-slate-300 bg-white">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={bodyId}
        onClick={props.onToggle}
        className="flex w-full items-start justify-between gap-3 rounded-md px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700"
      >
        <span className="min-w-0">
          <span id={nameId} data-card-name className="block font-semibold text-slate-900">
            {p.name}
          </span>
          <span className="block text-xs text-slate-700">
            Nearest neighbor: {p.nearestNeighbor} (has {p.neighborAttributeCount} attributes)
          </span>
          <span className="block text-xs text-slate-700">{p.attributes.length} candidate attributes</span>
        </span>
        <span aria-hidden="true" className="font-mono text-sm text-slate-600">
          {expanded ? "−" : "+"}
        </span>
      </button>
      <div className="flex items-center gap-2 px-3 pb-2 text-xs text-slate-700">
        <span aria-hidden="true">Kept per run</span>
        <span aria-hidden="true" className="flex gap-1">
          {p.runCounts.map((count, i) => (
            <span
              key={i}
              className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-400 bg-slate-50 font-mono text-[10px] text-slate-800"
            >
              {count}
            </span>
          ))}
        </span>
        <span className="sr-only">{`Attributes kept in each of the ${RUNS} runs: ${p.runCounts.join(", ")}`}</span>
      </div>
      {/* Always rendered so aria-controls never points at a missing id; filled only when expanded. */}
      <div id={bodyId} role="region" aria-labelledby={nameId} hidden={!expanded} className="border-t border-slate-200 px-3 py-1">
        {expanded &&
          (visible.length === 0 ? (
            <p className="py-2 text-xs text-slate-700">No attributes match this filter.</p>
          ) : (
            <ul>
              {visible.map((a) => (
                <AttributeRow key={a.name} attribute={a} />
              ))}
            </ul>
          ))}
      </div>
    </li>
  );
}

/** Interactive QA view of synthetic attribute-discovery results, with a leadership summary table. */
export default function QaExplorer(): JSX.Element {
  const id = useId();
  const [family, setFamily] = useState<string>(ALL_FAMILIES);
  const [show, setShow] = useState<Show>("all");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  const families = family === ALL_FAMILIES ? QA_FAMILIES : QA_FAMILIES.filter((f) => f.name === family);
  const totals = summary(families);
  const cardKey = (familyName: string, presentationName: string): string => `${familyName}::${presentationName}`;
  const visibleKeys = families.flatMap((f) => f.presentations.map((p) => cardKey(f.name, p.name)));
  const allExpanded = visibleKeys.length > 0 && visibleKeys.every((k) => expanded.has(k));

  const toggle = (key: string): void =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const toggleAll = (): void =>
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const k of visibleKeys) {
        if (allExpanded) next.delete(k);
        else next.add(k);
      }
      return next;
    });

  const tiles: { label: string; value: string }[] = [
    { label: "Presentations", value: String(totals.presentations) },
    { label: "Candidate attributes", value: String(totals.candidates) },
    { label: "Kept", value: String(totals.kept) },
    { label: "Excluded", value: String(totals.excluded) },
    { label: "Kept and stable (4/5+)", value: `${totals.keptStablePct}%` },
  ];

  return (
    <div className="space-y-4 p-4 text-sm text-slate-900">
      <p className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
        <span className="rounded-full border border-green-700 px-2 py-0.5 font-medium text-green-800">Synthetic data</span>
        <span>Invented families, presentations and attributes.</span>
      </p>
      <LoadingHint />

      <div className="flex flex-wrap items-end gap-3">
        <Field
          id={`${id}-family`}
          label="Family"
          value={family}
          onChange={setFamily}
          options={[{ value: ALL_FAMILIES, label: "All families" }, ...QA_FAMILIES.map((f) => ({ value: f.name, label: f.name }))]}
        />
        <Field id={`${id}-show`} label="Show" value={show} onChange={(v) => setShow(v as Show)} options={SHOW_OPTIONS} />
        <button type="button" onClick={toggleAll} className={BUTTON_CLASS}>
          {allExpanded ? "Collapse all" : "Expand all"}
        </button>
      </div>

      <p className="text-xs text-slate-700">{FLOORS_LEGEND}</p>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-md border border-slate-300 bg-white px-3 py-2">
            <dt className="text-xs text-slate-700">{t.label}</dt>
            <dd className="font-mono text-lg font-semibold text-slate-900">{t.value}</dd>
          </div>
        ))}
      </dl>

      {families.map((f) => (
        <section key={f.name} aria-label={f.name} className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">{f.name}</h3>
          <ul className="space-y-2">
            {f.presentations.map((p, i) => {
              const key = cardKey(f.name, p.name);
              return (
                <PresentationCard
                  key={key}
                  presentation={p}
                  idBase={`${id}-${QA_FAMILIES.indexOf(f)}-${i}`}
                  expanded={expanded.has(key)}
                  onToggle={() => toggle(key)}
                  show={show}
                />
              );
            })}
          </ul>
        </section>
      ))}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
          <caption className="mb-2 text-left text-sm font-semibold text-slate-900">
            Leadership summary by family (synthetic)
          </caption>
          <thead>
            <tr className="border-b border-slate-300 text-xs text-slate-700">
              {["Family", "Presentations", "Avg kept attrs", "Kept and stable (4/5+)", "Excluded"].map((h) => (
                <th key={h} scope="col" className="px-2 py-1 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {QA_FAMILIES.map((f) => {
              const r = familyRollup(f);
              return (
                <tr key={f.name} className="border-b border-slate-200">
                  <th scope="row" className="px-2 py-1 font-medium">
                    {f.name}
                  </th>
                  <td className="px-2 py-1 font-mono">{r.presentations}</td>
                  <td className="px-2 py-1 font-mono">{r.avgKept.toFixed(1)}</td>
                  <td className="px-2 py-1 font-mono">{`${r.keptStablePct}%`}</td>
                  <td className="px-2 py-1 font-mono">{r.excluded}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
