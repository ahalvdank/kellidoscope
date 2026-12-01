import { describe, expect, it } from "vitest";
import { caseStudyJsonLd, homeJsonLd, personId, serializeJsonLd } from "../src/lib/jsonld";

const SITE = "https://example.test";
const FACTS = {
  site: SITE,
  pageTitle: "Andrew Kell | Systems",
  description: "Builder of **auditable** systems.",
  jobTitle: "AI systems builder",
  graduatedFrom: "Georgia Institute of Technology",
  enrolledAt: "Northwestern University Kellogg School of Management",
  resumePath: "/resume.pdf",
  linkedin: "https://www.linkedin.com/in/example",
  github: "https://github.com/example",
};

type Node = Record<string, unknown>;
const graph = (data: object): Node[] => (data as { "@graph": Node[] })["@graph"];

describe("homeJsonLd", () => {
  const nodes = graph(homeJsonLd(FACTS));
  const person = nodes.find((n) => n["@type"] === "Person")!;
  const profile = nodes.find((n) => n["@type"] === "ProfilePage")!;

  it("gives the Person a stable id and has the ProfilePage point at it", () => {
    expect(person["@id"]).toBe("https://example.test/#person");
    expect(personId(SITE)).toBe(person["@id"]);
    expect(profile.mainEntity).toEqual({ "@id": person["@id"] });
  });

  it("states the verified facts and strips ** from the description", () => {
    expect(person).toMatchObject({ name: "Andrew Kell", jobTitle: "AI systems builder", description: "Builder of auditable systems." });
    expect(person.sameAs).toEqual([FACTS.linkedin, FACTS.github]);
    expect(person.subjectOf).toMatchObject({ url: "https://example.test/resume.pdf", encodingFormat: "application/pdf" });
  });

  it("lists graduated schools as alumniOf and the current school only as affiliation", () => {
    expect(person.alumniOf).toEqual({ "@type": "CollegeOrUniversity", name: "Georgia Institute of Technology" });
    expect(person.affiliation).toEqual({ "@type": "CollegeOrUniversity", name: "Northwestern University Kellogg School of Management" });
  });
});

describe("caseStudyJsonLd", () => {
  const data = caseStudyJsonLd({ site: SITE, path: "/projects/vc-diligence/", title: "VC deal-diligence platform | Andrew Kell", description: "About the platform." }) as Node;

  it("is a TechArticle whose headline is the page heading and whose author is the home Person", () => {
    expect(data).toMatchObject({
      "@type": "TechArticle",
      headline: "VC deal-diligence platform",
      description: "About the platform.",
      url: "https://example.test/projects/vc-diligence/",
      author: { "@id": "https://example.test/#person" },
    });
  });
});

describe("serializeJsonLd", () => {
  it("escapes < so copy can never close the script tag", () => {
    const text = serializeJsonLd({ description: "a </script><b>" });
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({ description: "a </script><b>" });
  });
});
