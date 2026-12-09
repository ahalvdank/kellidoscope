import { getEntry } from "astro:content";
import { siteConfig } from "../data/siteConfig";
import { getManifest } from "../data/traces";
import { catalogLlmsAppendix } from "./catalog/llmsText";
import { schematicMarkdown, type LlmsInputs } from "./llms";

const CASE_STUDIES = [
  { id: "copy-10k-kb", path: "/projects/10k-kb/" },
  { id: "copy-vc-diligence", path: "/projects/vc-diligence/" },
  { id: "copy-portfolio-manager", path: "/projects/portfolio-manager/" },
  { id: "copy-segmentation-dashboard", path: "/projects/segmentation-dashboard/" },
  { id: "copy-catalog-pipelines", path: "/projects/catalog-pipelines/", appendix: catalogLlmsAppendix },
  { id: "copy-wine-platform", path: "/projects/wine-platform/" },
] as const;

/**
 * Reads the copy files the pages render, so /llms.txt and /llms-full.txt cannot drift from them.
 * @throws Error when a copy file or one of its required sections is missing.
 */
export async function loadLlmsInputs(site: URL): Promise<LlmsInputs> {
  const home = await getEntry("copy", "copy-home");
  const data = home?.data;
  if (!data?.hero || !data.scope || !data.work || !data.leadership || !data.principles || !data.builds || !data.contact) {
    throw new Error("content/copy-home.md is missing sections llms.txt needs");
  }
  const caseStudies = await Promise.all(
    CASE_STUDIES.map(async (study) => {
      const { id, path } = study;
      const entry = await getEntry("copy", id);
      if (!entry) throw new Error(`content/${id}.md is not in the copy collection`);
      // A study with parts (the wine platform) lists each part's status, which lives only in its frontmatter.
      const parts = entry.data.parts && ["### Parts and status", "", ...entry.data.parts.map((part) => `- [${part.name}](${new URL(`${path}#${part.anchor}`, site).href}) (${part.status}): ${part.summary}`)].join("\n");
      const diagrams = [entry.data.schematic && schematicMarkdown(entry.data.schematic), parts, "appendix" in study && study.appendix()];
      const appendix = diagrams.filter(Boolean).join("\n\n") || undefined;
      return { path, title: entry.data.title, description: entry.data.description, disclaimer: entry.data.disclaimer, body: entry.body ?? "", appendix };
    }),
  );
  return {
    site: site.href,
    email: siteConfig.contactEmail,
    linkedin: siteConfig.linkedin,
    github: siteConfig.github,
    resumePath: siteConfig.resumePath,
    title: data.title,
    hero: { ...data.hero, credentials: data.hero.credentials.map((credential) => credential.text) },
    scope: data.scope,
    flagships: data.work.pairs.flatMap((pair) => pair.cards),
    leadership: data.leadership,
    principles: data.principles,
    buildsHeading: data.builds.heading,
    builds: data.builds.cards,
    contact: data.contact,
    caseStudies,
    traces: getManifest().traces.filter((trace) => trace.featured),
    externalLinks: siteConfig as unknown as Record<string, string | null>,
  };
}
