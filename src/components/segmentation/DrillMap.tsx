// The drill-down choropleth: the US by state, a state by ZIP3, a ZIP3 by its counties (each drawn whole
// and clipped to the ZIP3), and a single county highlighted. Shapes are clickable with a pointer; the
// keyboard path is PlaceList, so no shape is a tab stop. While a state's shapes load or after they fail,
// the US level stays drawn and clickable, with a status line and a "Try again" button.
import { useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { US, STATE_LIST, type StateShapes } from "../../data/segmentation/states";
import type { MeasureId } from "../../lib/segmentation/metrics";
import { cellsIn, children, placeName, type Place } from "../../lib/segmentation/places";
import { COLUMN_LABELS, MEASURE_LABELS, type ColumnId, type Row } from "../../lib/segmentation/queries";
import { crumbName } from "./Breadcrumb";
import { cellValue, formatCell, formatCompact } from "./format";
import { boxesOverlap, labelAnchor, shapeGeometry, viewBoxAround, type Box, type ShapeGeometry } from "./mapGeometry";
import { childRowId } from "./PlaceList";
import { labelInk, makeScale, rampColour, type Scale } from "./ramp";
import type { GeoStatus } from "./useStateGeo";

export interface DrillMapProps {
  /** The current place: its children are drawn (a county is drawn itself, highlighted). */
  place: Place;
  /** The current state's shapes from useStateGeo; ignored at the US level. */
  geo: StateShapes | null;
  /** useStateGeo's status for the current state. */
  status: GeoStatus;
  /** Loads the current state's shapes again; shown as "Try again" after an error. */
  onRetry: () => void;
  /** placeRows for the current query: one row per child place. Empty at the county level. */
  rows: readonly Row[];
  /** The column that shades the map. */
  column: ColumnId;
  measure: MeasureId;
  /** Called with a child place when its shape is clicked (or a state, while a state is loading). */
  onSelect: (place: Place) => void;
}

/** One clickable shape for a child place. */
interface ChildShape {
  id: string;
  d: string;
  child: Place;
  title: string;
  value: number | null;
}

/** Everything one level draws. */
interface Scene {
  level: Place["level"];
  st: string | null;
  viewBox: string;
  /** Grey shapes for context, not clickable. */
  context: { id: string; d: string }[];
  /** Hatched land underneath the children: anything no child covers reads as "no data". */
  underlay: string | null;
  /** The shape the children are clipped to (the ZIP3 at the ZIP3 level). */
  clip: string | null;
  children: ChildShape[];
  /** A highlighted shape for the place itself: the county, or the state whose shapes are loading. */
  selected: string | null;
  /** Whether children are shaded by value (false for the neutral US map shown while a state loads). */
  shaded: boolean;
}

const STATE_NAMES = new Map(STATE_LIST.map((s) => [s.st, s.name]));
const SPLIT_NOTE = "Parts of this county are in other ZIP3 areas; totals here are for the whole county.";
const NEUTRAL_FILL = "#e2e8f0";
const CONTEXT_FILL = "#f1f5f9";
const SELECTED_FILL = "hsl(142 45% 78%)";

const LEVEL_NOUN: Record<Place["level"], string> = { us: "state", state: "ZIP3 area", zip3: "county", county: "" };

function valueText(value: number | null, column: ColumnId, measure: MeasureId): string {
  return value === null ? "no data" : formatCell(value, column, measure);
}

/** Child shapes with their values; unshaded shapes (the neutral fallback map) are titled by name only. */
function childShapes(
  shapes: { id: string; d: string; child: Place }[],
  rows: readonly Row[] | null,
  column: ColumnId,
  measure: MeasureId,
): ChildShape[] {
  const byId = new Map((rows ?? []).map((r) => [r.id, r]));
  return shapes.map(({ id, d, child }) => {
    if (rows === null) return { id, d, child, value: null, title: crumbName(child) };
    const value = cellValue(byId.get(id), column);
    return { id, d, child, value, title: `${crumbName(child)}: ${valueText(value, column, measure)}` };
  });
}

/**
 * The US by state. Shaded at the US level; neutral while another level's shapes load, with the state
 * being loaded (`pending`) outlined.
 */
function usScene(rows: readonly Row[], column: ColumnId, measure: MeasureId, shaded: boolean, pending: string | null): Scene {
  const shapes = US.states.map(({ st, d }) => ({ id: st, d, child: { level: "state", st } as Place }));
  return {
    level: "us",
    st: null,
    viewBox: US.viewBox,
    context: [],
    underlay: null,
    clip: null,
    children: childShapes(shapes, shaded ? rows : null, column, measure),
    selected: US.states.find((s) => s.st === pending)?.d ?? null,
    shaded,
  };
}

/** All the state's land (the union of its counties) as one path, hatched under the other shapes. */
function countyLand(geo: StateShapes): string {
  return geo.counties.map((c) => c.d).join("");
}

function stateScene(geo: StateShapes, rows: readonly Row[], column: ColumnId, measure: MeasureId): Scene {
  const st = geo.st;
  const shapes = geo.zip3.map(({ zip3, d }) => ({ id: zip3, d, child: { level: "zip3", st, zip3 } as Place }));
  return {
    level: "state",
    st,
    viewBox: geo.viewBox,
    context: [],
    underlay: countyLand(geo),
    clip: null,
    children: childShapes(shapes, rows, column, measure),
    selected: null,
    shaded: true,
  };
}

function zip3Scene(geo: StateShapes, zip3: string, rows: readonly Row[], column: ColumnId, measure: MeasureId): Scene | null {
  const shape = geo.zip3.find((z) => z.zip3 === zip3);
  const box = shape ? shapeGeometry(shape.d).box : null;
  if (!shape || !box) return null;
  const st = geo.st;
  const inZip3 = new Set(children({ level: "zip3", st, zip3 }).map(childRowId));
  const shapes = geo.counties
    .filter((c) => inZip3.has(c.fips))
    .map(({ fips, d }) => ({ id: fips, d, child: { level: "county", st, county: fips, zip3 } as Place }));
  return {
    level: "zip3",
    st,
    viewBox: viewBoxAround(box),
    context: geo.zip3.filter((z) => z.zip3 !== zip3).map((z) => ({ id: z.zip3, d: z.d })),
    underlay: countyLand(geo),
    clip: shape.d,
    children: childShapes(shapes, rows, column, measure),
    selected: null,
    shaded: true,
  };
}

function countyScene(geo: StateShapes, county: string): Scene | null {
  const shape = geo.counties.find((c) => c.fips === county);
  const box = shape ? shapeGeometry(shape.d).box : null;
  if (!shape || !box) return null;
  return {
    level: "county",
    st: geo.st,
    viewBox: viewBoxAround(box, 0.5),
    context: geo.counties.filter((c) => c.fips !== county).map((c) => ({ id: c.fips, d: c.d })),
    underlay: null,
    clip: null,
    children: [],
    selected: shape.d,
    shaded: false,
  };
}

/** The scene for a place whose shapes are ready; falls back to the state level for an unknown ZIP3 or county. */
function sceneFor(place: Place, geo: StateShapes | null, rows: readonly Row[], column: ColumnId, measure: MeasureId): Scene {
  if (place.level === "us") return usScene(rows, column, measure, true, null);
  if (geo === null) return usScene(rows, column, measure, false, place.st);
  const state = () => stateScene(geo, place.level === "state" ? rows : [], column, measure);
  switch (place.level) {
    case "state":
      return state();
    case "zip3":
      return zip3Scene(geo, place.zip3, rows, column, measure) ?? state();
    case "county":
      return countyScene(geo, place.county) ?? state();
  }
}

/** A placed value label, with its box in viewBox units. */
interface Label {
  id: string;
  x: number;
  y: number;
  text: string;
  ink: string;
  box: Box;
}

/** Rough advance width of one character of the label font, as a fraction of the font size. */
const CHAR_WIDTH = 0.6;

/**
 * Value labels for the children whose shape holds one: largest shapes first (array order), each label
 * entirely inside its shape (and the clip shape), crossed by no boundary, not covered by a shape drawn
 * later, and overlapping no other label. Text is white or dark, whichever contrasts more with the fill.
 */
function placeLabels(scene: Scene, scale: Scale, fontSize: number, column: ColumnId, measure: MeasureId): Label[] {
  if (!scene.shaded) return [];
  const clip: ShapeGeometry | undefined = scene.clip ? shapeGeometry(scene.clip) : undefined;
  const geometries = scene.children.map((c) => shapeGeometry(c.d));
  const labels: Label[] = [];
  for (const [i, shape] of scene.children.entries()) {
    if (shape.value === null) continue;
    const text = formatCompact(shape.value, column, measure);
    const w = (text.length * CHAR_WIDTH + 0.6) * fontSize;
    const h = fontSize * 1.3;
    // Shapes later in the array are drawn on top, so they must not cover the label.
    const anchor = labelAnchor(geometries[i], w, h, clip, geometries.slice(i + 1));
    if (!anchor) continue;
    const box = { x0: anchor.x - w / 2, y0: anchor.y - h / 2, x1: anchor.x + w / 2, y1: anchor.y + h / 2 };
    if (labels.some((l) => boxesOverlap(l.box, box))) continue;
    labels.push({ id: shape.id, x: anchor.x, y: anchor.y, text, ink: labelInk(scale.position(shape.value) ?? 0), box });
  }
  return labels;
}

const round2 = (v: number): number => Math.round(v * 100) / 100;

/** Value labels' size on screen, in CSS pixels. */
const LABEL_PX = 11;

/** The map's drawn size in CSS pixels. */
interface RenderedSize {
  width: number;
  height: number;
}

/**
 * The svg's size on screen, measured after mount and on every resize; null before the first
 * measurement (and so during server rendering and hydration), without ResizeObserver, or while the
 * map has no size (hidden).
 */
function useRenderedSize(ref: RefObject<SVGSVGElement>): RenderedSize | null {
  const [size, setSize] = useState<RenderedSize | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[entries.length - 1]?.contentRect;
      if (!rect) return;
      setSize(rect.width > 0 && rect.height > 0 ? { width: rect.width, height: rect.height } : null);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/**
 * Label font size in viewBox units. Before the map is measured: 1.7% of the viewBox width (the value
 * the server renders, so hydration matches). Once measured: LABEL_PX on screen, at the scale the svg
 * draws its viewBox ("meet": the smaller of the width and height ratios).
 */
function labelFontSize(vbWidth: number, vbHeight: number, shown: RenderedSize | null): number {
  if (shown === null) return round2(vbWidth * 0.017);
  const pxPerUnit = Math.min(shown.width / vbWidth, shown.height / vbHeight);
  return round2(LABEL_PX / pxPerUnit);
}

function legendTitle(column: ColumnId, measure: MeasureId): string {
  const m = MEASURE_LABELS[measure];
  return column === "value" ? m : `${COLUMN_LABELS[column]} in ${m.toLowerCase()}`;
}

/** Choropleth for one map level, with its colour-scale legend and loading or error line. */
export default function DrillMap({ place, geo, status, onRetry, rows, column, measure, onSelect }: DrillMapProps): JSX.Element {
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const hatchId = `seg-hatch-${uid}`;
  const clipId = `seg-clip-${uid}`;
  const hatch = `url(#${hatchId})`;
  const svgRef = useRef<SVGSVGElement>(null);

  const ready = place.level === "us" || (status === "ready" && geo !== null && geo.st === place.st);
  const scene = useMemo(
    () => sceneFor(place, ready ? geo : null, rows, column, measure),
    [place, ready, geo, rows, column, measure],
  );
  const scale = useMemo(() => makeScale(scene.shaded ? scene.children.map((c) => c.value) : []), [scene]);
  const [, , vbW, vbH] = scene.viewBox.split(" ").map(Number);
  const vbWidth = vbW || 1000;
  const shown = useRenderedSize(svgRef);
  const fontSize = labelFontSize(vbWidth, vbH || vbWidth, shown);
  const labels = useMemo(() => placeLabels(scene, scale, fontSize, column, measure), [scene, scale, fontSize, column, measure]);
  const hatchSize = round2(vbWidth / 170);

  const stateName = place.level === "us" ? "" : (STATE_NAMES.get(place.st) ?? place.st);
  const message = ready
    ? ""
    : status === "error"
      ? `The map of ${stateName} could not be loaded. The national map and the list still work.`
      : `Loading the map of ${stateName}…`;
  // From the cell list, not the shapes: the note holds while the state's shapes load or after they fail.
  const splitCounty = place.level === "county" && new Set(cellsIn(place).map((c) => c.zip3)).size > 1;

  const fillOf = (value: number | null): string => {
    if (!scene.shaded) return NEUTRAL_FILL;
    const t = scale.position(value);
    return t === null ? hatch : rampColour(t);
  };

  const ariaLabel =
    scene.level === "county"
      ? `Map of ${placeName(place)}, highlighted among its neighbours.`
      : `Map of ${scene.level === "us" ? "the United States" : placeName(place)} by ${LEVEL_NOUN[scene.level]}. The list of places offers the same choices and values.`;

  const childPaths = scene.children.map((shape) => (
    <path
      key={shape.id}
      data-place-id={shape.id}
      d={shape.d}
      fill={fillOf(shape.value)}
      stroke="#ffffff"
      strokeWidth={0.75}
      vectorEffect="non-scaling-stroke"
      onClick={() => onSelect(shape.child)}
      className="cursor-pointer hover:stroke-slate-900 motion-safe:transition-colors"
    >
      <title>{shape.title}</title>
    </path>
  ));

  return (
    <figure className="w-full min-w-0 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="text-sm text-slate-700">
          {message}
        </p>
        {!ready && status === "error" && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded border border-slate-300 px-2 py-0.5 text-sm text-slate-900 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700"
          >
            Try again
          </button>
        )}
      </div>
      <svg
        ref={svgRef}
        role="img"
        aria-label={ariaLabel}
        viewBox={scene.viewBox}
        data-level={scene.level}
        data-st={scene.st ?? undefined}
        className="keep-light block h-auto max-h-[36rem] w-full rounded-md bg-white"
      >
        <defs>
          <pattern id={hatchId} width={hatchSize} height={hatchSize} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={hatchSize} height={hatchSize} fill="#f8fafc" />
            <line x1={0} y1={0} x2={0} y2={hatchSize} stroke="#94a3b8" strokeWidth={round2(hatchSize / 3)} />
          </pattern>
          {scene.clip && (
            <clipPath id={clipId}>
              <path d={scene.clip} />
            </clipPath>
          )}
        </defs>
        {scene.underlay && <path data-underlay="" d={scene.underlay} fill={hatch} stroke="none" />}
        {scene.context.map((c) => (
          <path key={c.id} d={c.d} fill={CONTEXT_FILL} stroke="#cbd5e1" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
        ))}
        {scene.clip ? <g clipPath={`url(#${clipId})`}>{childPaths}</g> : childPaths}
        {scene.clip && (
          <path d={scene.clip} fill="none" stroke="#0f172a" strokeWidth={1.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />
        )}
        {scene.selected && (
          <path
            data-selected="true"
            d={scene.selected}
            fill={SELECTED_FILL}
            stroke="#14532d"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          >
            <title>{scene.level === "us" ? stateName : placeName(place)}</title>
          </path>
        )}
        <g aria-hidden="true" pointerEvents="none" className="hidden sm:inline" fontSize={fontSize} textAnchor="middle">
          {labels.map((l) => (
            <text
              key={l.id}
              data-label-for={l.id}
              data-x0={round2(l.box.x0)}
              data-y0={round2(l.box.y0)}
              data-x1={round2(l.box.x1)}
              data-y1={round2(l.box.y1)}
              x={round2(l.x)}
              y={round2(l.y)}
              dominantBaseline="central"
              fill={l.ink}
            >
              {l.text}
            </text>
          ))}
        </g>
      </svg>
      {splitCounty && <p className="text-xs text-slate-700">{SPLIT_NOTE}</p>}
      {scene.shaded && (
        <figcaption data-testid="drill-map-legend" className="space-y-1 text-xs text-slate-700">
          <p className="font-medium">Color scale: {legendTitle(column, measure)}</p>
          <div
            aria-hidden="true"
            className="h-3 w-full max-w-xs rounded-sm"
            style={{ background: `linear-gradient(to right, ${rampColour(0)}, ${rampColour(1)})` }}
          />
          <div className="flex max-w-xs justify-between gap-2">
            <span>Low: {scale.min === null ? "n/a" : formatCell(scale.min, column, measure)}</span>
            <span>High: {scale.max === null ? "n/a" : formatCell(scale.max, column, measure)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-4 rounded-sm border border-slate-300"
              style={{ background: "repeating-linear-gradient(45deg, #94a3b8 0 2px, #f8fafc 2px 6px)" }}
            />
            <span>No data</span>
          </div>
        </figcaption>
      )}
    </figure>
  );
}
