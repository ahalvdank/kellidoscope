import type { StateGeo } from "../../data/segmentation/states";

interface Props {
  geo: StateGeo;
  stateName: string;
  /** One entry per ZIP3, in geometry order; null means no data. */
  values: { zip3: string; value: number | null }[];
  /** Formats a value for the region tooltips and the legend. */
  format: (value: number) => string;
  /** What the colours show, for example "Revenue, value". */
  legendTitle: string;
}

/** Fill for regions with no data: a hatched pattern, so "no data" never looks like a low value. */
export const NO_DATA_FILL = "url(#seg-no-data)";
const NO_DATA_PATTERN_ID = "seg-no-data";

// Single-hue sequential green, light (low) to dark (high).
const LOW = { s: 40, l: 92 };
const HIGH = { s: 65, l: 22 };
const HUE = 142;
/** Used when every visible value is equal, so there is no range to spread over. */
const MID_T = 0.5;

/**
 * Colour for a position on the ramp.
 * @param t 0 (lowest visible value) to 1 (highest).
 * @returns A CSS hsl() colour.
 */
export function rampColour(t: number): string {
  const s = LOW.s + (HIGH.s - LOW.s) * t;
  const l = LOW.l + (HIGH.l - LOW.l) * t;
  return `hsl(${HUE} ${s.toFixed(1)}% ${l.toFixed(1)}%)`;
}

/** Choropleth of one state's ZIP3 regions, coloured over the visible (non-null) values. */
export default function MapView({ geo, stateName, values, format, legendTitle }: Props): JSX.Element {
  const present = values.map((v) => v.value).filter((v): v is number => v !== null);
  const min = present.length ? Math.min(...present) : null;
  const max = present.length ? Math.max(...present) : null;
  const byZip = new Map(values.map((v) => [v.zip3, v.value]));

  const fillFor = (value: number | null): string => {
    if (value === null || min === null || max === null) return NO_DATA_FILL;
    return rampColour(max === min ? MID_T : (value - min) / (max - min));
  };

  return (
    <figure className="space-y-3">
      <svg
        role="img"
        aria-label={`Map of ${stateName} by three-digit ZIP code. The table lists the same measure by industry.`}
        viewBox={geo.viewBox}
        className="h-auto w-full"
      >
        <defs>
          <pattern id={NO_DATA_PATTERN_ID} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={6} height={6} fill="#f8fafc" />
            <line x1={0} y1={0} x2={0} y2={6} stroke="#94a3b8" strokeWidth={2} />
          </pattern>
        </defs>
        {geo.regions.map(({ zip3, d }) => {
          const value = byZip.get(zip3) ?? null;
          return (
            <path
              key={zip3}
              data-zip3={zip3}
              d={d}
              fill={fillFor(value)}
              stroke="#ffffff"
              strokeWidth={0.75}
              className="motion-safe:transition-colors"
            >
              <title>{`ZIP ${zip3}: ${value === null ? "no data" : format(value)}`}</title>
            </path>
          );
        })}
      </svg>
      <figcaption data-testid="map-legend" className="space-y-1 text-xs text-slate-700">
        <p className="font-medium">{legendTitle}</p>
        <div aria-hidden="true" className="h-3 w-full max-w-xs rounded-sm" style={{ background: `linear-gradient(to right, ${rampColour(0)}, ${rampColour(1)})` }} />
        <div className="flex max-w-xs justify-between gap-2">
          <span>Low: {min === null ? "n/a" : format(min)}</span>
          <span>High: {max === null ? "n/a" : format(max)}</span>
        </div>
        <div className="flex items-center gap-2">
          <svg aria-hidden="true" width={16} height={12} className="rounded-sm border border-slate-300">
            <rect width={16} height={12} fill={NO_DATA_FILL} />
          </svg>
          <span>No data</span>
        </div>
      </figcaption>
    </figure>
  );
}
