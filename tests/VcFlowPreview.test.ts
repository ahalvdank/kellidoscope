import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import VcFlowPreview from "../src/components/VcFlowPreview.astro";
import { copyViolations } from "../scripts/copy-rules.mjs";
import {
  EXAMPLE_CRISPS,
  formatUsd,
  grossToNetBridge,
  irrTable,
  noteAtCap,
  sellThrough,
} from "../src/data/example-crisps";

const LABEL = "Synthetic CPG example · illustrative workflow (no real deal data)";
const PANELS = ["fact-basis", "method-selection", "valuation", "revenue-quality", "committee", "journal"] as const;
const MONEY = /\$\s?\d/;
const MONEY_ALL = /\$\d[\d,]*/g;

const render = async () => (await AstroContainer.create()).renderToString(VcFlowPreview);
const text = (html: string) =>
  html
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ");

/** Independent percent formatting for expectations: one decimal, hyphen-minus for negatives. */
const pct = (fraction: number) => `${(fraction * 100).toFixed(1)}%`;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Splits the rendered preview into the part before the first panel and each panel's HTML. */
function split(html: string): { head: string; panels: Record<string, string> } {
  const starts = [...html.matchAll(/data-vc-panel="([^"]+)"/g)];
  const panels: Record<string, string> = {};
  starts.forEach((m, i) => {
    panels[m[1]] = html.slice(m.index, starts[i + 1]?.index ?? html.length);
  });
  return { head: html.slice(0, starts[0]?.index ?? html.length), panels };
}

const panel = async (name: (typeof PANELS)[number]) => split(await render()).panels[name] ?? "";

describe("VcFlowPreview frame and tabs", () => {
  it("uses the VC frame label and title verbatim", async () => {
    const html = await render();
    expect(html).toContain(`aria-label="${LABEL}"`);
    expect(text(html)).toContain(LABEL);
    expect(text(html)).toContain("Example Crisps Co.");
  });

  it("has exactly six tabs in order with the agreed titles, ids and panels", async () => {
    const html = await render();
    const radios = html.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];
    expect(radios).toHaveLength(6);
    expect(radios.map((r) => r.match(/id="([^"]+)"/)![1])).toEqual([
      "vc-tab-fact-basis",
      "vc-tab-method-selection",
      "vc-tab-valuation",
      "vc-tab-revenue-quality",
      "vc-tab-committee",
      "vc-tab-journal",
    ]);
    for (const r of radios) expect(r).toContain('name="vc-tab"');
    expect(radios[0]).toMatch(/\bchecked\b/);
    for (const r of radios.slice(1)) expect(r).not.toMatch(/\bchecked\b/);
    const labels = [...html.matchAll(/<label[^>]*>([\s\S]*?)<\/label>/g)].map((m) => text(m[1]).trim());
    expect(labels).toEqual([
      "Fact basis",
      "Method selection",
      "Valuation",
      "Revenue quality",
      "Committee review",
      "Journal and lesson",
    ]);
    expect([...html.matchAll(/data-vc-panel="([^"]+)"/g)].map((m) => m[1])).toEqual([...PANELS]);
  });

  it("pairs each radio peer with its own panel (peer/a..f, hidden until checked, shown in print)", async () => {
    const html = await render();
    const radios = html.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];
    const letters = ["a", "b", "c", "d", "e", "f"];
    expect(radios).toHaveLength(letters.length);
    radios.forEach((r, i) => expect(r).toContain(`peer/${letters[i]}`));
    const panelTags = [...html.matchAll(/<div[^>]*data-vc-panel="[^"]+"[^>]*>/g)].map((m) => m[0]);
    expect(panelTags).toHaveLength(letters.length);
    panelTags.forEach((tag, i) => {
      expect(tag).toMatch(/\bhidden\b/);
      expect(tag).toContain(`peer-checked/${letters[i]}:block`);
      expect(tag).toContain("print:block");
    });
  });

  it("keeps radios keyboard-focusable (sr-only, never display:none) and styles label focus", async () => {
    const html = await render();
    for (const input of html.match(/<input[^>]*type="radio"[^>]*>/g) ?? []) {
      expect(input).toContain("sr-only");
      expect(input).not.toMatch(/hidden/);
    }
    expect(html).toMatch(/peer-focus-visible\/\w+:(ring|outline)/);
  });

  it("contains no <script>", async () => {
    expect(await render()).not.toMatch(/<script/i);
  });
});

