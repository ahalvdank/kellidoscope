import { describe, expect, it } from "vitest";
import { copyViolations } from "../scripts/copy-rules.mjs";
import {
  EXAMPLE_CRISPS,
  formatUsd,
  grossToNetBridge,
  irrTable,
  methodDivergenceFlag,
  noteAtCap,
  ownershipAtExit,
  sellThrough,
  type ExampleCrispsInputs,
} from "../src/data/example-crisps";

// Expected values are built from literals (closed forms), never by calling the function under test.

const close = (actual: number, expected: number, tol: number): void => {
  expect(Math.abs(actual - expected)).toBeLessThan(tol);
};

/** EXAMPLE_CRISPS with a different next-round pre-money, to prove functions read their argument. */
const withNextRound = (nextRoundPreMoneyCents: number): ExampleCrispsInputs => ({
  ...EXAMPLE_CRISPS,
  nextRoundPreMoneyCents,
});

describe("EXAMPLE_CRISPS inputs", () => {
  it("uses the agreed note terms", () => {
    expect(EXAMPLE_CRISPS.company).toBe("Example Crisps Co.");
    expect(EXAMPLE_CRISPS.note).toEqual({
      principalCents: 75_000_000,
      capPreMoneyCents: 800_000_000,
      discountPct: 0.2,
      pikRatePct: 0.06,
      termYears: 2,
    });
    expect(EXAMPLE_CRISPS.nextRoundPreMoneyCents).toBe(1_200_000_000);
  });

  it("stores every money value as integer cents", () => {
    const money = [
      EXAMPLE_CRISPS.note.principalCents,
      EXAMPLE_CRISPS.note.capPreMoneyCents,
      EXAMPLE_CRISPS.nextRoundPreMoneyCents,
      EXAMPLE_CRISPS.grossToNet.grossCents,
      ...EXAMPLE_CRISPS.grossToNet.lines.map((l) => l.cents),
      ...EXAMPLE_CRISPS.revenueScenarios.map((s) => s.exitRevenueCents),
      ...EXAMPLE_CRISPS.shipmentsByMonth.flatMap((m) => [m.shipmentsCents, m.scannerCents]),
    ];
    for (const cents of money) expect(Number.isInteger(cents)).toBe(true);
  });

  it("has Downside, Base and Upside scenarios in rising order", () => {
    expect(EXAMPLE_CRISPS.revenueScenarios.map((s) => s.name)).toEqual(["Downside", "Base", "Upside"]);
    const revenues = EXAMPLE_CRISPS.revenueScenarios.map((s) => s.exitRevenueCents);
    expect(revenues[0]).toBeLessThan(revenues[1]);
    expect(revenues[1]).toBeLessThan(revenues[2]);
  });

  it("shows scanner sales below shipments while the pipeline fills", () => {
    const months = EXAMPLE_CRISPS.shipmentsByMonth;
    expect(months.length).toBeGreaterThanOrEqual(6);
    expect(months.length).toBeLessThanOrEqual(12);
    expect(months[0].scannerCents).toBeLessThan(months[0].shipmentsCents);
  });

  it("bridges the same period as the monthly table: gross equals the sum of monthly shipments", () => {
    const shipped = EXAMPLE_CRISPS.shipmentsByMonth.reduce((sum, m) => sum + m.shipmentsCents, 0);
    expect(EXAMPLE_CRISPS.grossToNet.grossCents).toBe(shipped);
    const { netPctOfGross } = grossToNetBridge(EXAMPLE_CRISPS);
    expect(netPctOfGross).toBeGreaterThanOrEqual(0.7);
    expect(netPctOfGross).toBeLessThanOrEqual(0.8);
  });

  it("the gross-to-net journal entry quotes the bridge's own deduction and net percentages", () => {
    const { netPctOfGross } = grossToNetBridge(EXAMPLE_CRISPS);
    const entry = EXAMPLE_CRISPS.journal.find((e) => e.stage === "Gross-to-net");
    expect(entry?.resolution).toContain(`Deductions total ${Math.round((1 - netPctOfGross) * 100)}% of gross`);
    expect(entry?.resolution).toContain(`net revenue at ${Math.round(netPctOfGross * 100)}% of gross`);
  });

  it("journal text carries no dollar figures", () => {
    expect(JSON.stringify(EXAMPLE_CRISPS.journal)).not.toMatch(/\$\s?\d/);
  });

  it("lists exactly the five methods and recommends one that applies", () => {
    expect(EXAMPLE_CRISPS.methods.map((m) => m.method)).toEqual([
      "Revenue multiple",
      "VC method",
      "DCF (VC-adjusted CAPM)",
      "DCF (WACC)",
      "Scorecard",
    ]);
    const applying = EXAMPLE_CRISPS.methods.filter((m) => m.applies).map((m) => m.method);
    expect(applying).toContain(EXAMPLE_CRISPS.recommendedMethod);
    expect(EXAMPLE_CRISPS.methods.find((m) => m.method === "DCF (WACC)")?.applies).toBe(false);
    for (const m of EXAMPLE_CRISPS.methods) expect(m.reason.length).toBeGreaterThan(0);
  });

  it("has two or three journal entries with exactly the journal keys", () => {
    const keys = [
      "andrewReply",
      "confidence",
      "dead_ends",
      "generalization",
      "hypotheses_considered",
      "principle",
      "resolution",
      "stage",
    ];
    expect(EXAMPLE_CRISPS.journal.length).toBeGreaterThanOrEqual(2);
    expect(EXAMPLE_CRISPS.journal.length).toBeLessThanOrEqual(3);
    for (const entry of EXAMPLE_CRISPS.journal) {
      expect(Object.keys(entry).sort()).toEqual(keys);
      expect(["low", "medium", "high"]).toContain(entry.confidence);
      expect(entry.hypotheses_considered.length).toBeGreaterThan(0);
      expect(entry.andrewReply.length).toBeGreaterThan(0);
    }
  });

  it("breaks no banned-copy rule", () => {
    expect(copyViolations(JSON.stringify(EXAMPLE_CRISPS), { rendered: true })).toEqual([]);
  });
});

