---
title: Andrew Kell | Strategy Through Applied AI
description: "Engineer, operator, and investor bridging executive economics and grounded AI systems—across SEC research, venture diligence, and enterprise operations."
hero:
  headline: Engineer. Operator. Investor. Built to own the whole stack.
  subhead: Most initiatives stall between the executives who own the economics and the engineers who build the systems. I work across both—anticipating failure modes early, translating between strategy and minutiae, and using AI to ship grounded solutions at a completely different pace.
  credentials:
    - Georgia Tech ChemE
    - Ex-ExxonMobil
    - Ex-McMaster-Carr
    - Kellogg MBA '26
  cta:
    label: Inspect 10-K Query Traces
    href: /demos/10k-kb
  secondaryCta:
    label: View Résumé
    href: resumePath
flagships:
  - name: 10-K / 10-Q research knowledge base
    metric: 973 filings · 186 companies
    status: In daily use
    summary: Point-in-time SEC research engine spanning 2022–2026 filings. It combines semantic search with a bitemporal knowledge graph, so every chunk carries its source filing and section and a query can see what was known at that time.
    links:
      - label: Inspect query traces
        href: /demos/10k-kb
      - label: How it works
        href: /projects/10k-kb
  - name: VC deal-diligence platform
    metric: ~60h → ~25h per deal
    status: Fund standard
    summary: Multi-agent diligence engine adopted as an early-stage CPG fund's standard workflow. It pins deal facts to source pages, builds live-formula financial models and runs adversarial IC-memo reviews, cutting average diligence time per deal by more than half.
    links:
      - label: How it works
        href: /projects/vc-diligence
  - name: Catalog content pipelines
    metric: ~75% less copy effort
    status: Part of a wider system run on 10 pilots
    summary: Two connected LLM pipelines for an industrial supplier's catalog discover buyer-defining product attributes, then draft rubric-scored copy. They cut copy effort per page ~75% as part of a wider system, built by the team I led, that cut new-product launch time 40–60% across 10 pilots.
    links:
      - label: See the pipelines
        href: /projects/catalog-pipelines
  - name: Portfolio manager
    metric: Daily use since spring 2025
    status: Human-in-the-loop
    summary: Systematic equity research and decision-support engine pairing a custom transformer regime autoencoder and multi-horizon ML models with cross-account tax-lot checks and a shadow-mode agent committee. Retrains must pass promotion gates, and every trade requires explicit human approval.
    links:
      - label: How it works
        href: /projects/portfolio-manager
background:
  heading: Operating background
  roles:
    - org: Tyree & D'Angelo Partners
      title: MBA Investment Intern, Lower Middle Market Buyouts
      dates: Sep 2026 – Dec 2026
      track: MBA Investing
      summary: "Supporting the **Fund IV staffing thesis**: location-quotient market sizing, a quantitative scorecard that ranks hundreds of staffing firms per metro, and reusable AI screening workflows (Claude skills) so the deal team can keep screening after the internship."
    - org: Beckett Industries
      title: Senior Associate (part-time), early-stage CPG venture fund (Fund I)
      dates: Mar 2025 – present
      track: Part-Time Investing
      summary: Led deal diligence, IC memos and partner recommendations, and built Fund I's portfolio construction and return model. Designed, directed and approved the fund's multi-agent diligence platform, cutting average diligence time from **~60 hours per deal to ~25**.
    - org: Impact Engine
      title: VC Lab Fellow
      dates: Aug 2025 – Dec 2025
      track: MBA Investing
      summary: Authored a solar investment thesis by modeling project-level cash flows (residential, C&I, utility-scale) under rate, incentive and policy scenarios; community and utility-scale economics hold without federal tax credits.
    - org: McMaster-Carr
      title: Research & Strategy Manager · Product Development Manager · FP&A Project Manager
      dates: 2023 – 2026
      track: Full-Time Operating
      summary: Led an **8-person team** building an agentic product-development workflow that cut new-product launch time **40–60% across 10 pilots**. Managed the 6-person analytics team as its throughput rose **~33%**, and designed an LLM copy workflow that cut copy effort per product page **~75%**.
      artifact:
        label: "Interactive artifact: Customer segmentation dashboard (synthetic data)"
        href: /projects/segmentation-dashboard/#dashboard
        summary: "A self-serve dashboard I built in Tableau, used by FP&A, senior leadership, customer service and marketing. The version here runs on synthetic data and drills from the whole US down to a county, opens an industry to its companies and ranks top and bottom performers."
    - org: ExxonMobil
      title: Commercial Scheduler (Ethane & Ethylene) · Strategic Business Analyst · Process Engineer
      dates: 2018 – 2023
      track: Full-Time Operating
      summary: Process engineering, strategic analysis and commercial scheduling across Houston, Corpus Christi and Baton Rouge. Coordinated **53 term and spot contracts** with the trader to help capture **$7M margin** during Winter Storm Uri.
  education: MBA, Northwestern University Kellogg School of Management (expected Dec 2026) · B.S. Chemical & Biomolecular Engineering, Georgia Institute of Technology (2018)
  link:
    label: Full work history on the résumé
    href: resumePath
