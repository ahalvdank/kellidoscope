// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SOURCE = readFileSync("public/scripts/click-tracking.js", "utf8");
type Call = [string, { name: string; data: { ref: string; page: string } }];
const calls = (): Call[] => ((window as any).vaq ?? []).map((args: IArguments) => Array.from(args) as Call);

// Each load adds document listeners that outlive a test, so they are tracked and removed.
let added: [string, EventListenerOrEventListenerObject, boolean?][] = [];
function load(url: string): void {
  window.history.replaceState(null, "", url);
  const original = document.addEventListener.bind(document);
  document.addEventListener = ((type: string, fn: EventListener, capture?: boolean) => {
    added.push([type, fn, capture]);
    original(type, fn, capture);
  }) as typeof document.addEventListener;
  new Function(SOURCE)();
  document.addEventListener = original;
}

const click = (selector: string, type = "click", button = 0) =>
  document.querySelector(selector)!.dispatchEvent(new MouseEvent(type, { bubbles: true, button }));

beforeEach(() => {
  document.body.innerHTML = '<a data-goatcounter-click="resume" href="#r"><span id="inner">Résumé</span></a><a id="plain" href="#p">x</a>';
});
afterEach(() => {
  for (const [type, fn, capture] of added) document.removeEventListener(type, fn, capture);
  added = [];
  sessionStorage.clear();
  delete (window as any).va;
  delete (window as any).vaq;
});

describe("click tracking", () => {
  it("queues a counted click with the link tag and the page", () => {
    load("/projects/10k-kb/?ref=Acme-24");
    click("#inner");
    expect(calls()).toEqual([["event", { name: "resume", data: { ref: "acme-24", page: "/projects/10k-kb/" } }]]);
  });

  it("keeps the tag for later pages in the same tab", () => {
    load("/?ref=acme");
    for (const [type, fn, capture] of added) document.removeEventListener(type, fn, capture);
    added = [];
    delete (window as any).va;
    delete (window as any).vaq;
    load("/projects/vc-diligence/");
    click("#inner");
    expect(calls()[0][1].data).toEqual({ ref: "acme", page: "/projects/vc-diligence/" });
  });

  it.each(["jane@example.com", "a".repeat(41), "-x", "a b", ""])("ignores the tag %j", (tag) => {
    load(`/?ref=${encodeURIComponent(tag)}`);
    click("#inner");
    expect(calls()[0][1].data.ref).toBe("none");
    expect(sessionStorage.getItem("ref")).toBeNull();
  });

  it("ignores uncounted links and right clicks, and counts a middle click", () => {
    load("/");
    click("#plain");
    click("#inner", "auxclick", 2);
    expect(calls()).toEqual([]);
    click("#inner", "auxclick", 1);
    expect(calls()).toHaveLength(1);
  });

  it("does not replace a queue Vercel's script already set up", () => {
    const seen: unknown[] = [];
    (window as any).va = (...args: unknown[]) => seen.push(args);
    load("/");
    click("#inner");
    expect(seen).toHaveLength(1);
  });
});
