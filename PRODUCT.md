# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: hiring managers and investors at AI-transformation, operating-leadership and venture/PE organizations. They are deciding whether one person can own a whole stack, from the economics to the working system, and they want to inspect evidence rather than take claims on trust. Many arrive from a résumé or LinkedIn link and skim first, then open one case study or demo.

Secondary: recruiters and technical reviewers who follow a case study into its architecture, evals and limits.

## Product Purpose

kellidoscope.com is Andrew Kell's portfolio. Since v5 the home page leads with an Operating & AI leader positioning: a hero and three-column scope bar, a track record of operating and investing roles as collapsed `<details>` rows (fully in the HTML and printed open), operating principles, then four systems (catalog pipelines, a VC deal-diligence platform, an SEC filings knowledge base and a portfolio manager presented as an AI governance sandbox) and three independent wine products, each with a case study. A `← All work` link and a `Next case study` bar walk visitors through the case studies in order. Success: a visitor can verify what was built, how it was evaluated and what its limits are, and reaches out or opens the résumé.

## Positioning

Operator, engineer and investor in one person, proven by inspectable work: live query traces over real filings, synthetic-data demos that say they are synthetic, and status labels that say exactly what is and is not live. A neighboring portfolio could not truthfully copy the cross-over of ExxonMobil and McMaster-Carr operating experience, venture diligence and self-designed AI systems, nor the provenance behind each claim.

## Operating Context

Static Astro site (React islands for the trace viewer, QA explorer and segmentation dashboard) deployed on Vercel. Copy lives in `content/*.md`; the build runs six post-build checks (leak, rendered copy, machine-readable, CSP hashes, leak denylist, bundle budget). Light and dark themes with a system/light/dark toggle. A résumé PDF and llms.txt files are generated from the same copy.

## Capabilities and Constraints

- Copy and claims: only facts the author has agreed to appear in public text. Beckett platform wording leads with "designed, directed and approved". Andrew wrote code on his software work and AI coding agents multiplied execution; never say he wrote none or claim he wrote all of it. Each case study's My role names that build's own decisions; the old "engineering team lead" / "staff engineers" boilerplate is retired and banned. No unverified causal claims about why a system behaves as it does; state method and numbers. `scripts/check-rendered-copy.mjs` enforces banned wording on every built page, and `tests/home-copy.test.ts` pins the hero block.
- Honest status: demos use invented data and say so; anything not launched (for example map-print ordering) is labeled, never implied live. Map images keep their data credits.
- No availability framing: no banners, badges or "open to work" styling. The v4 contact-copy lock (the role-menu paragraph) is intentionally retired as of v5 (2026-12-09): the contact block is the heading, the four contact links and one logistics line, pinned by `tests/home-copy.test.ts`.
- Technical gates: CSP hash check, 250 KB / 80 KB bundle budget, Selected work at least 1.25x the area of Independent products on the home page, WCAG AA contrast in both themes.
- Third-party fonts load from Google Fonts (allowed by the CSP in `vercel.json`).

## Brand Commitments

Name: Andrew Kell. Voice is plain, first person and specific; numbers and sources over adjectives. Logos (Georgia Tech, ExxonMobil, McMaster-Carr, Kellogg) keep their own colors and are never recolored or boxed. In dark mode a logo may be swapped for its owner's official dark-surface (white or light) wordmark, shown with `.light-only` / `.dark-only`; we never make or recolor one ourselves. The current visual system is recorded in DESIGN.md (Option B, Crisp Archival Oxblood).

## Evidence on Hand

Live 10-K query traces (`/demos/10k-kb`), five case studies under `/projects/`, screen recordings and posters in `public/media/`, a synthetic Example Crisps workbook, a synthetic segmentation dashboard, the résumé PDF, and public repos for the filings KB and blind-tasting game. There are no customer testimonials, press quotes or third-party benchmarks; do not fabricate any.

## Product Principles

1. Provenance over fluency: every claim traces to a source or a labeled demo.
2. Show the work: let the visitor inspect traces, formulas and limits instead of reading adjectives.
3. Status honesty: say what is live, staged, synthetic or switched off.
4. Restraint: the work leads; the interface recedes.
5. Every change passes the build gates before it ships.

## Accessibility & Inclusion

WCAG AA text contrast in light and dark, keyboard-operable disclosures, menus and dialogs, content that works with JavaScript off where the page is static, and motion only under `prefers-reduced-motion: no-preference`.