howIBuild:
  heading: How I build
  body: Before AI, I solved operational and commercial bottlenecks with engineering models, Excel, and Tableau. The core process hasn't changed—diagnose the real constraint, anticipate where a solution will break, and iterate against reality. Today, AI multiplies how fast I can expand context, test hypotheses, and ship working systems. I own system architecture, data modeling, evaluation harnesses, and adversarial reviews end to end, directing multi-agent coding workflows as execution multipliers while keeping human ownership of correctness and reliability.
  stack: [Python, SQL / Postgres, LightGBM / XGBoost, Knowledge graphs / RAG, TypeScript / React, Astro, Supabase]
  principles:
    heading: Operating principles
    items:
      - title: Provenance over fluency
        detail: Every claim traces to a primary source, filing section, or page number—never ungrounded prose.
      - title: Promotion gates over demos
        detail: Models and agent workflows prove themselves in shadow mode or side-by-side evals before touching live decisions.
      - title: Human sign-off on high-stakes actions
        detail: Agents handle synthesis, modeling, and adversarial critique; humans own final approval.
      - title: Strong hypotheses, zero ego
        detail: Anticipate failure modes before the work starts, test against real data, and pivot the moment an approach stops holding up.
builds:
  heading: Product experiments
  subtitle: Full-stack consumer, 3D spatial and multi-user apps built for wine education and collection management.
  cards:
    - name: Wine journal
      preview: cellarPreview
      previewAlt: Screenshot of the wine journal's 3D cellar
      clip: cellarClip
      clipCaption: "Screen recording of the live wine journal's read-only demo collection: the 3D cellar, the catalog, one bottle and the atlas."
      summary: Full-stack cellar manager pairing tasting notes and inventory tracking with a 3D rack of photo-labeled bottles and an interactive terrain atlas of wine regions.
      links:
        - label: Open the demo collection
          href: cellarApp
    - name: Class tasting
      preview: classTastingPreview
      previewAlt: Screenshot of the instructor's run console beside a student's class-tasting sheet
      clip: classTastingClip
      clipCaption: "Screen recording of a staged class on a local copy of the app: invented instructor and students, one wine, reveal and scoring. The instructor's console is on the left, one student's phone on the right."
      summary: Wine Professional 25-point tasting platform for wine classes. Answer keys are isolated on the server, so students can never read them; each sheet is scored point by point at the reveal, and the class sees an anonymous comparison of answers.
      status: Built for a Level III class; first pilot not yet run.
      links:
        - label: Try the demo class
          href: classTastingDemo
          event: demo-class
        - label: See how it works
          href: classTastingApp
    - name: Blind-tasting game
      preview: blindTastingPreview
      previewAlt: Screenshot of the blind-tasting game
      clip: blindTastingClip
      clipCaption: "Screen recording of the live blind-tasting game, one practice round. The recording script simulated the phone's motion sensors for the swirl, nose and sip."
      summary: "Phone-motion practice app for the Wine Professional Level III deductive tasting exam: swirl, nose and sip a simulated glass, submit your tasting sheet and get a 25-point rubric breakdown."
      links:
        - label: Play it
          href: blindTastingApp
        - label: Code
          href: blindTastingRepo
          event: repo
contact:
  heading: Let's talk
  body: Open to leadership and builder roles across **AI transformation and analytics**, **operating leadership**, and **venture and PE investing**. Relocating to Atlanta in early 2027; open to remote.
---