describe("VcFlowPreview money appears only where the synthetic numbers live", () => {
  it("has no $ followed by a digit before the panels or in fact basis, method selection or committee", async () => {
    const { head, panels } = split(await render());
    expect(head).not.toMatch(MONEY);
    for (const name of ["fact-basis", "method-selection", "committee"]) {
      expect(panels[name], name).toBeDefined();
      expect(panels[name], name).not.toMatch(MONEY);
    }
  });

  it("journal money is exactly the amounts quoted in the synthetic journal data, nothing else", async () => {
    const t = text(await panel("journal"));
    const expected = new Set(JSON.stringify(EXAMPLE_CRISPS.journal).match(MONEY_ALL) ?? []);
    expect(new Set(t.match(MONEY_ALL) ?? [])).toEqual(expected);
    expect(t).not.toMatch(/\$\s+\d/);
  });

  it("valuation and revenue quality do show money", async () => {
    expect(await panel("valuation")).toMatch(MONEY);
    expect(await panel("revenue-quality")).toMatch(MONEY);
  });
});

describe("Fact basis tab", () => {
  it("fact table has the seven columns and 3 rows using each provenance label", async () => {
    const html = await panel("fact-basis");
    const heads = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => text(m[1]).trim());
    expect(heads).toEqual(["Fact", "Value", "Source document", "Page", "Date", "Exact quote", "Provenance"]);
    const bodyRows = html.match(/<tbody[\s\S]*?<\/tbody>/)?.[0].match(/<tr[\s>]/g) ?? [];
    expect(bodyRows).toHaveLength(3);
    for (const label of ["DOC-SOURCED", "WEB-VERIFIED", "UNVERIFIED"]) {
      expect(html.match(new RegExp(`>\\s*${label}\\s*<`, "g")) ?? []).toHaveLength(1);
    }
    expect(html).toContain("overflow-x-auto");
  });
});

describe("Method selection tab", () => {
  const rowsOf = (html: string) => [...html.matchAll(/<tr[^>]*data-method="([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g)];

  it("lists every method with applies yes/no and its reason", async () => {
    const rows = rowsOf(await panel("method-selection"));
    expect(rows.map((r) => r[1])).toEqual(EXAMPLE_CRISPS.methods.map((m) => m.method));
    rows.forEach(([, , body], i) => {
      const m = EXAMPLE_CRISPS.methods[i];
      const cells = [...body.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1]).trim());
      expect(cells[1]).toBe(m.applies ? "Yes" : "No");
      expect(cells[2]).toBe(m.reason);
      expect(cells[0]).toContain(m.method);
    });
  });

  it("marks only the recommended method", async () => {
    const rows = rowsOf(await panel("method-selection"));
    const marked = rows.filter(([, , body]) => /\bRecommended\b/.test(text(body))).map((r) => r[1]);
    expect(marked).toEqual([EXAMPLE_CRISPS.recommendedMethod]);
  });

  it("carries the VD-M2 caption verbatim", async () => {
    expect(text(await panel("method-selection"))).toContain(
      "It presents every method's result, flags methods that differ by more than 50%, and recommends one method with a justification rather than blending them.",
    );
  });
});

