/**
 * Example Crisps Co.: an invented seed-stage snack brand used by the VC diligence walkthrough.
 *
 * This module is the single source of truth for the page tabs and the downloadable workbook.
 * Every value is synthetic. Pure constants and pure functions; no I/O.
 *
 * Units and rounding contract (the workbook must reproduce it to the cent):
 * - Money is integer cents. Every money output is rounded with Math.round; all money values are
 *   positive, so Math.round agrees with Excel ROUND (half away from zero).
 * - Fields ending in `Pct` are fractions: 0.2 means 20%.
 * - Ratios (ownership, sell-through, net % of gross) and IRR are unrounded floats.
 * - IRR is computed from the rounded proceeds in cents over the invested (not accrued) principal.
 */

export type JournalEntry = {
  stage: string;
  hypotheses_considered: string[];
  dead_ends: string[];
  resolution: string;
  principle: string;
  generalization: string;
  confidence: "low" | "medium" | "high";
  andrewReply: string;
};

export type ScenarioName = "Downside" | "Base" | "Upside";

/** An invented comparable company and its enterprise value ÷ revenue multiple. */
export type PeerComp = { name: string; evToRevenue: number };

export type ExampleCrispsInputs = {
  company: "Example Crisps Co.";
  note: {
    principalCents: number;
    capPreMoneyCents: number;
    /** Fraction, e.g. 0.2 for a 20% discount. */
    discountPct: number;
    /** Fraction, annual payment-in-kind interest compounded once a year. */
    pikRatePct: number;
    termYears: number;
  };
  nextRoundPreMoneyCents: number;
  /** Fraction of the post-conversion stake diluted away before exit. */
  futureDilutionPct: number;
  revenueScenarios: { name: ScenarioName; exitRevenueCents: number }[];
  exitMultiples: number[];
  shipmentsByMonth: { month: string; shipmentsCents: number; scannerCents: number }[];
  /** Revenue-multiple cross-check: invented peers (Peer A–E) and the revenue base their median multiple applies to. */
  comps: {
    /** Illustrative forward twelve-month net revenue, in cents. */
    revenueBaseCents: number;
    peers: PeerComp[];
  };
  /** Illustrative DCF cross-check. */
  dcf: {
    /** Free cash flow for Years 1–5, in integer cents; negative while the brand funds growth. */
    freeCashFlowCents: number[];
    /** Illustrative VC-adjusted discount rate, a fraction (0.4 = 40%). */
    discountRatePct: number;
    /** Illustrative perpetual growth after Year 5, a fraction; must be below discountRatePct. */
    terminalGrowthPct: number;
  };
  grossToNet: { grossCents: number; lines: { label: string; cents: number }[] };
  methods: { method: string; applies: boolean; reason: string }[];
  recommendedMethod: string;
  journal: JournalEntry[];
};

