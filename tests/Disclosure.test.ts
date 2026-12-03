import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import Disclosure from "../src/components/Disclosure.astro";

async function render(): Promise<string> {
  const container = await AstroContainer.create();
  return container.renderToString(Disclosure, { props: { summary: "Click for more" }, slots: { default: "<p>Hidden text</p>" } });
}

describe("Disclosure", () => {
  it("renders a closed native details with its summary and keeps the content in the HTML", async () => {
    const html = await render();
    expect(html).toMatch(/<details\b(?![^>]*\sopen[\s=>])[^>]*>/);
    expect(html).toMatch(/<summary\b[^>]*>\s*Click for more\s*<\/summary>/);
    expect(html).toContain("<p>Hidden text</p>");
    expect(html).not.toContain("<script");
  });

  it("shows a visible keyboard focus and opens its content on paper without the click label", async () => {
    const html = await render();
    const summary = html.match(/<summary\b[^>]*>/)?.[0] ?? "";
    expect(summary).toContain("focus-visible:outline");
    // The click label leaves paper only where ::details-content can print the closed content.
    expect(summary).toContain("print:supports-[selector(::details-content)]:hidden");
    expect(summary).not.toMatch(/(^|\s)print:hidden(\s|")/);
    expect(html).toContain("::details-content]:[content-visibility:visible]");
  });
});
