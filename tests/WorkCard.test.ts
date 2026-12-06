import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import WorkCard from "../src/components/WorkCard.astro";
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

describe("WorkCard", () => {
  const PROPS = {
    name: "Portfolio manager",
    summary: "A summary.",
    metric: "Daily use since spring 2025",
    status: "Human-in-the-loop",
    links: [
      { label: "Case study", href: "/projects/portfolio-manager" },
      { label: "Code", href: "blindTastingRepo" },
    ],
  };

  it("renders the metric, the status, the name, the summary and links that name the system to screen readers", async () => {
    const html = await (await container()).renderToString(WorkCard, { props: PROPS });
    for (const text of ["Daily use since spring 2025", "Human-in-the-loop", "Portfolio manager", "A summary."]) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/<a href="\/projects\/portfolio-manager"[^>]*bg-editorial-btn[^>]*>\s*Case study<span class="sr-only"[^>]*>: Portfolio manager<\/span>\s*→/);
    expect(html).toMatch(/<a href="https:\/\/github\.com\/ahalvdank\/blind-tasting-public" target="_blank" rel="noopener noreferrer"[^>]*>\s*Code<span class="sr-only"[^>]*>: Portfolio manager<\/span>\s*↗/);
  });

  it("draws no diagram and no list: the detail lives on the case study", async () => {
    const html = await (await container()).renderToString(WorkCard, { props: PROPS });
    expect(html).not.toMatch(/<(figure|ul|ol)\b/);
  });
});

describe("WorkCard preview", () => {
  const PROPS = { name: "Portfolio manager", summary: "A summary.", links: [{ label: "Case study", href: "/projects/portfolio-manager" }] };
  const imgs = (html: string) => html.match(/<img\b[^>]*>/g) ?? [];

  it("pairs a light and a dark capture with light-only / dark-only, and dims neither", async () => {
    const html = await (await container()).renderToString(WorkCard, {
      props: { ...PROPS, thumbnail: "/media/a-light.jpg", thumbnailDark: "/media/a-dark.jpg", thumbnailAlt: "A view" },
    });
    const [light, dark] = imgs(html);
    expect(imgs(html)).toHaveLength(2);
    expect(light).toMatch(/src="\/media\/a-light\.jpg"/);
    expect(light).toMatch(/class="[^"]*\blight-only\b/);
    expect(dark).toMatch(/src="\/media\/a-dark\.jpg"/);
    expect(dark).toMatch(/class="[^"]*\bdark-only\b/);
    for (const img of [light, dark]) {
      expect(img).toContain('alt="A view"');
      expect(img).toContain('width="1280"');
      expect(img).toContain('height="560"');
      expect(img).not.toContain("dim-in-dark");
    }
  });

  it("dims a single capture in dark only when the card opts in", async () => {
    const plain = await (await container()).renderToString(WorkCard, { props: { ...PROPS, thumbnail: "/media/a.jpg" } });
    expect(imgs(plain)).toHaveLength(1);
    expect(imgs(plain)[0]).not.toContain("dim-in-dark");
    expect(imgs(plain)[0]).not.toMatch(/light-only|dark-only/);
    const dimmed = await (await container()).renderToString(WorkCard, { props: { ...PROPS, thumbnail: "/media/a.jpg", dimInDark: true } });
    expect(imgs(dimmed)[0]).toMatch(/class="[^"]*\bdim-in-dark\b/);
  });

  it("renders no image strip without a thumbnail", async () => {
    const html = await (await container()).renderToString(WorkCard, { props: PROPS });
    expect(imgs(html)).toHaveLength(0);
  });
});
