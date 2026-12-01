import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkMachineReadable, jsonLdBlocks, jsonLdProblems } from "../scripts/check-machine-readable.mjs";
import { copyViolations } from "../scripts/copy-rules.mjs";

const ORIGIN = "https://example.test";
const page = (body: string, ld: unknown, description = "Meta words.") =>
  `<!doctype html><html><head><title>T</title><meta name="description" content="${description}" />` +
  `<script type="application/ld+json">${typeof ld === "string" ? ld : JSON.stringify(ld)}</script></head><body>${body}</body></html>`;

const problems = (html: string) => jsonLdProblems(html, ORIGIN);

describe("jsonLdBlocks", () => {
  it("returns the text of each ld+json block and ignores other scripts", () => {
    const html = `<script>var x=1</script><script type="application/ld+json">{"a":1}</script><script type="application/ld+json">{"b":2}</script>`;
    expect(jsonLdBlocks(html)).toEqual(['{"a":1}', '{"b":2}']);
  });
});

describe("jsonLdProblems", () => {
  const person = { "@type": "Person", "@id": `${ORIGIN}/#person`, name: "Andrew Kell", url: `${ORIGIN}/`, sameAs: ["https://github.com/x"] };

  it("passes data whose claims are on the page", () => {
    expect(problems(page("<h1>Andrew Kell</h1>", person))).toEqual([]);
  });

  it("flags JSON that does not parse", () => {
    expect(problems(page("<p>x</p>", "{not json"))).toEqual(["jsonld-invalid-json"]);
  });

  it("flags a name, headline, description or jobTitle that the page does not show", () => {
    expect(problems(page("<p>Someone else</p>", person))).toEqual(["jsonld-not-on-page:name=Andrew Kell"]);
    expect(problems(page("<p>Andrew Kell</p>", { ...person, jobTitle: "Astronaut" }))).toEqual(["jsonld-not-on-page:jobTitle=Astronaut"]);
  });

  it("accepts a claim that is only in the meta description", () => {
    expect(problems(page("<p>x</p>", { ...person, name: "Meta words." }))).toEqual([]);
  });

  it("flags an @id or url on another host and an insecure sameAs", () => {
    const html = page("<p>Andrew Kell</p>", { ...person, "@id": "https://kellidoscope.com/#person", sameAs: ["http://x.test"] });
    expect(problems(html)).toEqual(["jsonld-foreign-@id:https://kellidoscope.com/#person", "jsonld-insecure-sameAs:http://x.test"]);
  });

  it("runs the copy rules and the phone-number rule over every string", () => {
    const html = page("<p>Andrew Kell</p>", { ...person, telephone: "404-357-9516", slogan: "Beckett Industries" });
    expect(problems(html).sort()).toEqual(["jsonld-fund-name", "jsonld-phone-number"]);
  });
});

describe("copy rules: phone numbers", () => {
  it.each(["404-357-9516", "(404) 357-9516", "+1 404.357.9516", "404 357 9516"])("flags %s", (number) => {
    expect(copyViolations(`Call ${number} today`)).toContain("phone-number");
  });

  it.each(["973 filings · 186 companies", "accession 0001045810-26-000021", "394,913 chunks", "2026-12-01", "$4.5 billion charge"])(
    "does not flag %s",
    (text) => {
      expect(copyViolations(text)).not.toContain("phone-number");
    },
  );
});

describe("checkMachineReadable on a built site", () => {
  let dist: string;
  const write = (rel: string, content: string) => {
    const file = join(dist, rel);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, content);
  };
  beforeEach(() => {
    dist = mkdtempSync(join(tmpdir(), "machine-readable-"));
    write("index.html", page("<h1>Andrew Kell</h1>", { name: "Andrew Kell" }));
    write("projects/one/index.html", "<html></html>");
    write("llms.txt", `# Andrew Kell\n- [One](${ORIGIN}/projects/one/)\n- [CV](${ORIGIN}/cv.pdf)\n`);
    write("cv.pdf", "%PDF-");
    write("llms-full.txt", "# Andrew Kell\n");
  });
  afterEach(() => rmSync(dist, { recursive: true, force: true }));

  it("passes a clean site", () => {
    expect(checkMachineReadable(dist, ORIGIN)).toEqual([]);
  });

  it("flags a missing llms file", () => {
    rmSync(join(dist, "llms-full.txt"));
    expect(checkMachineReadable(dist, ORIGIN)).toEqual(["llms-full.txt:missing"]);
  });

  it("flags banned copy and a phone number in an llms file", () => {
    write("llms-full.txt", "I wrote it. Call 404-357-9516.\n");
    expect(checkMachineReadable(dist, ORIGIN)).toEqual(["llms-full.txt:phone-number", "llms-full.txt:wrote-or-coded"]);
  });

  it("flags a link to a page or file that is not in dist", () => {
    write("llms.txt", `- [Gone](${ORIGIN}/projects/gone/)\n- [Nope](${ORIGIN}/nope.pdf)\n`);
    expect(checkMachineReadable(dist, ORIGIN)).toEqual(["llms.txt:dead-link:/nope.pdf", "llms.txt:dead-link:/projects/gone/"]);
  });

  it("ignores links to other hosts and skips trace pages", () => {
    write("llms.txt", "- [Elsewhere](https://github.com/x)\n");
    write("demos/10k-kb/q/a/index.html", page("<p>production wrote parity</p>", { name: "not on page" }));
    expect(checkMachineReadable(dist, ORIGIN)).toEqual([]);
  });

  it("reports a JSON-LD problem with its page path", () => {
    write("projects/one/index.html", page("<p>x</p>", { name: "Nowhere" }));
    expect(checkMachineReadable(dist, ORIGIN)).toEqual(["projects/one/index.html:jsonld-not-on-page:name=Nowhere"]);
  });
});
