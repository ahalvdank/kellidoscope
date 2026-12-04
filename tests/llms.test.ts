import { describe, expect, it } from "vitest";
import { copyViolations } from "../scripts/copy-rules.mjs";
import { buildLlmsFullTxt, buildLlmsTxt, schematicMarkdown, type LlmsInputs } from "../src/lib/llms";

const INPUT: LlmsInputs = {
  site: "https://example.test",
  email: "me@example.test",
  linkedin: "https://www.linkedin.com/in/example",
  github: "https://github.com/example",
  resumePath: "/resume.pdf",
  title: "Andrew Kell | Tagline",
  hero: { headline: "Engineer.", subhead: "Builder of **auditable** systems.", credentials: ["MBA '26", "Ex-Acme"] },
  flagships: [
    {
      name: "System One",
      metric: "973 filings",
      status: "In daily use.",
      summary: "Does a thing with **bold** figures.",
      links: [{ label: "Case study", href: "/projects/one" }, { label: "Code", href: "repoKey" }],
    },
  ],
  background: {
    roles: [
      { org: "Acme", title: "Manager", dates: "2020 – 2022", track: "Full-Time Operating", summary: "Cut time **40%**.", artifact: { label: "Acme work", href: "/projects/acme", summary: "A **tool** I built." } },
      { org: "Beta", title: "Analyst", dates: "2018 – 2020", track: "MBA Investing", summary: "Did analysis." },
    ],
    education: "BS, **Tech** (2018)",
  },
  howIBuild: { body: "I own **design**.", stack: ["Python", "SQL"], principles: { heading: "Principles", items: [{ title: "Proof", detail: "Show it." }] } },
  buildsHeading: "Independent products",
  builds: [
    { name: "App", summary: "An app.", status: "Pilot not yet run.", links: [{ label: "Open", href: "repoKey" }] },
    {
      name: "Journal & atlas",
      entries: [
        { name: "Cellar", summary: "A cellar.", status: "Live demo", anchor: "cellar" },
        { name: "Prints", summary: "A print studio.", status: "Studio live · ordering off", anchor: "prints" },
      ],
      page: "/projects/journal",
      links: [{ label: "How it works", href: "/projects/journal" }],
    },
  ],
  contact: { body: "Open to **roles**." },
  caseStudies: [
    {
      path: "/projects/one/",
      title: "System One | Andrew Kell",
      description: "d",
      disclaimer: "Figures omitted.",
      body: "Intro [link](/demos/x/) text.\n\n## How it works\n\n- point\n\n### Detail\n",
      appendix: "### Diagram as text\n\nStep one.",
    },
  ],
  traces: [{ slug: "trace-a", title: "Trace A", question: "What changed?" }],
  externalLinks: { repoKey: "https://github.com/example/repo" },
};

