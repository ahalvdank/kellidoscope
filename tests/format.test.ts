import { describe, expect, it } from "vitest";
import { formatPct } from "../src/components/vc-diligence/format";

describe("formatPct", () => {
  it("formats a fraction as a one-decimal percent", () => {
    expect(formatPct(0.0953)).toBe("9.5%");
    expect(formatPct(0.2)).toBe("20.0%");
    expect(formatPct(1.302)).toBe("130.2%");
  });

  it("uses a hyphen-minus for negatives", () => {
    expect(formatPct(-0.029)).toBe("-2.9%");
  });

  it("prints zero as 0.0%", () => {
    expect(formatPct(0)).toBe("0.0%");
    expect(formatPct(-0)).toBe("0.0%");
  });

  it("rounds an exact half-way value away from zero", () => {
    expect(formatPct(0.0125)).toBe("1.3%");
    expect(formatPct(-0.0125)).toBe("-1.3%");
  });

  it("normalizes a tiny negative that rounds to zero to 0.0%, never -0.0%", () => {
    expect(formatPct(-0.0004)).toBe("0.0%");
    expect(formatPct(-0.00025)).toBe("0.0%");
  });

  it("throws RangeError for NaN and infinities", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => formatPct(bad)).toThrow(RangeError);
    }
  });
});
