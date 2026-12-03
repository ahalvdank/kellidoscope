// The map's colour scale, shared by the map components: a single-hue sequential green, light (low)
// to dark (high). "No data" is never a colour on this ramp; each map draws its own hatch pattern.

const LOW = { s: 40, l: 92 };
const HIGH = { s: 65, l: 22 };
const HUE = 142;
/** Used when every visible value is equal, so there is no range to spread over. */
export const MID_T = 0.5;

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

/** A scale over the visible values: its range and each value's position on the ramp. */
export interface Scale {
  min: number | null;
  max: number | null;
  /** 0 to 1 for a value, null for no data (or when there are no values at all). */
  position(value: number | null): number | null;
}

/**
 * Builds the scale for one map: the range of the non-null, finite values.
 * @param values Every value the map shows; nulls are "no data".
 * @returns The scale; min and max are null when there is no value at all.
 */
export function makeScale(values: readonly (number | null)[]): Scale {
  const present = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (present.length === 0) return { min: null, max: null, position: () => null };
  const min = Math.min(...present);
  const max = Math.max(...present);
  return {
    min,
    max,
    position: (value) => {
      if (value === null || !Number.isFinite(value)) return null;
      return max === min ? MID_T : (value - min) / (max - min);
    },
  };
}
