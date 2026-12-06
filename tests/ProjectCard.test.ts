import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import ProjectCard from "../src/components/ProjectCard.astro";

const BASE = {
  name: "Blind-tasting game",
  summary: "A summary.",
  links: [{ label: "Play it", href: "blindTastingApp" }],
  size: "secondary" as const,
};
const render = async (props: Record<string, unknown>) =>
  (await AstroContainer.create()).renderToString(ProjectCard, { props: { ...BASE, ...props } });

describe("ProjectCard clip trigger", () => {
  const THUMB = "/media/blind-tasting-thumb.jpg";
  const triggers = (html: string) => html.match(/<a\b[^>]*data-clip-open[^>]*>/g) ?? [];

  it("renders no trigger and no video when the card has no clip", async () => {
    const html = await render({ thumbnail: THUMB });
    expect(triggers(html)).toHaveLength(0);
    expect(html).not.toContain("<video");
  });

  it("puts a 'Watch demo' trigger in the card's action row, not over the thumbnail, that links to the clip file and carries its caption", async () => {
    const html = await render({
      thumbnail: THUMB,
      recording: { src: "/media/x.mp4", poster: "/media/x-poster.jpg", caption: "Screen recording of the thing." },
    });
    const [trigger] = triggers(html);
    expect(triggers(html)).toHaveLength(1);
    expect(trigger).toContain('href="/media/x.mp4"');
    expect(trigger).toContain('aria-haspopup="dialog"');
    expect(trigger).toContain('data-clip-title="Blind-tasting game screen recording"');
    expect(trigger).toContain('data-clip-poster="/media/x-poster.jpg"');
    expect(trigger).toContain('data-clip-caption="Screen recording of the thing."');
    // No video element on the card: the clip loads only inside the modal.
    expect(html).not.toContain("<video");
    // The screenshot stays clear of overlays (they hid UI text on phones); the trigger sits in the action row below the title.
    expect(html.indexOf("<img")).toBeLessThan(html.indexOf("<h3"));
    expect(html.indexOf("<h3")).toBeLessThan(html.indexOf("data-clip-open"));
    expect(html).not.toContain("absolute bottom-3 left-3");
  });

  it("gives each card's trigger a distinct accessible name", async () => {
    const name = (html: string) => html.match(/<a\b[^>]*data-clip-open[^>]*>([\s\S]*?)<\/a>/)![1].replace(/<span[^>]*aria-hidden[^>]*>[^<]*<\/span>/, "").replace(/<[^>]+>/g, "").trim();
    const a = await render({ name: "Blind-tasting game", thumbnail: THUMB, recording: { src: "/a.mp4", poster: null, caption: "a" } });
    const b = await render({ name: "Wine journal", thumbnail: THUMB, recording: { src: "/b.mp4", poster: null, caption: "b" } });
    expect(name(a)).toBe("Watch demo: Blind-tasting game");
    expect(name(b)).toBe("Watch demo: Wine journal");
  });

  it("falls back to a text trigger when the card has a clip but no thumbnail", async () => {
    const html = await render({ thumbnail: null, recording: { src: "/media/x.mp4", poster: null, caption: "c" } });
    expect(html).not.toContain("<img");
    expect(triggers(html)).toHaveLength(1);
    // An empty poster renders as a bare attribute, which the modal script reads as "no poster".
    expect(triggers(html)[0]).toMatch(/\sdata-clip-poster(\s|>|="")/);
  });
});

describe("ProjectCard layout", () => {
  it("renders the metric above the h3", async () => {
    const html = await render({ metric: "57 samples" });
    expect(html).toMatch(/<p[^>]*>\s*57 samples\s*<\/p>/);
    expect(html.indexOf("57 samples")).toBeLessThan(html.indexOf("<h3"));
  });

  it("renders the thumbnail <img> when the file exists under public/", async () => {
    const html = await render({ thumbnail: "/media/blind-tasting-thumb.jpg", thumbnailAlt: "A blind-tasting round" });
    expect(html).toMatch(/<img[^>]*src="\/media\/blind-tasting-thumb\.jpg"[^>]*>/);
    expect(html).toContain('alt="A blind-tasting round"');
    expect(html.indexOf("<img")).toBeLessThan(html.indexOf("<h3"));
  });

  it.each([
    ["a missing file", "/media/does-not-exist.jpg"],
    ["null", null],
    ["a '..' path", "/media/../media/blind-tasting-thumb.jpg"],
  ])("renders no <img> for %s", async (_label, thumbnail) => {
    const html = await render({ thumbnail });
    expect(html).not.toContain("<img");
  });

  it("gives the first link the primary button class and later links the text-link class", async () => {
    const html = await render({
      links: [
        { label: "Play it", href: "blindTastingApp" },
        { label: "Code", href: "/projects/10k-kb" },
      ],
    });
    const anchors = html.match(/<a\b[^>]*>/g)!;
    expect(anchors).toHaveLength(2);
    expect(anchors[0]).toMatch(/class="[^"]*\bbg-editorial-btn\b[^"]*\bpx-3\b/);
    expect(anchors[0]).toMatch(/\brounded-md\b/);
    expect(anchors[1]).not.toContain("bg-editorial-btn");
    expect(anchors[1]).toMatch(/class="[^"]*hover:underline/);
  });
});

