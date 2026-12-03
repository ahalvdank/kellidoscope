import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import SystemCard from "../src/components/SystemCard.astro";
import SystemSchematic from "../src/components/SystemSchematic.astro";

const SCHEMATIC = {
  label: "Pipeline from A to C",
  stages: [
    { title: "Inputs", detail: "Raw files" },
    { title: "Agents", nodes: ["Drafter", "Critic"] },
    { title: "Human approval", highlight: true },
  ],
  footer: "4 before and 4 after",
};

const container = async () => AstroContainer.create();

describe("SystemSchematic", () => {
  it("lists the stages in order as text inside a labelled figure, with arrows hidden from screen readers", async () => {
    const html = await (await container()).renderToString(SystemSchematic, { props: SCHEMATIC });
    expect(html).toMatch(/<figure[^>]*aria-label="Pipeline from A to C"/);
    const order = ["Inputs", "Raw files", "Agents", "Drafter", "Critic", "Human approval"].map((t) => html.indexOf(t));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // One arrow between each pair of stages, never read aloud.
    expect(html.match(/<span aria-hidden="true"[^>]*>\s*↓\s*<\/span>/g)).toHaveLength(2);
    expect(html).toMatch(/<figcaption[^>]*>\s*4 before and 4 after\s*<\/figcaption>/);
  });

  it("marks only the highlighted stage with the accent border", async () => {
    const html = await (await container()).renderToString(SystemSchematic, { props: SCHEMATIC });
    expect(html.match(/border-editorial-accent/g)).toHaveLength(1);
    expect(html.indexOf("border-editorial-accent")).toBeGreaterThan(html.indexOf("Critic"));
  });
});

describe("SystemCard", () => {
  const PROPS = {
    name: "Portfolio manager",
    summary: "A summary.",
    metric: "Daily use since spring 2025",
    status: "Human-in-the-loop.",
    schematic: SCHEMATIC,
    links: [
      { label: "Case study", href: "/projects/portfolio-manager" },
      { label: "Code", href: "blindTastingRepo" },
    ],
  };

  it("renders the metric and status pills, the name, the summary, the schematic and the links", async () => {
    const html = await (await container()).renderToString(SystemCard, { props: PROPS });
    for (const text of ["Daily use since spring 2025", "Human-in-the-loop.", "Portfolio manager", "A summary.", "Pipeline from A to C"]) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/<a href="\/projects\/portfolio-manager"[^>]*bg-editorial-accent[^>]*>\s*Case study<span class="sr-only"[^>]*>: Portfolio manager<\/span>\s*→/);
    expect(html).toMatch(/<a href="https:\/\/github\.com\/ahalvdank\/blind-tasting-public" target="_blank" rel="noopener noreferrer"[^>]*>\s*Code<span class="sr-only"[^>]*>: Portfolio manager<\/span>\s*↗/);
  });

  it("puts the schematic first on phones and second from lg up", async () => {
    const html = await (await container()).renderToString(SystemCard, { props: PROPS });
    expect(html).toMatch(/class="order-1[^"]*lg:order-2/);
    expect(html).toMatch(/class="order-2[^"]*lg:order-1/);
  });

  it("omits the schematic panel when the card has none", async () => {
    const html = await (await container()).renderToString(SystemCard, { props: { ...PROPS, schematic: undefined } });
    expect(html).not.toContain("<figure");
  });
});
