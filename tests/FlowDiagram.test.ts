import { experimental_AstroContainer as AstroContainer } from "astro/container";
// Node environment: the Astro compiler fails its TextEncoder invariant under the jsdom environment,
// so the rendered HTML is parsed with jsdom directly. jsdom ships no types and @types/jsdom is not a
// dependency; only JSDOM(html).window.document is used.
// @ts-expect-error -- untyped module, see above
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import FlowDiagram from "../src/components/catalog/FlowDiagram.astro";
import { COPY_FLOW, DISCOVERY_DETAILED, DISCOVERY_HIGH, type FlowRow } from "../src/data/catalog/flows";

async function render(rows: FlowRow[], label = "Test flow"): Promise<Document> {
  const html = await (await AstroContainer.create()).renderToString(FlowDiagram, { props: { rows, label } });
  return (new JSDOM(html) as { window: { document: Document } }).window.document;
}

/** Node titles in DOM order. */
function titles(doc: Document): string[] {
  return [...doc.querySelectorAll("[data-node] [data-node-title]")].map((el) => el.textContent?.trim() ?? "");
}

describe("FlowDiagram", () => {
  it.each([
    ["COPY_FLOW", COPY_FLOW],
    ["DISCOVERY_HIGH", DISCOVERY_HIGH],
    ["DISCOVERY_DETAILED", DISCOVERY_DETAILED],
  ])("%s renders one <ol> per row and one node per input node", async (_name, rows) => {
    const doc = await render(rows);
    const ols = [...doc.querySelectorAll("ol")];
    expect(ols).toHaveLength(rows.length);
    ols.forEach((ol, i) => {
      expect(ol.querySelectorAll(":scope > li[data-node]")).toHaveLength(rows[i].nodes.length);
      // Nothing but node items sits directly inside a row list.
      expect(ol.children).toHaveLength(rows[i].nodes.length);
    });
    expect(doc.querySelectorAll("[data-node]")).toHaveLength(rows.flatMap((r) => r.nodes).length);
  });

  it("labels the figure and every row carries its data-direction", async () => {
    const doc = await render(COPY_FLOW, "Copy generation flow");
    expect(doc.querySelector("figure")?.getAttribute("aria-label")).toBe("Copy generation flow");
    const dirs = [...doc.querySelectorAll("ol")].map((ol) => ol.getAttribute("data-direction"));
    expect(dirs).toEqual(COPY_FLOW.map((r) => r.direction));
    expect(dirs).toContain("rtl");
  });

  it("keeps step order in the DOM for a right-to-left row (layout reverses, markup does not)", async () => {
    const rtlRow = COPY_FLOW.find((r) => r.direction === "rtl")!;
    const doc = await render([rtlRow]);
    expect(doc.querySelector("ol")?.getAttribute("data-direction")).toBe("rtl");
    expect(titles(doc)).toEqual(rtlRow.nodes.map((n) => n.title));
    // The whole flow reads steps 1 to N in order.
    const all = await render(COPY_FLOW);
    expect(titles(all)).toEqual(COPY_FLOW.flatMap((r) => r.nodes.map((n) => n.title)));
  });

  it("hides arrows and turn connectors from screen readers: one arrow per node pair, one turn per row gap", async () => {
    const doc = await render(COPY_FLOW);
    const arrows = doc.querySelectorAll("[data-arrow]");
    const pairs = COPY_FLOW.reduce((sum, r) => sum + r.nodes.length - 1, 0);
    expect(arrows).toHaveLength(pairs);
    const turns = doc.querySelectorAll("[data-turn]");
    expect(turns).toHaveLength(COPY_FLOW.length - 1);
    for (const el of [...arrows, ...turns]) expect(el.getAttribute("aria-hidden")).toBe("true");
  });

  it("renders tags as pills and a gate as a note with its pass and fail lines", async () => {
    const doc = await render(COPY_FLOW);
    const tagged = COPY_FLOW.flatMap((r) => r.nodes).filter((n) => n.tag);
    expect(doc.querySelectorAll("[data-tag]")).toHaveLength(tagged.length);
    const gate = doc.querySelector("[data-gate]");
    expect(gate?.textContent).toContain("Move to Step 5");
    expect(gate?.textContent).toContain("Send feedback back to Steps 2 and 3");
  });

  it("marks faded rows and keeps the 820 px stacking breakpoint", async () => {
    const doc = await render(COPY_FLOW);
    const faded = [...doc.querySelectorAll("[data-row]")].map((r) => r.hasAttribute("data-faded"));
    expect(faded).toEqual(COPY_FLOW.map((r) => r.faded === true));
    expect(doc.querySelector("ol")?.className).toContain("min-[820px]:flex-row");
  });

  it("refuses a row wider than three nodes, which the column layout cannot place", async () => {
    const wide: FlowRow = { ...COPY_FLOW[0], nodes: [...COPY_FLOW[0].nodes, ...COPY_FLOW[1].nodes] };
    const container = await AstroContainer.create();
    await expect(container.renderToString(FlowDiagram, { props: { rows: [wide], label: "Too wide" } })).rejects.toThrow(
      /at most 3 nodes/,
    );
  });
});
