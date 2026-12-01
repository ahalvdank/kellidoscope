import type { Trace } from "../data/types";

/**
 * The trace the home page hero shows, and the two filing excerpts it quotes. Each excerpt is named by
 * its cite number and the words it starts and ends with; the text itself is always read from the
 * cited passage, so the hero can only show words the filing contains.
 */
export const HERO_TRACE = {
  slug: "nvda-export-control-risk-fy22-fy26",
  /** What the two excerpts cover, shown above them; the full trace answers more than the excerpts do. */
  scope: "Export controls",
  scopeNote: "the full trace also covers customer concentration",
  rows: [
    {
      cite: 1,
      tag: "Prospective risk",
      from: "The increasing focus on the strategic importance of AI technologies",
      to: "capable of enabling or facilitating AI",
    },
    {
      cite: 2,
      tag: "Realized impact",
      from: "we incurred a $4.5 billion charge",
      to: "excess inventory and purchase obligations",
    },
  ],
} as const;

export interface ExcerptSpec {
  cite: number;
  tag: string;
  from: string;
  to: string;
}

export interface HeroExcerpt {
  cite: number;
  tag: string;
  /** Verbatim filing words, with whitespace collapsed and page-number lines removed. */
  quote: string;
  form: string;
  fiscalYear: number;
  section: string;
  secUrl: string;
}

export interface HeroTraceView {
  question: string;
  scope: string;
  scopeNote: string;
  tickers: string[];
  /** Distinct filings (accessions) behind the quoted excerpts. */
  filingCount: number;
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
 * Builds the hero's view of a trace: its question and one verbatim excerpt per spec.
 * @throws Error when a cite has no passage, or the passage lacks `from`, or `to` does not follow it.
 */
export function buildHeroTrace(
  trace: Trace,
  specs: readonly ExcerptSpec[],
  scope: { scope: string; scopeNote: string } = { scope: HERO_TRACE.scope, scopeNote: HERO_TRACE.scopeNote },
): HeroTraceView {
  const excerpts = specs.map((spec) => {
    const passage = trace.passages.find((p) => p.cite === spec.cite);
    if (!passage) throw new Error(`Hero trace: no passage with cite [${spec.cite}] in ${trace.slug}`);
    const text = normalizeFilingText(passage.context.match);
    const start = text.indexOf(spec.from);
    if (start === -1) throw new Error(`Hero trace: passage [${spec.cite}] does not contain "${spec.from}"`);
    const toAt = text.indexOf(spec.to, start + spec.from.length);
    if (toAt === -1) throw new Error(`Hero trace: "${spec.to}" does not follow "${spec.from}" in passage [${spec.cite}]`);
    return {
      cite: spec.cite,
      tag: spec.tag,
      quote: text.slice(start, toAt + spec.to.length),
      form: passage.form,
      fiscalYear: passage.fiscal_year,
      section: passage.section,
      secUrl: passage.sec_url,
      accession: passage.accession,
    };
  });
  return {
    question: trace.question,
    ...scope,
    tickers: trace.tickers,
    filingCount: new Set(excerpts.map((excerpt) => excerpt.accession)).size,
    excerpts: excerpts.map(({ accession: _accession, ...excerpt }) => excerpt),
    href: `/demos/10k-kb/q/${trace.slug}/`,
  };
}
