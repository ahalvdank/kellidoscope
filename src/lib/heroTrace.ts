import type { Trace } from "../data/types";

/**
 * The trace the 10-K case study's proof strip shows (it was the home page's hero proof before v5), and the two filing excerpts it quotes. Each excerpt is named by
 * its cite number and the words it starts and ends with; the text itself is always read from the
 * cited passage, so the strip can only show words the filing contains.
 */
export const HERO_TRACE = {
  slug: "nvda-export-control-risk-fy22-fy26",
  rows: [
    {
      cite: 1,
      tag: "Prospective risk",
      from: "may result in additional regulatory restrictions",
      to: "enabling or facilitating AI",
    },
    {
      cite: 2,
      tag: "Realized impact",
      from: "we incurred a $4.5 billion charge",
      to: "excess inventory and purchase obligations",
      strong: "$4.5 billion charge",
    },
  ],
} as const;

export interface ExcerptSpec {
  cite: number;
  tag: string;
  from: string;
  to: string;
  /** Words inside the excerpt drawn bold. */
  strong?: string;
}

export interface HeroExcerpt {
  cite: number;
  tag: string;
  /** Verbatim filing words, with whitespace collapsed and page-number lines removed. */
  quote: string;
  strong?: string;
  form: string;
  fiscalYear: number;
  section: string;
  secUrl: string;
}

export interface HeroTraceView {
  tickers: string[];
  excerpts: HeroExcerpt[];
  href: string;
}

/**
 * Filing text as a reader sees it: a page number standing alone between blank lines (a printed page
 * footer, e.g. "\n\n23\n\n\n") is dropped and every whitespace run becomes one space.
 */
export function normalizeFilingText(text: string): string {
  return text
    .replace(/\n\s*\d{1,3}\s*\n/g, "\n")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Builds the proof strip's view of a trace: one verbatim excerpt per spec.
 * @throws Error when a cite has no passage, the passage lacks `from`, `to` does not follow it, or the
 *   excerpt lacks `strong`.
 */
export function buildHeroTrace(trace: Trace, specs: readonly ExcerptSpec[]): HeroTraceView {
  const excerpts = specs.map((spec) => {
    const passage = trace.passages.find((p) => p.cite === spec.cite);
    if (!passage) throw new Error(`Hero trace: no passage with cite [${spec.cite}] in ${trace.slug}`);
    const text = normalizeFilingText(passage.context.match);
    const start = text.indexOf(spec.from);
    if (start === -1) throw new Error(`Hero trace: passage [${spec.cite}] does not contain "${spec.from}"`);
    const toAt = text.indexOf(spec.to, start + spec.from.length);
    if (toAt === -1) throw new Error(`Hero trace: "${spec.to}" does not follow "${spec.from}" in passage [${spec.cite}]`);
    const quote = text.slice(start, toAt + spec.to.length);
    if (spec.strong && !quote.includes(spec.strong)) throw new Error(`Hero trace: excerpt [${spec.cite}] does not contain "${spec.strong}"`);
    return {
      cite: spec.cite,
      tag: spec.tag,
      quote,
      strong: spec.strong,
      form: passage.form,
      fiscalYear: passage.fiscal_year,
      section: passage.section,
      secUrl: passage.sec_url,
    };
  });
  return { tickers: trace.tickers, excerpts, href: `/demos/10k-kb/q/${trace.slug}/` };
}