export const EXAMPLE_CRISPS: ExampleCrispsInputs = {
  company: "Example Crisps Co.",
  note: {
    principalCents: 75_000_000, // $750,000
    capPreMoneyCents: 800_000_000, // $8,000,000
    discountPct: 0.2,
    pikRatePct: 0.06,
    termYears: 2,
  },
  nextRoundPreMoneyCents: 1_200_000_000, // $12,000,000
  futureDilutionPct: 0.2,
  revenueScenarios: [
    { name: "Downside", exitRevenueCents: 600_000_000 }, // $6,000,000
    { name: "Base", exitRevenueCents: 1_500_000_000 }, // $15,000,000
    { name: "Upside", exitRevenueCents: 3_000_000_000 }, // $30,000,000
  ],
  exitMultiples: [1.5, 2, 3, 4],
  // Shipments are the brand's invoices to distributors; scanner is retail point-of-sale.
  // Scanner trails shipments early while distributor and store inventory fills.
  shipmentsByMonth: [
    { month: "Month 1", shipmentsCents: 4_000_000, scannerCents: 1_800_000 },
    { month: "Month 2", shipmentsCents: 5_200_000, scannerCents: 2_700_000 },
    { month: "Month 3", shipmentsCents: 6_000_000, scannerCents: 3_600_000 },
    { month: "Month 4", shipmentsCents: 6_500_000, scannerCents: 4_400_000 },
    { month: "Month 5", shipmentsCents: 7_000_000, scannerCents: 5_250_000 },
    { month: "Month 6", shipmentsCents: 7_400_000, scannerCents: 6_000_000 },
    { month: "Month 7", shipmentsCents: 7_800_000, scannerCents: 6_700_000 },
    { month: "Month 8", shipmentsCents: 8_100_000, scannerCents: 7_300_000 },
    { month: "Month 9", shipmentsCents: 8_400_000, scannerCents: 7_800_000 },
  ],
  comps: {
    revenueBaseCents: 120_000_000, // $1,200,000
    peers: [
      { name: "Peer A", evToRevenue: 2.8 },
      { name: "Peer B", evToRevenue: 3.5 },
      { name: "Peer C", evToRevenue: 4.2 },
      { name: "Peer D", evToRevenue: 3.1 },
      { name: "Peer E", evToRevenue: 5.0 },
    ],
  },
  dcf: {
    // $-600,000, $-300,000, $200,000, $900,000, $1,800,000
    freeCashFlowCents: [-60_000_000, -30_000_000, 20_000_000, 90_000_000, 180_000_000],
    discountRatePct: 0.4,
    terminalGrowthPct: 0.03,
  },
  grossToNet: {
    // Months 1–9 gross sales at shipment: equals the sum of shipmentsByMonth[].shipmentsCents ($604,000).
    // Deductions are 10%, 5%, 7.5%, 2% and 1.5% of gross: 26% in all, so net is 74% of gross.
    grossCents: 60_400_000,
    lines: [
      { label: "Trade spend", cents: 6_040_000 },
      { label: "Slotting fees", cents: 3_020_000 },
      { label: "Promotions and temporary price reductions", cents: 4_530_000 },
      { label: "Spoils and returns", cents: 1_208_000 },
      { label: "Early-payment discounts", cents: 906_000 },
    ],
  },
  methods: [
    {
      method: "Revenue multiple",
      applies: true,
      reason: "The company has nine months of net revenue, so comparable snack-brand revenue multiples applied to a forward twelve-month estimate give an anchor.",
    },
    {
      method: "VC method",
      applies: true,
      reason: "The investment is a convertible note into a priced round; exit value and ownership at exit give the return on the note at its cap.",
    },
    {
      method: "DCF (VC-adjusted CAPM)",
      applies: true,
      reason: "Cash flows are negative for the first two years; useful only as a cross-check with a venture-adjusted discount rate.",
    },
    {
      method: "DCF (WACC)",
      applies: false,
      reason:
        "The only debt is the convertible note, which converts to equity at the next round; after that the capital structure is all equity and WACC collapses to the cost of equity.",
    },
    {
      method: "Scorecard",
      applies: false,
      reason: "Built for pre-revenue companies against a regional benchmark set; this company already has revenue.",
    },
  ],
  recommendedMethod: "VC method",
  journal: [
    {
      stage: "Note conversion terms",
      hypotheses_considered: [
        "The 20% discount to the next-round price sets the conversion price",
        "The valuation cap sets the conversion price",
        "Accrued PIK interest converts along with principal",
      ],
      dead_ends: ["Converting principal only understated the stake by about 10%"],
      resolution:
        "The discounted next-round price is above the cap, so the cap binds. Principal plus two years of 6% PIK converts at the cap, about 9.5% at conversion.",
      principle: "Convert accrued principal at the lower of the cap and the discounted round price.",
      generalization: "Show the breakeven pre-money (cap ÷ (1 − discount)) so the reader sees which term binds.",
      confidence: "high",
      andrewReply: "Agreed. Add the breakeven line to the note tab so the cap-versus-discount call is visible.",
    },
    {
      stage: "Revenue quality",
      hypotheses_considered: [
        "Shipments overstate consumer demand while distributors stock up",
        "Scanner sales are the better base for the revenue multiple",
      ],
      dead_ends: ["Annualising Month 9 shipments assumed the pipeline was already full"],
      resolution:
        "Sell-through rose from 45% in Month 1 to about 93% in Month 9. Early shipments were pipeline fill, so the base case uses scanner trends.",
      principle: "Value a consumer brand on retail sell-through, not on shipments into the channel.",
      generalization: "Flag any month where scanner sales run well below shipments before using shipments as revenue.",
      confidence: "medium",
      andrewReply: "Fair. Keep the shipments column next to scanner so the gap is visible, not hidden.",
    },
    {
      stage: "Gross-to-net",
      hypotheses_considered: [
        "Gross sales are the right revenue base",
        "Trade spend, slotting, promotions and spoils come off before revenue",
      ],
      dead_ends: ["Treating slotting fees as a marketing expense left net revenue overstated"],
      resolution: "Deductions total 26% of gross, leaving net revenue at 74% of gross. Multiples apply to net.",
      principle: "Apply revenue multiples to net revenue after all trade deductions.",
      generalization: "Bridge gross to net line by line before any multiple touches the number.",
      confidence: "high",
      andrewReply: "Good. 26% is in range for a young snack brand buying shelf space; watch whether slotting falls next year.",
    },
  ],
};