describe("noteAtCap", () => {
  it("accrues PIK, converts at the cap and returns the closed-form ownership", () => {
    const result = noteAtCap(EXAMPLE_CRISPS);
    // 75,000,000 × 1.06² = 84,270,000 cents
    expect(result.accruedPrincipalCents).toBe(84_270_000);
    // min(800,000,000, 1,200,000,000 × 0.8 = 960,000,000)
    expect(result.conversionPreMoneyCents).toBe(800_000_000);
    expect(result.capBinds).toBe(true);
    // 800,000,000 ÷ 0.8
    expect(result.discountBreakevenPreMoneyCents).toBe(1_000_000_000);
    close(result.ownershipPct, 84_270_000 / (800_000_000 + 84_270_000), 1e-12);
    close(result.ownershipPct, 0.0952984, 1e-6);
  });

  it("converts at the discount when the next round is below the breakeven", () => {
    const result = noteAtCap(withNextRound(900_000_000));
    // 900,000,000 × 0.8 = 720,000,000 < cap
    expect(result.conversionPreMoneyCents).toBe(720_000_000);
    expect(result.capBinds).toBe(false);
    close(result.ownershipPct, 84_270_000 / (720_000_000 + 84_270_000), 1e-12);
  });

  it("does not report the cap as binding at exactly the breakeven", () => {
    const result = noteAtCap(withNextRound(1_000_000_000));
    expect(result.conversionPreMoneyCents).toBe(800_000_000);
    expect(result.capBinds).toBe(false);
  });

  it("rejects a discount of 100% or more", () => {
    const bad = { ...EXAMPLE_CRISPS, note: { ...EXAMPLE_CRISPS.note, discountPct: 1 } };
    expect(() => noteAtCap(bad)).toThrow(RangeError);
  });
});

describe("ownershipAtExit", () => {
  it("applies future dilution to the conversion ownership", () => {
    const expected = (84_270_000 / (800_000_000 + 84_270_000)) * (1 - EXAMPLE_CRISPS.futureDilutionPct);
    close(ownershipAtExit(EXAMPLE_CRISPS), expected, 1e-12);
  });
});

describe("irrTable", () => {
  const ownership = (84_270_000 / (800_000_000 + 84_270_000)) * (1 - EXAMPLE_CRISPS.futureDilutionPct);

  it("matches the closed form for Base × 3× at 3 years", () => {
    const base = EXAMPLE_CRISPS.revenueScenarios.find((s) => s.name === "Base")!;
    const proceeds = Math.round(ownership * base.exitRevenueCents * 3);
    const expectedIrr = (proceeds / 75_000_000) ** (1 / 3) - 1;
    const cell = irrTable(EXAMPLE_CRISPS, 3)
      .find((row) => row.scenario === "Base")!
      .byMultiple.find((c) => c.multiple === 3)!;
    expect(cell.proceedsCents).toBe(proceeds);
    close(cell.irr, expectedIrr, 1e-9);
  });

  it.each([3, 5] as const)("has one row per scenario and one cell per multiple at %i years", (years) => {
    const table = irrTable(EXAMPLE_CRISPS, years);
    expect(table.map((r) => r.scenario)).toEqual(["Downside", "Base", "Upside"]);
    for (const [i, row] of table.entries()) {
      expect(row.byMultiple.map((c) => c.multiple)).toEqual(EXAMPLE_CRISPS.exitMultiples);
      for (const cell of row.byMultiple) {
        const revenue = EXAMPLE_CRISPS.revenueScenarios[i].exitRevenueCents;
        const proceeds = Math.round(ownership * revenue * cell.multiple);
        expect(cell.proceedsCents).toBe(proceeds);
        close(cell.irr, (proceeds / 75_000_000) ** (1 / years) - 1, 1e-9);
      }
    }
  });

  it("earns a lower IRR over 5 years than 3 for the same proceeds above principal", () => {
    const cell3 = irrTable(EXAMPLE_CRISPS, 3)[2].byMultiple[3];
    const cell5 = irrTable(EXAMPLE_CRISPS, 5)[2].byMultiple[3];
    expect(cell5.proceedsCents).toBe(cell3.proceedsCents);
    expect(cell5.irr).toBeLessThan(cell3.irr);
  });
});

