/**
 * Format a fraction as a percent with one decimal, e.g. 0.0953 -> "9.5%", -0.029 -> "-2.9%".
 * Negatives use an ASCII hyphen-minus, matching `formatUsd`.
 *
 * @throws RangeError for a non-finite input.
 */
export function formatPct(fraction: number): string {
  if (!Number.isFinite(fraction)) throw new RangeError(`formatPct needs a finite number, got ${fraction}`);
  return `${(fraction * 100).toFixed(1)}%`;
}
