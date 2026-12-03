import { describe, expect, it } from "vitest";
import { INDUSTRIES } from "../src/data/segmentation/industries";
import { LATEST, PERIODS } from "../src/lib/segmentation/generate";
import { cellsIn, parent, type Place } from "../src/lib/segmentation/places";
import { COLUMN_LABELS, MEASURE_LABELS, companyRows, industryRows } from "../src/lib/segmentation/queries";
import { decodeHash, encodeHash, initialView, reduceView, type View, type ViewAction } from "../src/lib/segmentation/view";

// Franklin County, Ohio (39049) overlaps ZIP3 432.
const US: Place = { level: "us" };
const OHIO: Place = { level: "state", st: "oh" };
const ZIP: Place = { level: "zip3", st: "oh", zip3: "432" };
const COUNTY: Place = { level: "county", st: "oh", county: "39049" };
const COUNTY_VIA_ZIP: Place = { level: "county", st: "oh", county: "39049", zip3: "432" };

const view = (over: Partial<View> = {}): View => ({ ...initialView(), ...over });

/** Every field away from its default. */
const BUSY: View = {
  tab: "topn",
  place: COUNTY_VIA_ZIP,
  measure: "linesPerOrder",
  column: "changePrior",
  sortDir: "asc",
  period: "Q2 Y3",
  industry: "transportation-warehousing",
  openIndustry: "construction",
  topKind: "industries",
  topDir: "bottom",
  topCount: 20,
};

describe("initialView", () => {
  it("is the whole US, revenue, value column descending, latest quarter, top 10 customers", () => {
    expect(initialView()).toStrictEqual({
      tab: "geography",
      place: { level: "us" },
      measure: "revenue",
      column: "value",
      sortDir: "desc",
      period: LATEST,
      industry: null,
      openIndustry: null,
      topKind: "customers",
      topDir: "top",
      topCount: 10,
    });
  });

  it("returns a fresh object each time", () => {
    expect(initialView()).not.toBe(initialView());
    expect(initialView().place).not.toBe(initialView().place);
  });
});

describe("encodeHash", () => {
  it("is the bare page anchor for the initial view", () => {
    expect(encodeHash(initialView())).toBe("#dashboard");
  });

  it("writes the place as path segments", () => {
    expect(encodeHash(view({ place: OHIO }))).toBe("#dashboard/oh");
    expect(encodeHash(view({ place: ZIP }))).toBe("#dashboard/oh/432");
    expect(encodeHash(view({ place: COUNTY }))).toBe("#dashboard/oh/39049");
    expect(encodeHash(view({ place: COUNTY_VIA_ZIP }))).toBe("#dashboard/oh/432/39049");
  });

  it("writes only the fields that differ from the initial view", () => {
    expect(encodeHash(view({ tab: "topn" }))).toBe("#dashboard/us?tab=topn");
    expect(encodeHash(view({ place: OHIO, measure: "orders", period: "Q3 Y4" }))).toBe(
      "#dashboard/oh?measure=orders&period=q3y4",
    );
    expect(encodeHash(BUSY)).toBe(
      "#dashboard/oh/432/39049?tab=topn&measure=linesPerOrder&column=changePrior&order=asc&period=q2y3" +
        "&industry=transportation-warehousing&open=construction&kind=industries&end=bottom&n=20",
    );
  });
});

describe("round trip", () => {
  const places: [string, Place][] = [
    ["US", US],
    ["state", OHIO],
    ["ZIP3", ZIP],
    ["county", COUNTY],
    ["county reached from a ZIP3", COUNTY_VIA_ZIP],
  ];

  describe.each(places)("at %s level", (_, place) => {
    it.each(["geography", "industries", "topn"] as const)("keeps the %s tab", (tab) => {
      const v = view({ tab, place });
      expect(decodeHash(encodeHash(v))).toStrictEqual(v);
    });

    it("keeps every other field", () => {
      const v = { ...BUSY, place };
      expect(decodeHash(encodeHash(v))).toStrictEqual(v);
    });
  });

  it("keeps every measure, column, quarter, industry and count", () => {
    const variants: Partial<View>[] = [
      ...Object.keys(MEASURE_LABELS).map((m) => ({ measure: m as View["measure"] })),
      ...Object.keys(COLUMN_LABELS).map((c) => ({ column: c as View["column"] })),
      ...PERIODS.map((period) => ({ period })),
      ...INDUSTRIES.map((i) => ({ industry: i.id, openIndustry: i.id })),
      ...([5, 10, 20] as const).map((topCount) => ({ topCount })),
    ];
    for (const over of variants) {
      const v = view(over);
      expect(decodeHash(encodeHash(v))).toStrictEqual(v);
    }
  });
});