describe("methodDivergenceFlag", () => {
  it("is false within 50%, including exactly 1.5×", () => {
    expect(methodDivergenceFlag([10, 14])).toBe(false);
    expect(methodDivergenceFlag([10, 15])).toBe(false);
    expect(methodDivergenceFlag([12])).toBe(false);
  });

  it("is true beyond 50%, whatever the order", () => {
    expect(methodDivergenceFlag([10, 16])).toBe(true);
    expect(methodDivergenceFlag([16, 12, 10])).toBe(true);
  });

  it("rejects an empty list and non-positive results", () => {
    expect(() => methodDivergenceFlag([])).toThrow(RangeError);
    expect(() => methodDivergenceFlag([0, 10])).toThrow(RangeError);
    expect(() => methodDivergenceFlag([-5, 10])).toThrow(RangeError);
  });
});

describe("sellThrough", () => {
  it("returns scanner ÷ shipments for each month in order", () => {
    const ratios = sellThrough(EXAMPLE_CRISPS);
    const months = EXAMPLE_CRISPS.shipmentsByMonth;
    expect(ratios.map((r) => r.month)).toEqual(months.map((m) => m.month));
    expect(ratios[0].ratio).toBe(months[0].scannerCents / months[0].shipmentsCents);
  });

  it("computes an exact ratio for a hand-built month", () => {
    const inputs = { ...EXAMPLE_CRISPS, shipmentsByMonth: [{ month: "Month 1", shipmentsCents: 4_000_000, scannerCents: 1_800_000 }] };
    expect(sellThrough(inputs)).toEqual([{ month: "Month 1", ratio: 0.45 }]);
  });

  it("rejects a month with zero shipments", () => {
    const inputs = { ...EXAMPLE_CRISPS, shipmentsByMonth: [{ month: "Month 1", shipmentsCents: 0, scannerCents: 100 }] };
    expect(() => sellThrough(inputs)).toThrow(RangeError);
  });
});

describe("grossToNetBridge", () => {
  it("nets the deduction lines off gross", () => {
    const { grossCents, lines } = EXAMPLE_CRISPS.grossToNet;
    let deductions = 0;
    for (const line of lines) deductions += line.cents;
    const bridge = grossToNetBridge(EXAMPLE_CRISPS);
    expect(bridge.netCents).toBe(grossCents - deductions);
    expect(bridge.netPctOfGross).toBe((grossCents - deductions) / grossCents);
  });

  it("matches a hand-built bridge", () => {
    const inputs = {
      ...EXAMPLE_CRISPS,
      grossToNet: { grossCents: 100_000, lines: [{ label: "Trade spend", cents: 15_000 }, { label: "Slotting", cents: 5_000 }] },
    };
    expect(grossToNetBridge(inputs)).toEqual({ netCents: 80_000, netPctOfGross: 0.8 });
  });

  it("rejects zero gross", () => {
    const inputs = { ...EXAMPLE_CRISPS, grossToNet: { grossCents: 0, lines: [] } };
    expect(() => grossToNetBridge(inputs)).toThrow(RangeError);
  });
});

describe("formatUsd", () => {
  it("rounds half-up to whole dollars", () => {
    expect(formatUsd(123_450)).toBe("$1,235");
    expect(formatUsd(123_449)).toBe("$1,234");
    expect(formatUsd(50)).toBe("$1");
  });

  it("groups thousands with commas", () => {
    expect(formatUsd(960_000_000)).toBe("$9,600,000");
    expect(formatUsd(123_456_789_00)).toBe("$123,456,789");
    expect(formatUsd(99_900)).toBe("$999");
  });

  it("formats zero and amounts that round to zero without a sign", () => {
    expect(formatUsd(0)).toBe("$0");
    expect(formatUsd(-40)).toBe("$0");
  });

  it("prefixes negatives with an ASCII hyphen, rounding half away from zero like Excel ROUND", () => {
    expect(formatUsd(-123_450)).toBe("-$1,235");
    expect(formatUsd(-123_449)).toBe("-$1,234");
  });

  it("rejects non-finite input", () => {
    expect(() => formatUsd(Number.NaN)).toThrow(RangeError);
    expect(() => formatUsd(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
