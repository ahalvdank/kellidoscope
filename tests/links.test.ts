import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isExternal, resolveHref } from "../src/lib/links";
import { siteConfig } from "../src/data/siteConfig";

describe("resolveHref", () => {
  it("keeps a site path", () => {
    expect(resolveHref("/projects/10k-kb")).toBe("/projects/10k-kb");
  });

  it("maps a siteConfig key to its URL", () => {
    expect(resolveHref("blindTastingRepo")).toBe(siteConfig.blindTastingRepo);
    expect(resolveHref("cellarApp")).toBe("https://cellar.kellidoscope.com");
    expect(resolveHref("classTastingApp")).toBe("https://class-tasting.kellidoscope.com");
    expect(resolveHref("classTastingDemo")).toBe("https://class-tasting.kellidoscope.com/demo");
  });

  it("rejects a raw URL or an unknown key", () => {
    expect(() => resolveHref("https://example.com")).toThrow(/neither a site path nor a siteConfig key/);
    expect(() => resolveHref("nope")).toThrow(/"nope"/);
    expect(() => resolveHref("toString")).toThrow();
  });

  it("rejects a siteConfig key that has no URL yet", () => {
    expect(() => resolveHref("systemClipUrl", { ...siteConfig, systemClipUrl: null })).toThrow(/not set yet/);
  });
});

describe("home copy site paths", () => {
  /** The page file for a site path, ignoring a trailing slash and any #fragment; null when none exists. */
  const pageFile = (href: string): string | null => {
    const path = href.split("#")[0].replace(/\/$/, "");
    return [`src/pages${path}.astro`, `src/pages${path}/index.astro`].find((file) => existsSync(file)) ?? null;
  };
  const paths = [...readFileSync("content/copy-home.md", "utf8").matchAll(/^\s+href: (\/\S*)$/gm)].map((m) => m[1]);

  it("links to both McMaster case studies", () => {
    expect(paths).toContain("/projects/catalog-pipelines");
    expect(paths).toContain("/projects/segmentation-dashboard/#dashboard");
  });

  it("every site path in copy-home.md is a page in src/pages", () => {
    expect(paths.filter((path) => pageFile(path) === null)).toEqual([]);
  });

  it("every #fragment in copy-home.md names an id set on its page", () => {
    const withFragment = paths.filter((path) => path.includes("#"));
    expect(withFragment).toContain("/projects/segmentation-dashboard/#dashboard");
    for (const path of withFragment) {
      const id = path.split("#")[1];
      expect(readFileSync(pageFile(path)!, "utf8"), path).toContain(`id="${id}"`);
    }
  });
});

describe("isExternal", () => {
  it("is true only for http(s) URLs", () => {
    expect(isExternal("https://github.com/ahalvdank")).toBe(true);
    expect(isExternal("/projects/10k-kb")).toBe(false);
  });
});