describe("decodeHash fallbacks", () => {
  const placeOf = (hash: string): Place => decodeHash(hash).place;

  it.each(["", "#", "#dashboard", "#dashboard/", "dashboard", "#work", "#dashboardx/oh", "#work/oh", "#/oh"])(
    "gives the initial view for %j",
    (hash) => {
      expect(decodeHash(hash)).toStrictEqual(initialView());
    },
  );

  it("accepts a hash without the leading #, and an upper-case state", () => {
    expect(placeOf("dashboard/oh/432")).toStrictEqual(ZIP);
    expect(placeOf("#dashboard/OH")).toStrictEqual(OHIO);
  });

  it("unknown state gives the US, whatever follows", () => {
    expect(placeOf("#dashboard/zz")).toStrictEqual(US);
    expect(placeOf("#dashboard/zz/432/39049")).toStrictEqual(US);
  });

  it("unknown ZIP3 gives its state", () => {
    expect(placeOf("#dashboard/oh/000")).toStrictEqual(OHIO);
    expect(placeOf("#dashboard/oh/banana")).toStrictEqual(OHIO);
    // 303 is a Georgia ZIP3.
    expect(placeOf("#dashboard/oh/303")).toStrictEqual(OHIO);
  });

  it("unknown county gives its state", () => {
    expect(placeOf("#dashboard/oh/99999")).toStrictEqual(OHIO);
    // A Georgia county under Ohio.
    expect(placeOf("#dashboard/oh/13121")).toStrictEqual(OHIO);
    expect(placeOf("#dashboard/oh/000/99999")).toStrictEqual(OHIO);
  });

  it("unknown county under a real ZIP3 gives that ZIP3, the nearest valid place", () => {
    expect(placeOf("#dashboard/oh/432/99999")).toStrictEqual(ZIP);
  });

  it("drops a county's ZIP3 that does not exist or does not overlap the county", () => {
    // 441 is a real Ohio ZIP3 that does not touch Franklin County.
    expect(cellsIn({ level: "zip3", st: "oh", zip3: "441" }).length).toBeGreaterThan(0);
    for (const zip3 of ["441", "303", "000", "junk"]) {
      const place = placeOf(`#dashboard/oh/${zip3}/39049`);
      expect(place).toStrictEqual(COUNTY);
      expect(parent(place)).toStrictEqual(OHIO);
    }
  });

  it("unknown industry gives null, for the filter and the opened industry", () => {
    const v = decodeHash("#dashboard/oh?industry=nope&open=also-nope");
    expect(v.industry).toBeNull();
    expect(v.openIndustry).toBeNull();
    expect(v.place).toStrictEqual(OHIO);
  });

  it.each(["7", "0", "-5", "0x5", "5.0", " 5", "05", "1e1", "100", ""])("n=%j gives 10", (n) => {
    expect(decodeHash(`#dashboard/us?n=${n}`).topCount).toBe(10);
  });

  it("falls back field by field for unknown values, including object prototype names", () => {
    for (const junk of ["nope", "constructor", "toString", "__proto__", "hasOwnProperty"]) {
      const keys = ["tab", "measure", "column", "order", "period", "industry", "open", "kind", "end", "n"];
      const hash = `#dashboard/us?${keys.map((k) => `${k}=${junk}`).join("&")}`;
      expect(decodeHash(hash)).toStrictEqual(initialView());
      expect(placeOf(`#dashboard/${junk}`)).toStrictEqual(US);
      expect(placeOf(`#dashboard/oh/${junk}/${junk}`)).toStrictEqual(OHIO);
    }
  });

  const junk = [
    "#dashboard/%",
    "#dashboard/%E0%A4%A",
    "#dashboard/oh?industry=%zz&n=%",
    "#dashboard/%6F%68",
    "#dashboard////",
    "#dashboard/oh//39049",
    "#dashboard/oh/432/39049/extra/more",
    "#dashboard/oh|432",
    "#dashboard/oh/43|2",
    "#dashboard/?&&&===",
    "#dashboard/??????",
    "#dashboard/oh?tab=topn&tab=nope&__proto__=x&constructor=y",
    "#dashboard/\u0000\uD800",
    "#dashboard#dashboard/oh",
    `#dashboard/${"a".repeat(100000)}`,
    `#dashboard/oh?${"n=5&".repeat(20000)}`,
    "x".repeat(100000),
  ];

  it.each(junk.map((h) => [h.slice(0, 60), h]))("never throws and stays queryable: %j", (_, hash) => {
    const v = decodeHash(hash);
    expect(["geography", "industries", "topn"]).toContain(v.tab);
    expect(Object.keys(MEASURE_LABELS)).toContain(v.measure);
    expect(Object.keys(COLUMN_LABELS)).toContain(v.column);
    expect(PERIODS).toContain(v.period);
    expect([5, 10, 20]).toContain(v.topCount);
    expect(cellsIn(v.place).length).toBeGreaterThan(0);
    // Queries throw on unknown ids, so running them proves the ids are safe.
    const q = { place: v.place.level === "us" ? OHIO : v.place, measure: v.measure, period: v.period, industry: v.industry };
    expect(() => industryRows(q)).not.toThrow();
    if (v.openIndustry !== null) expect(() => companyRows(q, v.openIndustry as string)).not.toThrow();
  });
});

