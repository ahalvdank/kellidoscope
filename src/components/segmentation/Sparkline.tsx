import type { PeriodId } from "../../lib/segmentation/generate";

interface Props {
  /** Accessible name, for example "Mining: revenue by quarter, Q1 Y1 to Q4 Y6". */
  label: string;
  points: { period: PeriodId; value: number | null }[];
}

const WIDTH = 240;
const HEIGHT = 56;
const PAD = 4;

/**
 * Splits a series into runs of consecutive non-null points, so a gap in the data is a gap in the line.
 * @param ys Values in period order.
 * @returns Runs of [index, value] pairs.
 */
function runs(ys: (number | null)[]): [number, number][][] {
  const out: [number, number][][] = [];
  let current: [number, number][] = [];
  ys.forEach((y, i) => {
    if (y === null) {
      if (current.length) out.push(current);
      current = [];
    } else {
      current.push([i, y]);
    }
  });
  if (current.length) out.push(current);
  return out;
}

/** A small hand-rolled SVG line chart of one industry's measure over every period. */
export default function Sparkline({ label, points }: Props): JSX.Element {
  const ys = points.map((p) => p.value);
  const present = ys.filter((y): y is number => y !== null);
  const min = present.length ? Math.min(...present) : 0;
  const max = present.length ? Math.max(...present) : 0;
  const span = max - min;
  const x = (i: number) => PAD + (points.length > 1 ? (i / (points.length - 1)) * (WIDTH - 2 * PAD) : 0);
  // A flat series draws along the middle rather than dividing by zero.
  const y = (v: number) => (span === 0 ? HEIGHT / 2 : PAD + (1 - (v - min) / span) * (HEIGHT - 2 * PAD));

  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-14 w-full max-w-xs">
      {runs(ys).map((run) =>
        run.length === 1 ? (
          <circle key={run[0][0]} cx={x(run[0][0])} cy={y(run[0][1])} r={2} fill="#15803d" />
        ) : (
          <polyline
            key={run[0][0]}
            points={run.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}
            fill="none"
            stroke="#15803d"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        ),
      )}
    </svg>
  );
}
