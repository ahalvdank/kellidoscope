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

const WHITE_INK = "#ffffff";
const DARK_INK = "#0f172a";

/** sRGB channels 0-255 of "#rrggbb" or the "hsl(h s% l%)" text rampColour returns. */
function rgbOf(colour: string): [number, number, number] {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour);
  if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16)];
  const hsl = /^hsl\(([\d.]+) ([\d.]+)% ([\d.]+)%\)$/.exec(colour);
  if (!hsl) throw new Error(`Unsupported colour "${colour}"`);
  const h = Number(hsl[1]);
  const s = Number(hsl[2]) / 100;
  const l = Number(hsl[3]) / 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => {
    const k = (n + h / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}

/** WCAG relative luminance. */
function luminance(colour: string): number {
  const [r, g, b] = rgbOf(colour).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * WCAG contrast ratio between two colours.
 * @param a "#rrggbb" or an hsl() colour from rampColour.
 * @param b Same.
 * @returns 1 (none) to 21.
 * @throws {Error} for any other colour syntax.
 */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Text colour for a value label on a ramp fill: white or dark, whichever contrasts more.
 * @param t Position on the ramp, 0 to 1.
 * @returns "#ffffff" or "#0f172a".
 */
export function labelInk(t: number): string {
  const fill = rampColour(t);
  return contrastRatio(WHITE_INK, fill) > contrastRatio(DARK_INK, fill) ? WHITE_INK : DARK_INK;
}
