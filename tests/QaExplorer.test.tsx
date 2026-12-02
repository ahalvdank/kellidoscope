// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { LOADING_HINT } from "../src/components/LoadingHint";
import QaExplorer from "../src/components/catalog/QaExplorer";
import { QA_FAMILIES } from "../src/data/catalog/qaDataset";
import { familyRollup, isKept, summary } from "../src/lib/catalog/qaStats";

afterEach(cleanup);

const ALL_PRESENTATIONS = QA_FAMILIES.flatMap((f) => f.presentations);

function cardHeaders(): HTMLButtonElement[] {
  return screen.getAllByRole("button").filter((b) => b.hasAttribute("aria-expanded")) as HTMLButtonElement[];
}

function select(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

/** The value shown for a summary tile, found by its label. */
function tile(label: string): string {
  const dt = screen.getByText(label, { selector: "dt" });
  return dt.nextElementSibling?.textContent ?? "";
}

describe("QaExplorer", () => {
  it("starts with all families: one collapsed card per presentation and the synthetic-data badge", () => {
    render(<QaExplorer />);
    expect((screen.getByLabelText("Family") as HTMLSelectElement).value).toBe("all");
    const options = [...(screen.getByLabelText("Family") as HTMLSelectElement).options].map((o) => o.text);
    expect(options).toEqual(["All families", ...QA_FAMILIES.map((f) => f.name)]);
    const headers = cardHeaders();
    expect(headers).toHaveLength(ALL_PRESENTATIONS.length);
    expect(headers.every((h) => h.getAttribute("aria-expanded") === "false")).toBe(true);
    ALL_PRESENTATIONS.forEach((p, i) => {
      expect(headers[i].textContent).toContain(p.name);
      expect(headers[i].textContent).toContain(p.nearestNeighbor);
      expect(headers[i].textContent).toContain(`${p.attributes.length} candidate attributes`);
      expect(headers[i].textContent).toContain(`has ${p.neighborAttributeCount} attributes`);
    });
    expect(screen.getAllByText("Synthetic data").length).toBeGreaterThan(0);
  });

  it("shows the floors legend text exactly", () => {
    render(<QaExplorer />);
    expect(
      screen.getByText("Floors in this synthetic view: 0.50 organizing and comparing, 0.65 confirming"),
    ).toBeTruthy();
  });

  it("filters by family", () => {
    render(<QaExplorer />);
    const family = QA_FAMILIES[1];
    select("Family", family.name);
    expect(cardHeaders().map((h) => h.querySelector("[data-card-name]")?.textContent)).toEqual(
      family.presentations.map((p) => p.name),
    );
  });

  it("'Excluded only' hides kept attributes and keeps excluded ones, each tagged in text", () => {
    render(<QaExplorer />);
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    // Cordless Die Grinders: Battery Voltage is kept (0.94); Housing Material is excluded (0.52 < 0.65).
    const die = screen.getByRole("region", { name: "Cordless Die Grinders" });
    expect(within(die).getByText("Battery Voltage")).toBeTruthy();
    expect(within(die).getByText("Housing Material")).toBeTruthy();

    select("Show", "excluded");
    const dieAfter = screen.getByRole("region", { name: "Cordless Die Grinders" });
    expect(within(dieAfter).queryByText("Battery Voltage")).toBeNull();
    expect(within(dieAfter).getByText("Housing Material")).toBeTruthy();

    const shown = [...document.querySelectorAll("[data-attribute]")];
    const excluded = ALL_PRESENTATIONS.flatMap((p) => p.attributes).filter((a) => !isKept(a));
    expect(shown).toHaveLength(excluded.length);
    for (const row of shown) expect(row.textContent).toContain("excluded");
  });

  it("'Kept only' shows no excluded attributes", () => {
    render(<QaExplorer />);
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    select("Show", "kept");
    const shown = [...document.querySelectorAll("[data-attribute]")];
    expect(shown).toHaveLength(ALL_PRESENTATIONS.flatMap((p) => p.attributes).filter(isKept).length);
    expect(screen.queryByText("excluded")).toBeNull();
  });

  it("expand all sets aria-expanded on every card, then collapse all clears it", () => {
    render(<QaExplorer />);
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    expect(cardHeaders().every((h) => h.getAttribute("aria-expanded") === "true")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(cardHeaders().every((h) => h.getAttribute("aria-expanded") === "false")).toBe(true);
  });

  it("an expanded card lists role badges in text, confidence values and n/5 stability badges", () => {
    render(<QaExplorer />);
    fireEvent.click(cardHeaders()[0]);
    const region = screen.getByRole("region", { name: ALL_PRESENTATIONS[0].name });
    const rows = within(region).getAllByText((_, el) => el?.hasAttribute("data-attribute") ?? false);
    expect(rows).toHaveLength(ALL_PRESENTATIONS[0].attributes.length);
    ALL_PRESENTATIONS[0].attributes.forEach((a, i) => {
      expect(rows[i].textContent).toContain(a.role);
      expect(rows[i].textContent).toContain(a.confidence.toFixed(2));
      expect(rows[i].textContent).toContain(`${a.runsAgreeing}/5`);
    });
  });

  it("each card shows its five run counts as text for screen readers", () => {
    render(<QaExplorer />);
    const p = ALL_PRESENTATIONS[0];
    expect(screen.getAllByText(`Attributes kept in each of the 5 runs: ${p.runCounts.join(", ")}`).length).toBe(1);
  });

  it("card headers are native buttons that control their body; activation toggles aria-expanded", () => {
    render(<QaExplorer />);
    const header = cardHeaders()[0];
    expect(header.tagName).toBe("BUTTON");
    expect(header.getAttribute("type")).toBe("button");
    const bodyId = header.getAttribute("aria-controls");
    expect(bodyId).toBeTruthy();
    // Enter and Space on a native <button> fire click in browsers; jsdom does not synthesise that,
    // so the keyboard path is proved in a real browser and click stands in here.
    fireEvent.click(header);
    expect(header.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(bodyId!)).not.toBeNull();
    fireEvent.click(header);
    expect(header.getAttribute("aria-expanded")).toBe("false");
  });

  it("aria-controls always points at an existing element, hidden while the card is collapsed", () => {
    render(<QaExplorer />);
    for (const header of cardHeaders()) {
      const body = document.getElementById(header.getAttribute("aria-controls")!);
      expect(body).not.toBeNull();
      expect(body!.hidden).toBe(true);
      expect(body!.querySelector("[data-attribute]")).toBeNull();
    }
    const first = cardHeaders()[0];
    fireEvent.click(first);
    expect(document.getElementById(first.getAttribute("aria-controls")!)!.hidden).toBe(false);
  });

  it("server markup carries the loading hint, and it is gone once the island has mounted", () => {
    expect(renderToString(<QaExplorer />)).toContain(LOADING_HINT);
    render(<QaExplorer />);
    expect(screen.queryByText(LOADING_HINT)).toBeNull();
  });

  it("summary tiles equal summary() for all families, and follow the family filter", () => {
    render(<QaExplorer />);
    const s = summary(QA_FAMILIES);
    expect(tile("Presentations")).toBe(String(s.presentations));
    expect(tile("Candidate attributes")).toBe(String(s.candidates));
    expect(tile("Kept")).toBe(String(s.kept));
    expect(tile("Excluded")).toBe(String(s.excluded));
    expect(tile("Kept and stable (4/5+)")).toBe(`${s.keptStablePct}%`);

    select("Family", QA_FAMILIES[2].name);
    const one = summary([QA_FAMILIES[2]]);
    expect(tile("Presentations")).toBe(String(one.presentations));
    expect(tile("Kept")).toBe(String(one.kept));
  });

  it("the leadership table has one row per family from familyRollup", () => {
    render(<QaExplorer />);
    const table = screen.getByRole("table");
    const heads = within(table).getAllByRole("columnheader").map((h) => h.textContent);
    expect(heads).toEqual(["Family", "Presentations", "Avg kept attrs", "Kept and stable (4/5+)", "Excluded"]);
    const rows = [...table.querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(QA_FAMILIES.length);
    QA_FAMILIES.forEach((f, i) => {
      const r = familyRollup(f);
      const cells = [...rows[i].querySelectorAll("th, td")].map((c) => c.textContent);
      expect(cells).toEqual([f.name, String(r.presentations), r.avgKept.toFixed(1), `${r.keptStablePct}%`, String(r.excluded)]);
    });
  });
});
