import { FLOORS, type QaAttribute, type QaPresentation } from "../../data/catalog/qaDataset";

/** A product family and its presentations, as in QA_FAMILIES. */
export interface QaFamily {
  name: string;
  presentations: QaPresentation[];
}

/** The note beside the QA view's "Synthetic data" badge, shared with /llms-full.txt. */
export const QA_SYNTHETIC_NOTE = "Invented families, presentations and attributes.";

/** The leadership roll-up table's caption and column headers, shared by the view and /llms-full.txt. */
export const ROLLUP_CAPTION = "Leadership summary by family (synthetic)";
export const ROLLUP_HEADERS = ["Family", "Presentations", "Avg kept attrs", "Kept and stable (4/5+)", "Excluded"] as const;

/** An attribute counts as stable when at least this many of the 5 runs agreed on it. */
export const STABLE_RUNS = 4;

/**
 * Whether the per-role confidence floor keeps an attribute. The floor is inclusive.
 * @param a The attribute.
 * @returns True when confidence >= FLOORS[role].
 */
export function isKept(a: QaAttribute): boolean {
  return a.confidence >= FLOORS[a.role];
}

/** Counts over a set of presentations: candidates, kept, kept-and-stable, excluded. */
function countAttributes(presentations: QaPresentation[]): {
  candidates: number;
  kept: number;
  stable: number;
} {
  const all = presentations.flatMap((p) => p.attributes);
  const kept = all.filter(isKept);
  return {
    candidates: all.length,
    kept: kept.length,
    stable: kept.filter((a) => a.runsAgreeing >= STABLE_RUNS).length,
  };
}

/** Kept-and-stable share as a whole percent, rounded like the dashboard; 0 when nothing is kept. */
function stablePct(stable: number, kept: number): number {
  return kept === 0 ? 0 : Math.round((100 * stable) / kept);
}

/**
 * Headline counts for the QA dashboard.
 * @param families Families to summarise.
 * @returns Presentations, candidate attributes, kept, excluded, and the whole-percent share of
 *   kept attributes that 4 or more of the 5 runs agreed on (0 when nothing is kept, never NaN).
 */
export function summary(families: QaFamily[]): {
  presentations: number;
  candidates: number;
  kept: number;
  excluded: number;
  keptStablePct: number;
} {
  const presentations = families.flatMap((f) => f.presentations);
  const { candidates, kept, stable } = countAttributes(presentations);
  return {
    presentations: presentations.length,
    candidates,
    kept,
    excluded: candidates - kept,
    keptStablePct: stablePct(stable, kept),
  };
}

/**
 * One family's row in the leadership roll-up.
 * @param family The family.
 * @returns Presentation count; average kept attributes per presentation, unrounded (the view
 *   formats it to 1 decimal; 0 for a family with no presentations); the whole-percent kept-and-stable
 *   share (0 when nothing is kept); and the excluded count.
 */
export function familyRollup(family: QaFamily): {
  presentations: number;
  avgKept: number;
  keptStablePct: number;
  excluded: number;
} {
  const n = family.presentations.length;
  const { candidates, kept, stable } = countAttributes(family.presentations);
  return {
    presentations: n,
    avgKept: n === 0 ? 0 : kept / n,
    keptStablePct: stablePct(stable, kept),
    excluded: candidates - kept,
  };
}