describe("Valuation tab", () => {
  const note = noteAtCap(EXAMPLE_CRISPS);

  it("shows the note conversion figures formatted from noteAtCap", async () => {
    const t = text(await panel("valuation"));
    expect(t).toMatch(new RegExp(`Conversion pre-money ${escape(formatUsd(note.conversionPreMoneyCents))}`));
    expect(t).toMatch(new RegExp(`Cap binds ${note.capBinds ? "Yes" : "No"}\\b`));
    expect(t).toMatch(new RegExp(`Ownership at the cap ${escape(pct(note.ownershipPct))}`));
    expect(t).toMatch(
      new RegExp(`Discount breakeven pre-money ${escape(formatUsd(note.discountBreakevenPreMoneyCents))}`),
    );
    expect(t).toMatch(new RegExp(`Accrued principal with PIK ${escape(formatUsd(note.accruedPrincipalCents))}`));
  });

  for (const years of [3, 5] as const) {
    it(`has a ${years}-year exit IRR table: one row per scenario, one IRR and proceeds per multiple`, async () => {
      const html = await panel("valuation");
      const table = html.match(new RegExp(`<table[^>]*data-irr-years="${years}"[\\s\\S]*?</table>`))?.[0] ?? "";
      expect(table).not.toBe("");
      expect(text(table.match(/<caption[\s\S]*?<\/caption>/)?.[0] ?? "").trim()).toBe(`${years}-year exit`);
      const expected = irrTable(EXAMPLE_CRISPS, years);
      const rows = [...table.matchAll(/<tr[^>]*data-scenario="([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g)];
      expect(rows).toHaveLength(EXAMPLE_CRISPS.revenueScenarios.length);
      rows.forEach(([, scenario, body], i) => {
        expect(scenario).toBe(expected[i].scenario);
        const irrs = [...body.matchAll(/data-irr="([^"]+)"[^>]*>([\s\S]*?)<\/td>/g)];
        const proceeds = [...body.matchAll(/data-proceeds="([^"]+)"[^>]*>([\s\S]*?)<\/td>/g)];
        expect(irrs).toHaveLength(EXAMPLE_CRISPS.exitMultiples.length);
        expect(proceeds).toHaveLength(EXAMPLE_CRISPS.exitMultiples.length);
        expected[i].byMultiple.forEach((cell, j) => {
          expect(Number(irrs[j][1])).toBe(cell.multiple);
          expect(text(irrs[j][2]).trim()).toBe(pct(cell.irr));
          expect(Number(proceeds[j][1])).toBe(cell.multiple);
          expect(text(proceeds[j][2]).trim()).toBe(formatUsd(cell.proceedsCents));
        });
      });
    });
  }

  it("wraps each IRR table in a horizontal scroll container", async () => {
    const html = await panel("valuation");
    for (const years of [3, 5]) {
      expect(html).toMatch(new RegExp(`<div[^>]*overflow-x-auto[^>]*>\\s*<table[^>]*data-irr-years="${years}"`));
    }
  });

  it("carries the VD-M3 and VD-M4 captions verbatim", async () => {
    const t = text(await panel("valuation"));
    expect(t).toContain(
      "For convertible notes it computes the valuation cap's implied range, discount breakeven, PIK interest, ownership at the cap and dilution from future rounds.",
    );
    expect(t).toContain(
      "It builds IRR sensitivity tables for 3- and 5-year exits and VC-method sensitivity tables across revenue scenarios and exit multiples.",
    );
  });
});

describe("Revenue quality tab", () => {
  it("shows shipments, scanner and sell-through for every month", async () => {
    const html = await panel("revenue-quality");
    const rows = [...html.matchAll(/<tr[^>]*data-month="([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g)];
    const ratios = sellThrough(EXAMPLE_CRISPS);
    expect(rows.map((r) => r[1])).toEqual(EXAMPLE_CRISPS.shipmentsByMonth.map((m) => m.month));
    rows.forEach(([, , body], i) => {
      const m = EXAMPLE_CRISPS.shipmentsByMonth[i];
      const cells = [...body.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1]).trim());
      expect(cells).toEqual([formatUsd(m.shipmentsCents), formatUsd(m.scannerCents), pct(ratios[i].ratio)]);
    });
  });

  it("bridges gross to net line by line", async () => {
    const t = text(await panel("revenue-quality"));
    const { grossCents, lines } = EXAMPLE_CRISPS.grossToNet;
    const bridge = grossToNetBridge(EXAMPLE_CRISPS);
    expect(t).toMatch(new RegExp(`Gross sales ${escape(formatUsd(grossCents))}`));
    for (const line of lines) {
      expect(t).toMatch(new RegExp(`${escape(line.label)} ${escape(formatUsd(-line.cents))}`));
    }
    expect(t).toMatch(new RegExp(`Net revenue ${escape(formatUsd(bridge.netCents))}`));
    expect(t).toMatch(new RegExp(`Net as % of gross ${escape(pct(bridge.netPctOfGross))}`));
  });

  it("carries the VD-M5 caption verbatim", async () => {
    expect(text(await panel("revenue-quality"))).toContain(
      "It checks revenue quality by comparing shipments with scanner sell-through and building a gross-to-net revenue bridge, and it normalizes EBITDA for quality-of-earnings adjustments as disclosures, not automated changes.",
    );
  });
});

describe("Committee review tab", () => {
  it("shows adversarial reviewer, associate and partner, each with a severity and a verdict, plus a combined verdict", async () => {
    const html = await panel("committee");
    const rows = [...html.matchAll(/data-committee-role="([^"]+)"([\s\S]*?)<\/(?:li|tr)>/g)];
    expect(rows.map((r) => r[1])).toEqual(["adversarial reviewer", "associate", "partner"]);
    for (const [, , body] of rows) {
      expect(text(body)).toMatch(/CRITICAL|WARNING|INFO/);
      expect(text(body)).toMatch(/\b(APPROVE|CONDITIONAL APPROVE|REJECT)\b/);
    }
    expect(text(html)).toMatch(/Combined verdict\W+CONDITIONAL APPROVE/);
  });

  it("the combined verdict is CONDITIONAL APPROVE given one CRITICAL and no REJECT in the committee rows", async () => {
    const html = await panel("committee");
    const rows = [...html.matchAll(/data-committee-role="[^"]+"([\s\S]*?)<\/(?:li|tr)>/g)].map((m) => text(m[1]));
    expect(rows).toHaveLength(3);
    const verdicts = rows.map((r) => r.match(/\b(CONDITIONAL APPROVE|APPROVE|REJECT)\b/)![1]);
    const criticals = rows.map((r) => (r.match(/CRITICAL/g) ?? []).length).reduce((a, b) => a + b, 0);
    expect(verdicts).not.toContain("REJECT");
    expect(criticals).toBe(1);
  });
});

describe("Journal and lesson tab", () => {
  const KEYS = ["stage", "hypotheses_considered", "dead_ends", "resolution", "principle", "generalization", "confidence"] as const;

  it("renders every journal entry's seven keys with its values, followed by the simulated reply", async () => {
    const html = await panel("journal");
    const entries = [...html.matchAll(/data-journal-entry="(\d+)"([\s\S]*?)data-journal-reply[^>]*>([\s\S]*?)<\/p>/g)];
    expect(entries).toHaveLength(EXAMPLE_CRISPS.journal.length);
    entries.forEach(([, index, body, reply], i) => {
      expect(Number(index)).toBe(i);
      const entry = EXAMPLE_CRISPS.journal[i];
      const keys = [...body.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>/g)].map((m) => text(m[1]).trim());
      expect(keys).toEqual([...KEYS]);
      const t = text(body);
      for (const key of KEYS) {
        const value = entry[key];
        for (const v of Array.isArray(value) ? value : [value]) expect(t).toContain(v);
      }
      expect(text(reply).trim()).toBe(`Andrew (simulated reply): ${entry.andrewReply}`);
    });
  });

  it("closes with a retrospective lesson drawn only from the entries' principles", async () => {
    const t = text(await panel("journal"));
    const lesson = t.match(/Retrospective lesson:(.*?)The model writes this journal/)?.[1] ?? "";
    expect(lesson).not.toBe("");
    for (const entry of EXAMPLE_CRISPS.journal) expect(lesson).toContain(entry.principle);
  });

  it("the caption says the journal is written by the model with my responses and the retrospective is run by hand so far", async () => {
    expect(text(await panel("journal"))).toContain(
      "The model writes this journal, with my responses; I have run the retrospective by hand so far.",
    );
  });
});

describe("VcFlowPreview copy", () => {
  it("does not display the verdict rule or claim pipeline mechanics", async () => {
    const t = text(await render());
    expect(t).not.toMatch(/Rule:|\d\+ CRITICAL|in order|at ingestion/);
  });

  it("passes the site copy rules, avoids 'sentiment' and names a plainly fictional company", async () => {
    const t = text(await render());
    expect(copyViolations(t, { rendered: true })).toEqual([]);
    expect(t).not.toMatch(/sentiment/i);
    expect(t).toContain("Example Crisps Co.");
  });
});
