import { plainText } from "./emphasis";

const CONTEXT = "https://schema.org";

/** Stable id for the Person, so every page's structured data points at one entity. */
export const personId = (site: string | URL): string => new URL("/#person", site).href;

export interface HomeFacts {
  site: string | URL;
  /** The hero subhead, shown on the page and reused as the Person's description. */
  description: string;
  jobTitle: string;
  /** A school the person has graduated from (alumniOf). */
  graduatedFrom: string;
  /** A school the person is enrolled at now (affiliation, never alumniOf). */
  enrolledAt: string;
  resumePath: string;
  linkedin: string;
  github: string;
  pageTitle: string;
}

/**
 * ProfilePage + Person for the home page. Every string is copy that appears on the page; the
 * post-build check (scripts/check-machine-readable.mjs) fails if one does not.
 */
export function homeJsonLd(facts: HomeFacts): object {
  const { site } = facts;
  const home = new URL("/", site).href;
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "ProfilePage",
        "@id": new URL("/#profile", site).href,
        url: home,
        name: facts.pageTitle,
        mainEntity: { "@id": personId(site) },
      },
      {
        "@type": "Person",
        "@id": personId(site),
        name: "Andrew Kell",
        url: home,
        jobTitle: facts.jobTitle,
        description: plainText(facts.description),
        alumniOf: { "@type": "CollegeOrUniversity", name: facts.graduatedFrom },
        affiliation: { "@type": "CollegeOrUniversity", name: facts.enrolledAt },
        sameAs: [facts.linkedin, facts.github],
        subjectOf: {
          "@type": "DigitalDocument",
          name: "Résumé",
          url: new URL(facts.resumePath, site).href,
          encodingFormat: "application/pdf",
        },
      },
    ],
  };
}

export interface CaseStudyFacts {
  site: string | URL;
  /** Site path, e.g. "/projects/vc-diligence/". */
  path: string;
  /** The page's copy title, "Heading | Andrew Kell"; the heading becomes the TechArticle headline. */
  title: string;
  /** The page's meta description. */
  description: string;
}

/** TechArticle for a case study, authored by the home page's Person. */
export function caseStudyJsonLd(facts: CaseStudyFacts): object {
  const [headline] = facts.title.split(" | ");
  return {
    "@context": CONTEXT,
    "@type": "TechArticle",
    headline,
    description: facts.description,
    url: new URL(facts.path, facts.site).href,
    author: { "@id": personId(facts.site) },
  };
}

/** JSON for a <script type="application/ld+json"> body: "<" is escaped so it can never close the tag. */
export const serializeJsonLd = (data: object): string => JSON.stringify(data).replace(/</g, "\\u003c");
