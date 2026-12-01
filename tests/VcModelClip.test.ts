import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import VcModelClip from "../src/components/VcModelClip.astro";

const CAPTION =
  "Screen recording of the synthetic Example Crisps workbook: assumptions, VC method, IRR sensitivity and revenue quality. Every number is invented.";

describe("VcModelClip", () => {
  it("renders nothing when there is no clip URL", async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(VcModelClip, { props: { src: null } });
    expect(html.trim()).toBe("");
  });

  it("renders the video with poster, the verbatim caption and no autoplay inside a ProductFrame", async () => {
    const container = await AstroContainer.create();
    const src = "/media/vc-model-clip.mp4";
    const poster = "/media/vc-model-clip-poster.jpg";
    const html = await container.renderToString(VcModelClip, { props: { src, poster } });
    expect(html).toContain('data-slot="vc-model-clip"');
    expect(html).toContain(`src="${src}"`);
    expect(html).toContain(`poster="${poster}"`);
    for (const attr of ["playsinline", "muted", "controls", 'preload="metadata"']) expect(html).toContain(attr);
    expect(html).not.toMatch(/autoplay|\bloop\b/);
    expect(html).toMatch(new RegExp(`<figcaption[^>]*>\\s*${CAPTION.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*</figcaption>`));
    expect(html).toContain('role="group"');
    expect(html.indexOf('role="group"')).toBeLessThan(html.indexOf("<video"));
  });

  it("omits the poster attribute when none is given", async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(VcModelClip, { props: { src: "/media/x.mp4" } });
    expect(html).not.toContain("poster=");
  });
});
