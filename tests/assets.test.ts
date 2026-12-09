import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { statSync } from "node:fs";
import { assertPublicAsset, assertPublicAssets, publicAssetExists, resolveClip, resolvePreview } from "../src/lib/assets";
import { siteConfig } from "../src/data/siteConfig";

describe("publicAssetExists", () => {
  it("is true for public/media/kb-explorer-poster.jpg", () => {
    expect(publicAssetExists("/media/kb-explorer-poster.jpg")).toBe(true);
  });

  it.each([null, undefined, "", "/media/nope.jpg", "../package.json", "/media/../../package.json"])(
    "is false for %j",
    (path) => {
      expect(publicAssetExists(path)).toBe(false);
    },
  );
});

describe("assertPublicAsset", () => {
  it("passes for null and for a file that exists", () => {
    expect(() => assertPublicAsset(null)).not.toThrow();
    expect(() => assertPublicAsset("/media/kb-explorer-poster.jpg")).not.toThrow();
  });

  it("throws for a set path whose file is missing", () => {
    expect(() => assertPublicAsset("/media/nope.jpg")).toThrow("Missing media file: /media/nope.jpg");
  });
});

describe("assertPublicAssets", () => {
  it("passes when every path is null or exists, and names the first missing one", () => {
    expect(() => assertPublicAssets(null, "/media/kb-explorer-poster.jpg")).not.toThrow();
    expect(() => assertPublicAssets(null, "/media/nope.jpg", "/media/nope2.jpg")).toThrow(
      "Missing media file: /media/nope.jpg",
    );
  });
});

describe("resolvePreview", () => {
  it("returns the siteConfig value for a known key and null for an unset one", () => {
    expect(resolvePreview("classTastingPreview", { ...siteConfig, classTastingPreview: "/media/x.jpg" })).toBe("/media/x.jpg");
    expect(resolvePreview("classTastingPreview", { ...siteConfig, classTastingPreview: null })).toBeNull();
    expect(resolvePreview("classTastingPreview")).toBe("/media/class-tasting-thumb.jpg");
  });

  it("throws for an unknown key or a key that is not a preview", () => {
    expect(() => resolvePreview("blindTastingPrevew")).toThrow('"blindTastingPrevew"');
    expect(() => resolvePreview("cellarApp")).toThrow('"cellarApp"');
  });

  it("every case-study card and product tile in copy-home.md, and every wine app card, names a preview key that resolves to a real file", () => {
    const home = readFileSync("content/copy-home.md", "utf8");
    const wine = readFileSync("content/copy-wine-platform.md", "utf8");
    const keys = [...home.matchAll(/^\s+preview: (\S+)$/gm)].map((m) => m[1]);
    expect(keys).toEqual(["catalogQaPreview", "vcDiligencePreview", "filingsKbPreview", "portfolioPreview", "cellarPreview", "classTastingPreview", "blindTastingPreview"]);
    const wineKeys = [...wine.matchAll(/^\s+preview: (\S+)$/gm)].map((m) => m[1]);
    expect(wineKeys).toEqual(["cellarPreview", "classTastingPreview", "blindTastingPreview"]);
    const portraitKeys = [...wine.matchAll(/^\s+previewPortrait: (\S+)$/gm)].map((m) => m[1]);
    expect(portraitKeys).toEqual(["classTastingPortraitPreview", "blindTastingPortraitPreview"]);
    for (const key of [...keys, ...portraitKeys]) {
      expect(() => resolvePreview(key)).not.toThrow();
      expect(publicAssetExists(resolvePreview(key)), key).toBe(true);
    }
    expect([...home.matchAll(/^\s+previewAlt: /gm)]).toHaveLength(7);
    expect([...wine.matchAll(/^\s+previewAlt: /gm)]).toHaveLength(3);
  });
});

