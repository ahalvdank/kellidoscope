import { describe, expect, it } from "vitest";
import { copyViolations } from "../scripts/copy-rules.mjs";
import {
  compsImpliedValue,
  dcfValue,
  EXAMPLE_CRISPS,
  formatUsd,
  IRR_HORIZONS_YEARS,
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

  it("method reasons match the DCF inputs: free cash flow negative in years 1-2, positive from year 3", () => {
    const fcf = EXAMPLE_CRISPS.dcf.freeCashFlowCents;
    expect(fcf[0]).toBeLessThan(0);
    expect(fcf[1]).toBeLessThan(0);
    expect(fcf[2]).toBeGreaterThan(0);
    const reason = EXAMPLE_CRISPS.methods.find((m) => m.method === "DCF (VC-adjusted CAPM)")!.reason;
    expect(reason).toContain("negative for the first two years");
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
    close(result.ownershipPct, 0.0952989, 1e-7);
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

  it("pins hand-computed proceeds for Base and Upside at 3x", () => {
    // 75,000,000 × 1.06² ÷ (800,000,000 + 84,270,000) × (1 − 0.2) × exit revenue × 3, rounded to cents
    const cells = irrTable(EXAMPLE_CRISPS, 3).map((row) => row.byMultiple.find((c) => c.multiple === 3)!);
    expect(cells[1].proceedsCents).toBe(343_076_210);
    expect(cells[2].proceedsCents).toBe(686_152_420);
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

describe("comps and DCF inputs", () => {
  it("names five invented peers, Peer A to Peer E, with positive EV/revenue multiples", () => {
    expect(EXAMPLE_CRISPS.comps.peers.map((p) => p.name)).toEqual(["Peer A", "Peer B", "Peer C", "Peer D", "Peer E"]);
    for (const peer of EXAMPLE_CRISPS.comps.peers) expect(peer.evToRevenue).toBeGreaterThan(0);
  });

  it("stores comps and DCF money as integer cents", () => {
    const money = [EXAMPLE_CRISPS.comps.revenueBaseCents, ...EXAMPLE_CRISPS.dcf.freeCashFlowCents];
    for (const cents of money) expect(Number.isInteger(cents)).toBe(true);
  });

  it("has five years of free cash flow and a discount rate above terminal growth", () => {
    expect(EXAMPLE_CRISPS.dcf.freeCashFlowCents).toHaveLength(5);
    expect(EXAMPLE_CRISPS.dcf.discountRatePct).toBeGreaterThan(EXAMPLE_CRISPS.dcf.terminalGrowthPct);
  });

  it("exports the IRR horizons the sensitivity tables use", () => {
    expect(IRR_HORIZONS_YEARS).toEqual([3, 5]);
  });
});

describe("compsImpliedValue", () => {
  it("applies the median peer multiple to the revenue base", () => {
    // Multiples 2.8, 3.5, 4.2, 3.1, 5.0 sort to 2.8, 3.1, 3.5, 4.2, 5.0: median 3.5; 3.5 × 120,000,000.
    expect(compsImpliedValue(EXAMPLE_CRISPS)).toEqual({ medianMultiple: 3.5, impliedValueCents: 420_000_000 });
  });

  it("averages the two middle multiples for an even peer count and rounds to the cent", () => {
    const inputs = {
      comps: {
        revenueBaseCents: 333,
        peers: [
          { name: "Peer A", evToRevenue: 4 },
          { name: "Peer B", evToRevenue: 1 },
          { name: "Peer C", evToRevenue: 2 },
          { name: "Peer D", evToRevenue: 9 },
        ],
      },
    };
    // Median (2 + 4) / 2 = 3; 3 × 333 = 999.
    expect(compsImpliedValue(inputs)).toEqual({ medianMultiple: 3, impliedValueCents: 999 });
    const half = { comps: { ...inputs.comps, revenueBaseCents: 1, peers: [{ name: "Peer A", evToRevenue: 2.5 }] } };
    // 2.5 × 1 = 2.5 rounds half away from zero to 3.
    expect(compsImpliedValue(half).impliedValueCents).toBe(3);
  });

  it("does not reorder the caller's peers", () => {
    const peers = [
      { name: "Peer A", evToRevenue: 5 },
      { name: "Peer B", evToRevenue: 1 },
      { name: "Peer C", evToRevenue: 3 },
    ];
    compsImpliedValue({ comps: { revenueBaseCents: 100, peers } });
    expect(peers.map((p) => p.evToRevenue)).toEqual([5, 1, 3]);
  });

  it("rejects no peers and non-positive multiples", () => {
    expect(() => compsImpliedValue({ comps: { revenueBaseCents: 100, peers: [] } })).toThrow(RangeError);
    expect(() =>
      compsImpliedValue({ comps: { revenueBaseCents: 100, peers: [{ name: "Peer A", evToRevenue: 0 }] } }),
    ).toThrow(RangeError);
  });
});

describe("dcfValue", () => {
  it("discounts five years of free cash flow plus a growing terminal value", () => {
    const result = dcfValue(EXAMPLE_CRISPS);
    // Exact rational arithmetic: -60,000,000/1.4, -30,000,000/1.4², 20,000,000/1.4³, 90,000,000/1.4⁴, 180,000,000/1.4⁵.
    const expectedPvs = [-42_857_142.857142857, -15_306_122.448979592, 7_288_629.737609329, 23_427_738.442315696, 33_468_197.774736717];
    expect(result.presentValuesCents).toHaveLength(5);
    for (const [i, pv] of result.presentValuesCents.entries()) close(pv, expectedPvs[i], 1e-6);
    // 180,000,000 × 1.03 ÷ (0.40 − 0.03)
    close(result.terminalValueCents, 501_081_081.081081081, 1e-6);
    close(result.terminalPresentValueCents, 93_168_226.237780590, 1e-6);
    // Sum of the above is 99,189,526.886…
    expect(result.enterpriseValueCents).toBe(99_189_527);
  });

  it("matches a hand-built one-year-at-a-time case", () => {
    const inputs = { dcf: { freeCashFlowCents: [110, 121, 0, 0, 1_000], discountRatePct: 0.1, terminalGrowthPct: 0 } };
    // 110/1.1 + 121/1.21 + 0 + 0 + 1000/1.1⁵ + (1000 × 1 ÷ 0.1)/1.1⁵ = 100 + 100 + 11000/1.61051
    const result = dcfValue(inputs);
    close(result.terminalValueCents, 10_000, 1e-9);
    expect(result.enterpriseValueCents).toBe(Math.round(200 + 11_000 / 1.61051));
    expect(result.enterpriseValueCents).toBe(7_030);
  });

  it("rejects a discount rate at or below terminal growth, and a series that is not five years", () => {
    const base = EXAMPLE_CRISPS.dcf;
    expect(() => dcfValue({ dcf: { ...base, terminalGrowthPct: base.discountRatePct } })).toThrow(RangeError);
    expect(() => dcfValue({ dcf: { ...base, freeCashFlowCents: [1, 2, 3] } })).toThrow(RangeError);
  });
});