describe("buildLlmsTxt", () => {
  const text = buildLlmsTxt(INPUT);

  it("opens with the name, then the headline and subhead as plain text, and carries the site title", () => {
    expect(text.startsWith("# Andrew Kell\n\n> Engineer. Builder of auditable systems.\n")).toBe(true);
    expect(text).toContain("\nSite title: Andrew Kell | Tagline\n");
  });

  it("lists each system with its case-study URL in canonical form and no doubled periods", () => {
    expect(text).toContain("- [System One](https://example.test/projects/one/): 973 filings; In daily use. Does a thing with bold figures.");
    expect(text).not.toContain("..");
  });

  it("lists every trace with its question and its canonical URL", () => {
    expect(text).toContain("- [Trace A](https://example.test/demos/10k-kb/q/trace-a/): What changed?");
  });

  it("links the full text, the résumé, LinkedIn, GitHub and the email", () => {
    for (const expected of ["https://example.test/llms-full.txt", "https://example.test/resume.pdf", "https://www.linkedin.com/in/example", "https://github.com/example", "Email: me@example.test"]) {
      expect(text).toContain(expected);
    }
  });

  it("leaves out the email line when no email is set", () => {
    expect(buildLlmsTxt({ ...INPUT, email: null })).not.toContain("Email:");
  });

  it("contains no ** markers", () => {
    expect(text).not.toContain("**");
  });

  it("lists each role with its track, and its supporting artifact as an absolute URL", () => {
    expect(text).toContain("- Acme: Manager (2020 – 2022; Full-Time Operating). [Acme work](https://example.test/projects/acme/)\n");
    expect(text).toContain("- Beta: Analyst (2018 – 2020; MBA Investing)\n");
  });

  it("lists a case study that no system card links to, and does not repeat one that a card links to", () => {
    const extra = { path: "/projects/two/", title: "Pipelines Two | Andrew Kell", description: "Two pipelines in one system.", body: "" };
    const withExtra = buildLlmsTxt({ ...INPUT, caseStudies: [...INPUT.caseStudies, extra] });
    expect(withExtra).toContain("## More case studies\n\n- [Pipelines Two](https://example.test/projects/two/): Two pipelines in one system.");
    expect(withExtra.match(/projects\/one\//g)).toHaveLength(1);
    expect(text).not.toContain("More case studies");
  });

  it("throws for a system with no case-study link", () => {
    const bad = { ...INPUT, flagships: [{ ...INPUT.flagships[0], links: [{ label: "Code", href: "repoKey" }] }] };
    expect(() => buildLlmsTxt(bad)).toThrow('system "System One" has no case-study link');
  });
});

describe("buildLlmsFullTxt", () => {
  const text = buildLlmsFullTxt(INPUT);

  it("writes a case study's architecture stages in order, with parallel nodes, details and footer", () => {
    const markdown = schematicMarkdown({ stages: [{ title: "In" }, { title: "Agents", nodes: ["A", "B"], detail: "run in parallel" }, { title: "Out" }], footer: "Footer line" });
    expect(markdown).toBe("### Architecture\n\n1. In\n2. Agents (A, B): run in parallel\n3. Out\n\nFooter line");
    expect(schematicMarkdown({ stages: [{ title: "A" }, { title: "B" }] })).toBe("### Architecture\n\n1. A\n2. B");
  });

  it("resolves a siteConfig link key to its URL", () => {
    expect(text).toContain("- [Code](https://github.com/example/repo)");
  });

  it("includes the background, how-I-build text and the stack", () => {
    expect(text).toContain("### Acme\n\nManager, 2020 – 2022 (Full-Time Operating)\n\nCut time 40%.");
    expect(text).toContain("## Principles\n\n- Proof: Show it.");
    expect(text).toContain("I own design.");
    expect(text).toContain("Stack: Python, SQL");
    expect(text).toContain("BS, Tech (2018)");
  });

  it("puts the case study under its own heading, demotes its headings one level and makes links absolute", () => {
    expect(text).toContain("## Case study: System One");
    expect(text).toContain("Page: https://example.test/projects/one/");
    expect(text).toContain("_Figures omitted._");
    expect(text).toContain("### How it works");
    expect(text).toContain("#### Detail");
    expect(text).toContain("[link](https://example.test/demos/x/)");
  });

  it("lists a role's supporting artifact after its summary, as an absolute URL", () => {
    expect(text).toContain("### Acme\n\nManager, 2020 – 2022 (Full-Time Operating)\n\nCut time 40%.\n\n- [Acme work](https://example.test/projects/acme/): A tool I built.\n\n### Beta");
    expect(text).toContain("### Beta\n\nAnalyst, 2018 – 2020 (MBA Investing)\n\nDid analysis.\n\n");
  });

  it("puts a case study's appendix inside its own section, after the body", () => {
    const start = text.indexOf("## Case study: System One");
    const end = text.indexOf("\n## ", start + 1);
    const section = text.slice(start, end);
    expect(section).toContain("#### Detail\n\n### Diagram as text\n\nStep one.");
  });

  it("heads the builds with the copy's heading, not a fixed one", () => {
    const text = buildLlmsFullTxt(INPUT);
    expect(text).toContain("\n## Independent products\n");
    expect(text).not.toContain("Product experiments");
  });

  it("lists a build's entries with their status and the absolute URL of their section", () => {
    const text = buildLlmsFullTxt(INPUT);
    expect(text).toContain("- [Cellar](https://example.test/projects/journal/#cellar) (Live demo): A cellar.");
    expect(text).toContain("- [Prints](https://example.test/projects/journal/#prints) (Studio live · ordering off): A print studio.");
  });

  it("carries the build's pilot status", () => {
    expect(text).toContain("Pilot not yet run.");
  });

  it("throws on a link key that is not set", () => {
    const bad = { ...INPUT, builds: [{ ...INPUT.builds[0], links: [{ label: "Open", href: "missingKey" }] }] };
    expect(() => buildLlmsFullTxt(bad)).toThrow('link "missingKey"');
  });

  it("passes the site's banned-copy rules for clean input", () => {
    expect(copyViolations(text, { rendered: true })).toEqual([]);
  });
});