describe("ProjectCard class-tasting links", () => {
  it("renders 'Try demo' as the counted primary button, then 'Overview' as a text link", async () => {
    const html = await render({
      name: "Class tasting",
      links: [
        { label: "Try demo", href: "classTastingDemo", event: "demo-class" },
        { label: "Overview", href: "classTastingApp" },
      ],
    });
    const anchors = html.match(/<a\b[^>]*>[^<]*/g)!;
    expect(anchors).toHaveLength(2);
    expect(anchors[0]).toContain('href="https://class-tasting.kellidoscope.com/demo"');
    expect(anchors[0]).toContain('data-goatcounter-click="demo-class"');
    expect(anchors[0]).toContain("bg-editorial-btn");
    expect(anchors[0]).toContain("Try demo");
    expect(anchors[1]).toContain('href="https://class-tasting.kellidoscope.com"');
    expect(anchors[1]).not.toContain("data-goatcounter-click");
    expect(anchors[1]).toContain("Overview");
  });
});


describe("ProjectCard feature card with entries", () => {
  const ENTRIES = [
    { name: "3D cellar", summary: "Cellar.", status: "Live demo", anchor: "cellar" },
    { name: "Wine atlas", summary: "Atlas.", status: "Live", anchor: "atlas" },
    { name: "Map prints", summary: "Prints.", status: "Studio live · ordering off", anchor: "prints" },
    { name: "Sommelier", summary: "Sommelier.", status: "In development", anchor: "sommelier" },
  ];
  const feature = (props: Record<string, unknown> = {}) =>
    render({ name: "Wine journal & 3D atlas", summary: undefined, entries: ENTRIES, page: "/projects/wine-platform", size: "feature", ...props });

  it("links each entry to its section of the case study and shows its status", async () => {
    const html = await feature();
    const hrefs = [...html.matchAll(/<a\b[^>]*href="(\/projects\/wine-platform\/#[^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual(["/projects/wine-platform/#cellar", "/projects/wine-platform/#atlas", "/projects/wine-platform/#prints", "/projects/wine-platform/#sommelier"]);
    for (const entry of ENTRIES) {
      expect(html).toContain(entry.name);
      expect(html).toContain(entry.status);
    }
  });

  it("colours only live parts green", async () => {
    const html = await feature();
    expect(html).toMatch(/text-emerald-800[^>]*>Live demo</);
    expect(html).toMatch(/text-slate-600[^>]*>In development</);
    expect(html).toMatch(/text-slate-600[^>]*>Studio live · ordering off</);
  });

  it("lays the card out as a row from the sm breakpoint and stacks below it", async () => {
    const html = await feature({ thumbnail: "/media/wine-journal-thumb.jpg" });
    expect(html).toMatch(/<article\b[^>]*class="[^"]*\bsm:flex-row\b/);
    expect(html).toMatch(/<article\b[^>]*class="[^"]*\bflex-col\b/);
  });

  it("names the clip trigger after the renamed card", async () => {
    const html = await feature({ thumbnail: "/media/wine-journal-thumb.jpg", recording: { src: "/b.mp4", poster: null, caption: "b" } });
    // Astro writes the ampersand as a numeric entity.
    expect(html).toMatch(/data-clip-title="Wine journal &(?:amp|#38); 3D atlas screen recording"/);
  });

  it("a horizontal secondary card is a row from sm too, and a flagship never is", async () => {
    expect(await render({ thumbnail: "/media/blind-tasting-thumb.jpg", horizontal: true })).toMatch(/<article\b[^>]*class="[^"]*\bsm:flex-row\b/);
    expect(await render({ size: "flagship", thumbnail: "/media/blind-tasting-thumb.jpg" })).not.toContain("sm:flex-row");
  });
});

describe("ProjectCard dark-mode dimming", () => {
  const THUMB = "/media/blind-tasting-thumb.jpg";
  const img = (html: string) => html.match(/<img\b[^>]*>/)![0];

  it("leaves the image unfiltered by default (dark captures stay as they are)", async () => {
    expect(img(await render({ thumbnail: THUMB }))).not.toContain("dim-in-dark");
  });

  it("dims a stark white capture in dark when the card opts in", async () => {
    expect(img(await render({ thumbnail: THUMB, dimInDark: true }))).toMatch(/class="[^"]*\bdim-in-dark\b/);
  });
});
