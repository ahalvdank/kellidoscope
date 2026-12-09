import { plainText } from "./emphasis";

/** Everything /llms.txt and /llms-full.txt say comes from these inputs, which are the pages' own copy. */
export interface LlmsInputs {
  site: string;
  email: string | null;
  linkedin: string;
  github: string;
  resumePath: string;
  /** The home page's <title>. */
  title: string;
  hero: { headline: string; subhead: string; credentials: string[] };
  flagships: {
    name: string;
    metric?: string;
    status?: string;
    summary: string;
    links: { label: string; href: string }[];
  }[];
  /** The executive scope bar under the hero: three headed columns of short results. */
  scope: { columns: { heading: string; items: string[] }[] };
  /** The track record: employers grouped by kind, each with its dated roles. */
  leadership: {
    heading: string;
    groups: { heading: string; roles: TrackRecordRole[] }[];
    education: string;
  };
  principles: { heading: string; columns: { heading: string; items: { title: string; detail: string }[] }[] };
  /** The independent-products section's heading, from the home copy. */
  buildsHeading: string;
  /** A build has a summary, or entries that link into its case study (`page`). */
  builds: {
    name: string;
    summary?: string;
    status?: string;
    entries?: { name: string; summary: string; status: string; anchor: string }[];
    page?: string;
    links: { label: string; href: string }[];
  }[];
  contact: { note: string };
  /** `appendix` is extra Markdown for /llms-full.txt (e.g. a diagram as text), placed after the body in the study's section. */
  caseStudies: { path: string; title: string; description: string; disclaimer?: string; body: string; appendix?: string }[];
  traces: { slug: string; title: string; question: string }[];
  /** siteConfig keys the copy's links may name (e.g. "cellarApp"), resolved to URLs. */
  externalLinks: Record<string, string | null>;
}

/** One employer in the track record. */
export interface TrackRecordRole {
  org: string;
  dates: string;
  track: string;
  summary: string;
  intro?: string;
  positions?: { title: string; dates: string; bullets?: string[] }[];
  notes?: string[];
  beats?: { title: string; detail: string }[];
  artifact?: { label: string; href: string };
}

const roles = (input: LlmsInputs): TrackRecordRole[] => input.leadership.groups.flatMap((group) => group.roles);

/** A site URL in its canonical form: pages end in "/", files (with an extension) do not. */
function abs(site: string, path: string): string {
  const url = new URL(path, site);
  const last = url.pathname.split("/").pop() ?? "";
  if (last !== "" && !last.includes(".")) url.pathname += "/";
  return url.href;
}
const heading = (title: string): string => title.split(" | ")[0];

function link(input: LlmsInputs, href: string): string {
  if (href.startsWith("/")) return abs(input.site, href);
  const url = input.externalLinks[href];
  if (!url) throw new Error(`llms: link "${href}" is neither a site path nor a set siteConfig key`);
  return url;
}

const traceUrl = (input: LlmsInputs, slug: string): string => abs(input.site, `/demos/10k-kb/q/${slug}/`);

