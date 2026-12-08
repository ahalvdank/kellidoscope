import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

// Page copy lives in content/*.md so tests/copy-rules.test.ts can check every public sentence.
const link = z.object({
  label: z.string(),
  // A site path ("/projects/10k-kb") or a key of siteConfig ("blindTastingRepo").
  href: z.string(),
  event: z.enum(["repo", "demo-class", "demo-cellar"]).optional(),
});

// A system's stage-by-stage overview, drawn by SystemSchematic in a case study's #architecture
// section. Its labels are copy like any other.
const schematic = z.object({
  label: z.string(),
  stages: z
    .array(
      z.object({
        title: z.string(),
        detail: z.string().optional(),
        // Parallel steps inside one stage, drawn side by side.
        nodes: z.array(z.string()).optional(),
        highlight: z.boolean().optional(),
      }),
    )
    .min(2),
  footer: z.string().optional(),
});

const card = z.object({
  name: z.string(),
  summary: z.string(),
  // One short proof line shown at the top of the card.
  metric: z.string().optional(),
  // Site path under public/; the card shows no image when it is unset or the file is missing.
  thumbnail: z.string().nullable().optional(),
  thumbnailAlt: z.string().optional(),
  // A siteConfig "*Preview" key naming the card's screenshot, with its alt text.
  preview: z.string().optional(),
  previewAlt: z.string().optional(),
  // A siteConfig "*Preview" key for a 4:5 crop of the same screenshot, used beside the text from sm up.
  previewPortrait: z.string().optional(),
  // A siteConfig "*Preview" key for the same view captured in dark mode; it replaces the light capture in dark.
  previewDark: z.string().optional(),
  // A stark white capture with no dark twin: lowered to brightness(0.88) in dark mode.
  previewDim: z.boolean().optional(),
  // A siteConfig "*Clip" key naming the card's screen recording, with its caption.
  clip: z.string().optional(),
  clipCaption: z.string().optional(),
  status: z.string().optional(),
  links: z.array(link).min(1),
});

// One part of a product shown on its home card, with a status a visitor can trust. Flipping a part to live is a one-line
// change here in the copy; the home card, its case study and llms.txt all read it.
const ENTRY_STATUSES = ["Live demo", "Live", "Studio live · ordering off", "In development"] as const;
const entry = z.object({
  name: z.string(),
  summary: z.string(),
  status: z.enum(ENTRY_STATUSES),
  // The id of the entry's section on the card's case study.
  anchor: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
});

// A product card in the independent-products section: either one summary, or entries that replace it.
const buildCard = card
  .extend({
    summary: z.string().optional(),
    entries: z.array(entry).min(1).optional(),
    // The card's case study, which its entries link into.
    page: z.string().startsWith("/projects/").optional(),
  })
  .refine((c) => Boolean(c.summary) !== Boolean(c.entries), { message: "a build card has a summary or entries, not both" })
  .refine((c) => !c.entries || Boolean(c.page), { message: "a card with entries needs the page they link into" });

const textLink = link.pick({ label: true, href: true });

const copy = defineCollection({
  loader: glob({ pattern: ["copy-*.md", "architecture-matrix.md"], base: "./content" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    disclaimer: z.string().optional(),
    catches: z.array(z.object({ title: z.string(), body: z.string() })).optional(),
    schematic: schematic.optional(),
    hero: z
      .object({
        headline: z.string(),
        subhead: z.string(),
        // `text` is what machines read (the logo's alt text, llms files); `note` is the caption under the logo.
        // logoDark: the owner's official dark-surface wordmark, shown instead of logo in dark mode (DESIGN.md, Shape).
        credentials: z.array(z.object({ text: z.string(), logo: z.string(), logoDark: z.string().optional(), note: z.string() })).min(1),
        cta: textLink,
        secondaryCta: textLink,
      })
      .optional(),
    flagships: z.array(card).optional(),
    background: z
      .object({
        heading: z.string(),
        roles: z
          .array(
            z.object({
              org: z.string(),
              title: z.string(),
              dates: z.string(),
              summary: z.string(),
              // Full-time operating roles are drawn with an accent so they stand out from MBA-era roles.
              track: z.enum(["Full-Time Operating", "MBA Investing", "Part-Time Investing"]),
              // A site page that supports this role and has no card of its own; the label is the whole link text.
              artifact: textLink.extend({ summary: z.string() }).optional(),
            }),
          )
          .min(1),
        education: z.string(),
        link: textLink,
      })
      .optional(),
    howIBuild: z
      .object({
        heading: z.string(),
        body: z.string(),
        stack: z.array(z.string()).min(1),
        principles: z.object({ heading: z.string(), items: z.array(z.object({ title: z.string(), detail: z.string() })).min(1) }),
      })
      .optional(),
    builds: z.object({ heading: z.string(), subtitle: z.string(), cards: z.array(buildCard) }).optional(),
    contact: z.object({ heading: z.string(), body: z.string() }).optional(),
  }),
});

export const collections = { copy };