type NoteInputs = Pick<ExampleCrispsInputs, "note" | "nextRoundPreMoneyCents">;

export type NoteAtCap = {
  accruedPrincipalCents: number;
  conversionPreMoneyCents: number;
  /** True only when the cap is strictly below the discounted round price. */
  capBinds: boolean;
  discountBreakevenPreMoneyCents: number;
  ownershipPct: number;
};

/**
 * Convert the note at the next priced round.
 *
 * accrued = round(principal × (1 + pik)^termYears), annual compounding, rounded once to cents.
 * conversion pre-money = min(cap, round(nextRound × (1 − discount))).
 * breakeven = round(cap ÷ (1 − discount)): the next-round pre-money at which cap and discount tie.
 * ownership = accrued ÷ (conversion pre-money + accrued).
 *
 * @throws RangeError when the discount is not in [0, 1).
 */
export function noteAtCap(inputs: NoteInputs): NoteAtCap {
  const { principalCents, capPreMoneyCents, discountPct, pikRatePct, termYears } = inputs.note;
  if (!(discountPct >= 0 && discountPct < 1)) {
    throw new RangeError(`discountPct must be in [0, 1), got ${discountPct}`);
  }
  const accruedPrincipalCents = Math.round(principalCents * (1 + pikRatePct) ** termYears);
  const discountedPreMoneyCents = Math.round(inputs.nextRoundPreMoneyCents * (1 - discountPct));
  const capBinds = capPreMoneyCents < discountedPreMoneyCents;
  const conversionPreMoneyCents = Math.min(capPreMoneyCents, discountedPreMoneyCents);
  return {
    accruedPrincipalCents,
    conversionPreMoneyCents,
    capBinds,
    discountBreakevenPreMoneyCents: Math.round(capPreMoneyCents / (1 - discountPct)),
    ownershipPct: accruedPrincipalCents / (conversionPreMoneyCents + accruedPrincipalCents),
  };
}

/** Ownership at exit: conversion ownership × (1 − futureDilutionPct). */
export function ownershipAtExit(inputs: NoteInputs & Pick<ExampleCrispsInputs, "futureDilutionPct">): number {
  return noteAtCap(inputs).ownershipPct * (1 - inputs.futureDilutionPct);
}

/** Exit horizons, in years, of the IRR sensitivity tables (the page and the workbook). */
export const IRR_HORIZONS_YEARS = [3, 5] as const;

export type IrrRow = { scenario: string; byMultiple: { multiple: number; proceedsCents: number; irr: number }[] };

/**
 * IRR for each revenue scenario × exit multiple, one cash in (principal) and one cash out (proceeds).
 *
 * proceeds = round(ownershipAtExit × exitRevenue × multiple) cents.
 * irr = (proceeds ÷ principal)^(1 / years) − 1.
 */
export function irrTable(inputs: ExampleCrispsInputs, years: 3 | 5): IrrRow[] {
  const ownership = ownershipAtExit(inputs);
  const { principalCents } = inputs.note;
  return inputs.revenueScenarios.map((scenario) => ({
    scenario: scenario.name,
    byMultiple: inputs.exitMultiples.map((multiple) => {
      const proceedsCents = Math.round(ownership * scenario.exitRevenueCents * multiple);
      return { multiple, proceedsCents, irr: (proceedsCents / principalCents) ** (1 / years) - 1 };
    }),
  }));
}

/**
 * True when valuation results differ by more than 50%: max ÷ min > 1.5 (exactly 1.5 is false).
 *
 * @throws RangeError for an empty list or a non-positive result.
 */
export function methodDivergenceFlag(results: number[]): boolean {
  if (results.length === 0) throw new RangeError("methodDivergenceFlag needs at least one result");
  if (results.some((r) => !(r > 0))) throw new RangeError("methodDivergenceFlag needs positive results");
  return Math.max(...results) / Math.min(...results) > 1.5;
}

/**
 * Monthly sell-through: scanner ÷ shipments.
 *
 * @throws RangeError when a month has no shipments.
 */