describe("reduceView", () => {
  const frozen = (v: View): View => Object.freeze(v);

  it("drilling to a new place clears the opened industry and keeps the filter", () => {
    const before = frozen(view({ tab: "industries", place: OHIO, industry: "mining", openIndustry: "mining" }));
    const after = reduceView(before, { type: "place", place: ZIP });
    expect(after).toStrictEqual({ ...before, place: ZIP, openIndustry: null });
    expect(before.openIndustry).toBe("mining");
  });

  it("going back up also clears the opened industry", () => {
    const after = reduceView(view({ place: ZIP, openIndustry: "mining" }), { type: "place", place: US });
    expect(after.place).toStrictEqual(US);
    expect(after.openIndustry).toBeNull();
  });

  it("selecting the current place again changes nothing", () => {
    const before = view({ place: COUNTY_VIA_ZIP, openIndustry: "mining" });
    expect(reduceView(before, { type: "place", place: { ...COUNTY_VIA_ZIP } })).toBe(before);
  });

  it("clicking the selected column toggles the direction", () => {
    const first = reduceView(frozen(initialView()), { type: "column", column: "value" });
    expect(first.sortDir).toBe("asc");
    expect(reduceView(first, { type: "column", column: "value" }).sortDir).toBe("desc");
  });

  it("clicking another column selects it, largest first", () => {
    const after = reduceView(view({ sortDir: "asc" }), { type: "column", column: "cagr" });
    expect(after.column).toBe("cagr");
    expect(after.sortDir).toBe("desc");
  });

  const simple: [ViewAction, Partial<View>][] = [
    [{ type: "tab", tab: "topn" }, { tab: "topn" }],
    [{ type: "measure", measure: "profit" }, { measure: "profit" }],
    [{ type: "sortDir", sortDir: "asc" }, { sortDir: "asc" }],
    [{ type: "period", period: "Q1 Y2" }, { period: "Q1 Y2" }],
    [{ type: "industry", industry: "mining" }, { industry: "mining" }],
    [{ type: "openIndustry", industry: "utilities" }, { openIndustry: "utilities" }],
    [{ type: "topKind", topKind: "industries" }, { topKind: "industries" }],
    [{ type: "topDir", topDir: "bottom" }, { topDir: "bottom" }],
    [{ type: "topCount", topCount: 5 }, { topCount: 5 }],
  ];

  it.each(simple)("applies %j and nothing else", (action, change) => {
    expect(reduceView(frozen(initialView()), action)).toStrictEqual({ ...initialView(), ...change });
  });

  it("closes the opened industry and clears the filter with null", () => {
    const open = view({ industry: "mining", openIndustry: "mining" });
    expect(reduceView(open, { type: "openIndustry", industry: null }).openIndustry).toBeNull();
    expect(reduceView(open, { type: "industry", industry: null }).industry).toBeNull();
  });

  it("restores a whole view, such as one decoded from the hash", () => {
    expect(reduceView(initialView(), { type: "restore", view: BUSY })).toStrictEqual(BUSY);
  });
});