/** The case studies' own headings, one level lower, with site links made absolute. */
function caseStudyBody(input: LlmsInputs, body: string): string {
  return body
    .replace(/^(#{2,5}) /gm, (_, hashes: string) => `${hashes}# `)
    .replace(/\]\(\//g, `](${abs(input.site, "/")}`)
    .trim();
}

export interface Schematic {
  stages: { title: string; detail?: string; nodes?: string[] }[];
  footer?: string;
}

const stageLine = (stage: Schematic["stages"][number]): string =>
  [stage.title, stage.nodes?.length ? `(${stage.nodes.join(", ")})` : null, stage.detail ? `: ${stage.detail}` : null]
    .filter(Boolean)
    .join(" ")
    .replace(" :", ":");

/** A case study's #architecture overview as Markdown, so the page's diagram reaches /llms-full.txt. */
export function schematicMarkdown({ stages, footer }: Schematic): string {
  const lines = ["### Architecture", "", ...stages.map((stage, index) => `${index + 1}. ${stageLine(stage)}`)];
  if (footer) lines.push("", footer);
  return lines.join("\n");
}

/** /llms.txt: a short index of who this is, the selected work, and where the evidence lives. */
export function buildLlmsTxt(input: LlmsInputs): string {
  const lines: string[] = [
    "# Andrew Kell",
    "",
    `> ${plainText(input.hero.headline)} ${plainText(input.hero.subhead)}`,
    "",
    input.hero.credentials.join(" · "),
    "",
    `Site title: ${input.title}`,
    "",
    "## Selected work",
    "",
  ];
  const caseStudyPath = (name: string) =>
    input.flagships.find((card) => card.name === name)?.links.find((l) => l.href.startsWith("/projects/"))?.href;
  for (const card of input.flagships) {
    const path = caseStudyPath(card.name);
    if (!path) throw new Error(`llms: system "${card.name}" has no case-study link`);
    const facts = [card.metric, card.status].filter(Boolean).map((fact) => fact!.replace(/\.$/, "")).join("; ");
    lines.push(`- [${card.name}](${abs(input.site, path)}): ${facts}. ${plainText(card.summary)}`);
  }
  const linked = new Set(input.flagships.map((card) => abs(input.site, caseStudyPath(card.name)!)));
  const unlinked = input.caseStudies.filter((study) => !linked.has(abs(input.site, study.path)));
  if (unlinked.length > 0) {
    lines.push("", "## More case studies", "");
    for (const study of unlinked) lines.push(`- [${heading(study.title)}](${abs(input.site, study.path)}): ${plainText(study.description)}`);
  }
  lines.push("", "## Query traces", "", "Replayable answers over a public sample of SEC filings, each citing its filing and section.", "");
  for (const trace of input.traces) lines.push(`- [${trace.title}](${traceUrl(input, trace.slug)}): ${trace.question}`);
  lines.push("", `## ${input.leadership.heading}`, "");
  for (const role of roles(input)) {
    const artifact = role.artifact ? `. [${role.artifact.label}](${link(input, role.artifact.href)})` : "";
    lines.push(`- ${role.org} (${role.dates}; ${role.track}): ${plainText(role.summary).replace(/\.$/, "")}${artifact}`);
  }
  lines.push(`- ${plainText(input.leadership.education)}`);
  lines.push("", "## Links", "");
  lines.push(`- [Full text of this site for language models](${abs(input.site, "/llms-full.txt")})`);
  lines.push(`- [Résumé (PDF)](${abs(input.site, input.resumePath)})`);
  lines.push(`- [LinkedIn](${input.linkedin})`, `- [GitHub](${input.github})`);
  if (input.email) lines.push(`- Email: ${input.email}`);
  return `${lines.join("\n")}\n`;
}

/** /llms-full.txt: the home page, the track record, every case study and the query traces as plain Markdown. */
export function buildLlmsFullTxt(input: LlmsInputs): string {
  const lines: string[] = [
    "# Andrew Kell",
    "",
    `> ${plainText(input.hero.headline)} ${plainText(input.hero.subhead)}`,
    "",
    input.hero.credentials.join(" · "),
    "",
    `Site title: ${input.title}`,
    "",
    `Site: ${abs(input.site, "/")}`,
    "",
    "## Scope",
    "",
  ];
  for (const column of input.scope.columns) {
    lines.push(`### ${column.heading}`, "");
    for (const entry of column.items) lines.push(`- ${plainText(entry)}`);
    lines.push("");
  }
  lines.push(`## ${input.leadership.heading}`, "");
  for (const group of input.leadership.groups) {
    lines.push(`### ${group.heading}`, "");
    for (const role of group.roles) {
      lines.push(`#### ${role.org}`, "", `${role.dates} (${role.track})`, "", plainText(role.summary), "");
      if (role.intro) lines.push(role.intro, "");
      for (const position of role.positions ?? []) {
        lines.push(`- ${position.title}, ${position.dates}`);
        for (const bullet of position.bullets ?? []) lines.push(`  - ${bullet}`);
      }
      for (const note of role.notes ?? []) lines.push(`- ${note}`);
      for (const beat of role.beats ?? []) lines.push(`- ${beat.title}: ${beat.detail}`);
      if (role.artifact) lines.push(`- [${role.artifact.label}](${link(input, role.artifact.href)})`);
      lines.push("");
    }
  }
  lines.push(plainText(input.leadership.education), "", `## ${input.principles.heading}`, "");
  for (const column of input.principles.columns) {
    lines.push(`### ${column.heading}`, "");
    for (const principle of column.items) lines.push(`- ${principle.title}: ${principle.detail}`);
    lines.push("");
  }
  lines.push("## Selected work", "");
  for (const card of input.flagships) {
    lines.push(`### ${card.name}`, "");
    if (card.metric) lines.push(`- Headline: ${card.metric}`);
    if (card.status) lines.push(`- Status: ${card.status}`);
    lines.push("", plainText(card.summary), "");
    for (const l of card.links) lines.push(`- [${l.label}](${link(input, l.href)})`);
    lines.push("");
  }
  lines.push(`## ${input.buildsHeading}`, "");
  for (const build of input.builds) {
    lines.push(`### ${build.name}`, "");
    if (build.summary) lines.push(build.summary);
    for (const entry of build.entries ?? []) {
      lines.push(`- [${entry.name}](${abs(input.site, build.page ?? "/")}#${entry.anchor}) (${entry.status}): ${entry.summary}`);
    }
    if (build.status) lines.push("", build.status);
    lines.push("");
    for (const l of build.links) lines.push(`- [${l.label}](${link(input, l.href)})`);
    lines.push("");
  }
  lines.push("## Contact", "", input.contact.note, "");
  if (input.email) lines.push(`- Email: ${input.email}`);
  lines.push(`- [LinkedIn](${input.linkedin})`, `- [GitHub](${input.github})`, `- [Résumé (PDF)](${abs(input.site, input.resumePath)})`, "");
  for (const study of input.caseStudies) {
    lines.push(`## Case study: ${heading(study.title)}`, "", `Page: ${abs(input.site, study.path)}`, "");
    if (study.disclaimer) lines.push(`_${study.disclaimer}_`, "");
    lines.push(caseStudyBody(input, study.body), "");
    if (study.appendix) lines.push(study.appendix.trim(), "");
  }
  lines.push("## Query traces", "", "Each trace is a replayable question over a public sample of SEC filings, with the answer's citations, the filing passages behind them and an audit note.", "");
  for (const trace of input.traces) lines.push(`- [${trace.title}](${traceUrl(input, trace.slug)}): ${trace.question}`);
  return `${lines.join("\n")}\n`;
}
