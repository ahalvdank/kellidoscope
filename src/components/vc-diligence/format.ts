/**
 * Format a fraction as a percent with one decimal, e.g. 0.0953 -> "9.5%", -0.029 -> "-2.9%".
 * Negatives use an ASCII hyphen-minus, matching `formatUsd`. A value that rounds to zero prints
 * "0.0%", never "-0.0%".
 *
 * Rounds with `Number.prototype.toFixed` on fraction × 100: an exactly representable half-way
 * value rounds away from zero (0.0125 -> "1.3%").
 *
 * @throws RangeError for a non-finite input.
 */
export function formatPct(fraction: number): string {
  if (!Number.isFinite(fraction)) throw new RangeError(`formatPct needs a finite number, got ${fraction}`);
  const fixed = (fraction * 100).toFixed(1);
  return `${fixed === "-0.0" ? "0.0" : fixed}%`;
}
