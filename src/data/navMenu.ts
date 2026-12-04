import { siteConfig } from "./siteConfig";

/** Everything the top bar's Work menu reaches, so a visitor can switch between pages without going home. */
export const NAV_GROUPS: { heading: string; links: { label: string; href: string }[] }[] = [
  {
    heading: "Case studies",
    links: [
      { label: "10-K / 10-Q knowledge base", href: "/projects/10k-kb/" },
      { label: "VC deal-diligence platform", href: "/projects/vc-diligence/" },
      { label: "Catalog content pipelines", href: "/projects/catalog-pipelines/" },
      { label: "Portfolio manager", href: "/projects/portfolio-manager/" },
      { label: "Wine journal & 3D atlas", href: "/projects/wine-platform/" },
    ],
  },
  {
    heading: "Interactive demos",
    links: [
      { label: "10-K query traces", href: "/demos/10k-kb/" },
      { label: "Segmentation dashboard", href: "/projects/segmentation-dashboard/#dashboard" },
      { label: "Catalog QA view", href: "/projects/catalog-pipelines/#qa-view" },
    ],
  },
  {
    heading: "Wine apps",
    links: [
      { label: "Wine journal", href: siteConfig.cellarApp },
      { label: "Class tasting demo", href: siteConfig.classTastingDemo },
      { label: "Blind-tasting game", href: siteConfig.blindTastingApp },
      { label: "All independent products", href: "/#experiments" },
    ],
  },
];
