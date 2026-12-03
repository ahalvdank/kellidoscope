import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copyViolations } from "../scripts/copy-rules.mjs";
import { IMAGES, SIZE } from "../scripts/make-og-images.mjs";

// Link previews (LinkedIn, Slack) show these. They were once flat dark rectangles, so: right size,
// enough bytes to hold drawn text, and their words held to the site's copy rules.
describe.each(IMAGES)("share image $file", (image) => {
  const path = join(__dirname, "..", "public", image.file);

  it("is a 1200x630 PNG that is not a flat rectangle", () => {
    const png = readFileSync(path);
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual(SIZE);
    expect(statSync(path).size).toBeGreaterThan(20_000);
    expect(statSync(path).size).toBeLessThan(1_000_000);
  });

  it("uses only words the copy rules allow", () => {
    const words = [image.eyebrow, image.title, image.line, ...image.chips, image.address].join(" ");
    expect(copyViolations(words, { rendered: true, production: true })).toEqual([]);
  });
});
