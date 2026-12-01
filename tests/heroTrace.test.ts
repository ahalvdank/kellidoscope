import { describe, expect, it } from "vitest";
import { buildHeroTrace, HERO_TRACE, normalizeFilingText } from "../src/lib/heroTrace";
import { getTrace } from "../src/data/traces";
import type { Passage, Trace } from "../src/data/types";

const passage = (cite: number, match: string, accession = `acc-${cite}`): Passage =>
  ({
    cite,
    included: true,
    form: "10-K",
    fiscal_year: 2020 + cite,
    section: "Item 1A Risk Factors",
    accession,
    sec_url: `https://www.sec.gov/${cite}`,
    context: { before: "", match, after: "" },
  }) as Passage;

const fakeTrace = (passages: Passage[]): Trace =>
  ({ slug: "fake", question: "Q?", tickers: ["X"], passages }) as Trace;

describe("normalizeFilingText", () => {
  it("drops a page-number footer and collapses whitespace", () => {
    expect(normalizeFilingText("target products \n\n23\n\n\nand services")).toBe("target products and services");
  });

  it("keeps numbers that are part of a sentence", () => {
    expect(normalizeFilingText("a $4.5 billion charge in 2026")).toBe("a $4.5 billion charge in 2026");
  });
});

describe("buildHeroTrace on the real NVIDIA trace", () => {
  const view = buildHeroTrace(getTrace(HERO_TRACE.slug), HERO_TRACE.rows);

  it("quotes the FY2022 and FY2026 10-K risk factors verbatim", () => {
    const [prospective, realized] = view.excerpts;
    expect(prospective).toMatchObject({ cite: 1, fiscalYear: 2022, form: "10-K", section: "Item 1A Risk Factors" });
    expect(prospective.quote).toBe(
      "The increasing focus on the strategic importance of AI technologies may result in additional regulatory restrictions that target products and services capable of enabling or facilitating AI",
    );
    expect(realized).toMatchObject({ cite: 2, fiscalYear: 2026, form: "10-K", section: "Item 1A Risk Factors" });
    expect(realized.quote).toBe(
      "we incurred a $4.5 billion charge in the first quarter of fiscal year 2026 associated with H20 for excess inventory and purchase obligations",
    );
  });

  it("says what the excerpts cover and that the full trace covers more", () => {
    expect(view.scope).toBe("Export controls");
    expect(view.scopeNote).toContain("customer concentration");
    expect(getTrace(HERO_TRACE.slug).question).toContain("customer concentration");
  });

  it("uses the trace's own question and counts two filings", () => {
    expect(view.question).toBe(getTrace(HERO_TRACE.slug).question);
    expect(view.filingCount).toBe(2);
    expect(view.href).toBe("/demos/10k-kb/q/nvda-export-control-risk-fy22-fy26/");
  });
});

describe("buildHeroTrace failure modes", () => {
  const spec = { cite: 1, tag: "T", from: "alpha", to: "gamma" };

  it("throws when the cite has no passage", () => {
    expect(() => buildHeroTrace(fakeTrace([]), [spec])).toThrow("no passage with cite [1]");
  });

  it("throws when the start words are missing", () => {
    expect(() => buildHeroTrace(fakeTrace([passage(1, "beta gamma")]), [spec])).toThrow('does not contain "alpha"');
  });

  it("throws when the end words come before the start words", () => {
    expect(() => buildHeroTrace(fakeTrace([passage(1, "gamma beta alpha")]), [spec])).toThrow('"gamma" does not follow "alpha"');
  });

  it("counts excerpts from one filing once", () => {
    const view = buildHeroTrace(fakeTrace([passage(1, "alpha beta gamma", "same"), passage(2, "alpha x gamma", "same")]), [
      spec,
      { ...spec, cite: 2 },
    ]);
    expect(view.filingCount).toBe(1);
    expect(view.excerpts.map((e) => e.quote)).toEqual(["alpha beta gamma", "alpha x gamma"]);
  });
});