describe("resolveClip", () => {
  it("returns the clip and its poster for a set key, and null for an unset one", () => {
    const config = { ...siteConfig, cellarClip: "/media/c.mp4", cellarClipPoster: "/media/c.jpg" };
    expect(resolveClip("cellarClip", config)).toEqual({ src: "/media/c.mp4", poster: "/media/c.jpg" });
    expect(resolveClip("cellarClip", { ...siteConfig, cellarClip: null })).toBeNull();
  });

  it("throws for an unknown key, a poster key or a key that is not a clip", () => {
    expect(() => resolveClip("blindTastingClp")).toThrow('"blindTastingClp"');
    expect(() => resolveClip("blindTastingClipPoster")).toThrow('"blindTastingClipPoster"');
    expect(() => resolveClip("systemClipUrl")).toThrow('"systemClipUrl"');
  });

  it("every clip key on the wine platform page resolves and has a caption, and the home page carries none", () => {
    const wine = readFileSync("content/copy-wine-platform.md", "utf8");
    const keys = [...wine.matchAll(/^\s+clip: (\S+)$/gm)].map((m) => m[1]);
    expect(keys).toEqual(["cellarClip", "classTastingClip", "blindTastingClip"]);
    for (const key of keys) expect(() => resolveClip(key)).not.toThrow();
    expect([...wine.matchAll(/^\s+clipCaption: /gm)]).toHaveLength(3);
    expect(readFileSync("content/copy-home.md", "utf8")).not.toMatch(/^\s+clip: /m);
  });

  it("ships the configured blind-tasting clip, poster and thumbnail, the clip under 5,000,000 bytes", () => {
    const clip = resolveClip("blindTastingClip");
    expect(clip).not.toBeNull();
    for (const path of [clip!.src, clip!.poster, siteConfig.blindTastingPreview]) expect(publicAssetExists(path)).toBe(true);
    const bytes = statSync(join("public", clip!.src)).size;
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(5_000_000);
  });

  it("ships the configured wine-journal clip and poster, and the wine card's 3D cellar image, the clip under 5,000,000 bytes", () => {
    const clip = resolveClip("cellarClip");
    expect(clip).toEqual({ src: "/media/wine-journal-clip.mp4", poster: "/media/wine-journal-clip-poster.jpg" });
    expect(siteConfig.cellarPreview).toBe("/media/wine-cellar-3d.jpg");
    for (const path of [clip!.src, clip!.poster, siteConfig.cellarPreview]) expect(publicAssetExists(path)).toBe(true);
    const bytes = statSync(join("public", clip!.src)).size;
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(5_000_000);
    expect(jpegSize(join("public", siteConfig.cellarPreview!))).toEqual({ width: 1200, height: 750 });
  });

  it("ships the configured class-tasting clip, poster and 1280x720 thumbnail, the clip under 5,000,000 bytes", () => {
    const clip = resolveClip("classTastingClip");
    expect(clip).toEqual({ src: "/media/class-tasting-clip.mp4", poster: "/media/class-tasting-clip-poster.jpg" });
    for (const path of [clip!.src, clip!.poster, siteConfig.classTastingPreview]) expect(publicAssetExists(path)).toBe(true);
    const bytes = statSync(join("public", clip!.src)).size;
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(5_000_000);
    expect(jpegSize(join("public", siteConfig.classTastingPreview!))).toEqual({ width: 1280, height: 720 });
  });

  it("ships the configured VC workbook clip and poster, the clip under 5,000,000 bytes", () => {
    const clip = resolveClip("vcModelClip");
    expect(clip).toEqual({ src: "/media/vc-model-clip.mp4", poster: "/media/vc-model-clip-poster.jpg" });
    for (const path of [clip!.src, clip!.poster]) expect(publicAssetExists(path)).toBe(true);
    const bytes = statSync(join("public", clip!.src)).size;
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(5_000_000);
  });
});

/** Width and height from a baseline or progressive JPEG's SOF marker. */
function jpegSize(path: string): { width: number; height: number } {
  const b = readFileSync(path);
  let i = 2;
  while (i < b.length) {
    const marker = b[i + 1]!;
    const length = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    i += 2 + length;
  }
  throw new Error(`no SOF marker in ${path}`);
}
