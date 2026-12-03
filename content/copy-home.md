---
title: Andrew Kell | Auditable AI decision systems
description: "Andrew Kell architects and ships auditable AI systems: a 10-K research knowledge base, a VC diligence platform, catalog content pipelines and a portfolio manager, with how each one works and, where it was tested, the results."
hero:
  eyebrow: Auditable AI decision systems
  headline: I architect and ship auditable AI systems for high-stakes decisions.
  subhead: Operator, investor, and AI systems builder, combining enterprise team leadership at McMaster-Carr and ExxonMobil, venture investing at an early-stage CPG fund, and agentic systems across SEC research, merchandising, and diligence.
  credentials:
    - Kellogg MBA '26
    - Ex-McMaster-Carr (Research & Strategy Mgr)
    - Ex-ExxonMobil
    - Georgia Tech ChemE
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
    summary: Point-in-time SEC research engine over filings dated 2022 to 2026. It pairs semantic search with a bitemporal knowledge graph, so every chunk carries its source filing and section and a query can see what was known at that time.
    schematic:
      label: Knowledge base pipeline, from SEC filings to a cited answer
      stages:
        - title: SEC filings
          detail: 973 filings · 186 companies · 2022–2026
        - title: Section-anchored chunks + bitemporal graph
          detail: Prior versions are closed out, never deleted
        - title: Grounded answer + citation trail
          detail: Every citation names its filing and section
          highlight: true
      footer: "Point-in-time queries: see what was known at that time"
    links:
      - label: Inspect query traces
        href: /demos/10k-kb
      - label: How it works
        href: /projects/10k-kb
  - name: VC deal-diligence platform
    metric: ~60h → ~25h per deal
    status: Fund's standard workflow
    summary: Multi-agent diligence engine adopted as an early-stage CPG fund's standard workflow. It pins deal facts to their source and page, builds live-formula financial models and puts the IC memo through adversarial review. Average diligence time per deal fell by more than half.
    schematic:
      label: Diligence workflow, from deal documents to a reviewed memo
      stages:
        - title: Deal documents + prior deal data
          detail: Fact tables and a vector store, with source and page on every fact
        - title: Specialist agents
          nodes: [Model builders, Drafting agents, Judges, Critics]
        - title: Committee review
          detail: Adversarial reviewer, associate and partner roles
        - title: IC memo + live-formula models
          detail: Final review and approval by a human
          highlight: true
      footer: ~60h → ~25h per deal, on 4 deals before and 4 after
    links:
      - label: How it works
        href: /projects/vc-diligence
  - name: Catalog content pipelines
    metric: ~75% less copy effort per page
    status: Part of a wider system run on 10 pilots
    summary: A new product page needs the right attributes and copy that explains them. I owned and designed two connected LLM pipelines for an industrial supplier's catalog that do both, cutting total copy effort per page about 75%. They are part of a wider system, built by the team I led, that cut new-product launch time 40–60% across 10 pilots.
    schematic:
      label: Catalog content pipelines, from catalog source data to finished copy
      stages:
        - title: Catalog source data
          detail: Product specs, family attributes and similar pages' copy
        - title: Stage 1 · Attribute discovery
          detail: Finds which attributes define a new product page and labels each one's role
        - title: Stage 2 · Copy generation
          detail: Drafts, scores and revises copy against a quality rubric
        - title: Finished copy, ready for review
          detail: Saved with its quality score
          highlight: true
      footer: ~75% less copy effort per page, in a time study of about 100 pages
    links:
      - label: See the pipelines
        href: /projects/catalog-pipelines
  - name: Portfolio manager
    metric: Daily use since spring 2025
    status: Human-in-the-loop
    summary: "Systematic equity research and decision support with a custom transformer autoencoder I designed and trained for market regimes, separate model engines for 5-day and 63-day horizons, wash-sale and tax-lot checks, and an agent committee running in shadow mode. Retrains that miss their promotion gates are not promoted, and every trade recommendation needs human approval."
    schematic:
      label: Portfolio manager decision loop, ending at human approval
      stages:
        - title: Market data
          detail: 60-day windows of 15 market features feed the regime encoder
        - title: Model engines + regime models
          nodes: [LightGBM / XGBoost, Random forest / ElasticNet, Custom transformer autoencoder, Hidden Markov regimes, LSTM volatility forecaster]
        - title: Specialist agent committee (shadow mode)
          detail: Fundamentals, valuation, macro, catalyst, devil's advocate and knowledge base
        - title: Tax checks
          detail: Wash sales across accounts, tax lots and holding periods
        - title: Human approval required
          detail: Every trade recommendation, approved over Telegram
          highlight: true
      footer: Models must pass promotion gates before use; new features run in paper trading / shadow mode first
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
    - org: Early-stage CPG venture fund (Fund I)
      title: Senior Associate (part-time)
      dates: Mar 2025 – present
      track: MBA Investing
      summary: Led deal diligence, IC memos and partner recommendations, and built Fund I's portfolio construction and return model. Designed, directed and approved the fund's multi-agent diligence platform, cutting average diligence time from **~60 hours per deal to ~25**.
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
  body: I own system architecture, data modeling, evaluation harnesses and adversarial reviews end to end. I direct multi-agent coding workflows to accelerate implementation, treating coding agents as execution multipliers while retaining full ownership of correctness, auditability and reliability.
  stack: [Python, SQL / Postgres, LightGBM / XGBoost, Knowledge graphs / RAG, TypeScript / React, Astro, Supabase]
  principles:
    heading: Operating principles
    items:
      - title: Provenance over fluency
        detail: Every claim traces to a primary source, filing section or page number, never ungrounded prose.
      - title: Promotion gates over demos
        detail: Models and agent workflows prove themselves in shadow mode or side-by-side evals before touching live decisions.
      - title: Human sign-off on high-stakes actions
        detail: Agents do the heavy lifting on synthesis, modeling and adversarial critique; humans own final approval.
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