export function sellThrough(inputs: Pick<ExampleCrispsInputs, "shipmentsByMonth">): { month: string; ratio: number }[] {
  return inputs.shipmentsByMonth.map(({ month, shipmentsCents, scannerCents }) => {
    if (shipmentsCents <= 0) throw new RangeError(`${month} has no shipments`);
    return { month, ratio: scannerCents / shipmentsCents };
  });
}

/**
 * Net revenue after the gross-to-net deduction lines.
 *
 * @throws RangeError when gross is not positive.
 */
export function grossToNetBridge(inputs: Pick<ExampleCrispsInputs, "grossToNet">): {
  netCents: number;
  netPctOfGross: number;
} {
  const { grossCents, lines } = inputs.grossToNet;
  if (grossCents <= 0) throw new RangeError("gross sales must be positive");
  let deductionsCents = 0;
  for (const line of lines) deductionsCents += line.cents;
  const netCents = grossCents - deductionsCents;
  return { netCents, netPctOfGross: netCents / grossCents };
}

/**
 * Revenue-multiple value: the median peer EV/revenue multiple × the revenue base.
 *
 * median = middle multiple, or the mean of the two middle multiples for an even count.
 * impliedValue = round(median × revenueBase) cents.
 *
 * @throws RangeError when there are no peers or a multiple is not positive.
 */
export function compsImpliedValue(inputs: Pick<ExampleCrispsInputs, "comps">): {
  medianMultiple: number;
  impliedValueCents: number;
} {
  const { peers, revenueBaseCents } = inputs.comps;
  if (peers.length === 0) throw new RangeError("compsImpliedValue needs at least one peer");
  if (peers.some((p) => !(p.evToRevenue > 0))) throw new RangeError("peer multiples must be positive");
  const sorted = peers.map((p) => p.evToRevenue).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const medianMultiple = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return { medianMultiple, impliedValueCents: Math.round(medianMultiple * revenueBaseCents) };
}

/**
 * Five-year DCF with a growing terminal value, all in cents.
 *
 * presentValue[t] = fcf[t] ÷ (1 + rate)^t for t = 1…5 (unrounded).
 * terminalValue = fcf[5] × (1 + growth) ÷ (rate − growth), valued at Year 5 (unrounded).
 * terminalPresentValue = terminalValue ÷ (1 + rate)^5 (unrounded).
 * enterpriseValue = round(sum of presentValues + terminalPresentValue): the one rounded output,
 * positive for these inputs, so Math.round agrees with Excel ROUND.
 *
 * @throws RangeError when the series is not five years or the rate is not above growth.
 */
export function dcfValue(inputs: Pick<ExampleCrispsInputs, "dcf">): {
  presentValuesCents: number[];
  terminalValueCents: number;
  terminalPresentValueCents: number;
  enterpriseValueCents: number;
} {
  const { freeCashFlowCents, discountRatePct, terminalGrowthPct } = inputs.dcf;
  if (freeCashFlowCents.length !== 5) throw new RangeError("dcfValue needs five years of free cash flow");
  if (!(discountRatePct > terminalGrowthPct)) throw new RangeError("discount rate must exceed terminal growth");
  const presentValuesCents = freeCashFlowCents.map((fcf, i) => fcf / (1 + discountRatePct) ** (i + 1));
  const terminalValueCents = (freeCashFlowCents[4] * (1 + terminalGrowthPct)) / (discountRatePct - terminalGrowthPct);
  const terminalPresentValueCents = terminalValueCents / (1 + discountRatePct) ** 5;
  let sum = 0;
  for (const pv of presentValuesCents) sum += pv;
  return {
    presentValuesCents,
    terminalValueCents,
    terminalPresentValueCents,
    enterpriseValueCents: Math.round(sum + terminalPresentValueCents),
  };
}

/**
 * Format cents as whole US dollars, e.g. "$1,234".
 *
 * Rounds half away from zero (half-up on the magnitude), matching Excel ROUND. Negatives use an
 * ASCII hyphen-minus prefix ("-$1,234"); an amount that rounds to zero prints "$0".
 *
 * @throws RangeError for a non-finite input.
 */
export function formatUsd(cents: number): string {
  if (!Number.isFinite(cents)) throw new RangeError(`formatUsd needs a finite number, got ${cents}`);
  const dollars = Math.floor((Math.abs(cents) + 50) / 100);
  const grouped = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return cents < 0 && dollars > 0 ? `-$${grouped}` : `$${grouped}`;
}
