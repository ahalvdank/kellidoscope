// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// jsdom does not open a closed <details> on fragment navigation (current Chromium and WebKit do), so
// these tests exercise the script's own fallback rather than a browser's native behaviour.
const SCRIPT = readFileSync("public/scripts/disclosure-anchors.js", "utf8");
// jsdom cannot navigate, so stop each clicked link once the script (on document) has seen the click.
window.addEventListener("click", (event) => event.preventDefault());

function setUp(hash: string): { outer: HTMLDetailsElement; inner: HTMLDetailsElement; other: HTMLDetailsElement; scrolled: string[] } {
  window.history.replaceState(null, "", `/projects/x/${hash}`);
  document.body.innerHTML = `
    <nav><a id="jump" href="#deep-heading">Deep</a><a id="bad" href="#%E0%A4%A">Bad</a><a id="out" href="/elsewhere/">Out</a></nav>
    <details id="outer"><summary>Click for more</summary>
      <details id="inner"><summary>Click for even more</summary><h2 id="deep-heading">Deep</h2></details>
    </details>
    <details id="other"><summary>Click for other</summary><h2 id="other-heading">Other</h2></details>`;
  const scrolled: string[] = [];
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
    scrolled.push(this.id);
  });
  window.eval(SCRIPT);
  return {
    outer: document.getElementById("outer") as HTMLDetailsElement,
    inner: document.getElementById("inner") as HTMLDetailsElement,
    other: document.getElementById("other") as HTMLDetailsElement,
    scrolled,
  };
}

describe("disclosure-anchors.js", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("on load with a hash, opens every box around the target, only those, and scrolls to it", () => {
    const { outer, inner, other, scrolled } = setUp("#deep-heading");
    expect([outer.open, inner.open, other.open]).toEqual([true, true, false]);
    expect(scrolled).toEqual(["deep-heading"]);
  });

  it("leaves boxes closed and does not scroll when there is no hash, an unknown id or a malformed escape", () => {
    for (const hash of ["", "#", "#no-such-id", "#%E0%A4%A"]) {
      const { outer, inner, other, scrolled } = setUp(hash);
      expect([outer.open, inner.open, other.open], hash).toEqual([false, false, false]);
      expect(scrolled, hash).toEqual([]);
    }
  });

  it("a click on an in-page link opens the target's boxes before the browser follows it", () => {
    const { outer, inner, other } = setUp("");
    document.getElementById("jump")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect([outer.open, inner.open, other.open]).toEqual([true, true, false]);
  });

  it("a click on a malformed or off-page link opens nothing and does not throw", () => {
    const { outer, inner, other } = setUp("");
    for (const id of ["bad", "out"]) {
      document.getElementById(id)!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    }
    expect([outer.open, inner.open, other.open]).toEqual([false, false, false]);
  });

  it("a hashchange opens the new target's box and scrolls to it", () => {
    const { other, scrolled } = setUp("");
    window.history.replaceState(null, "", "/projects/x/#other-heading");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(other.open).toBe(true);
    expect(scrolled).toEqual(["other-heading"]);
  });
});
