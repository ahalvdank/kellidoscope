---
title: Andrew Kell | Auditable AI decision systems
description: "Andrew Kell architects and ships auditable AI systems: a 10-K research knowledge base, a VC diligence platform and a portfolio manager, with how each one works and, where it was tested, the results."
hero:
  eyebrow: Auditable AI decision systems
  headline: I architect and ship auditable AI systems for high-stakes decisions.
  subhead: Enterprise operator and AI systems builder across analytics, venture diligence and multi-agent engineering, from a bitemporal SEC-filings knowledge graph to a venture fund's standard diligence workflow.
  credentials:
    - Kellogg MBA '26
    - Ex-McMaster-Carr (Research & Strategy Manager)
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
    status: In daily use, as part of my portfolio manager.
    summary: Semantic search plus a bitemporal knowledge graph over SEC filings dated 2022 to 2026, with the source filing and section on every chunk.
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
      - label: Inspect the query traces
        href: /demos/10k-kb
      - label: How the knowledge base works
        href: /projects/10k-kb
  - name: VC deal-diligence platform
    metric: ~60h → ~25h per deal
    status: Adopted as the fund's standard diligence process.
    summary: A multi-agent diligence and investment-memo platform for an early-stage CPG venture fund. Specialist agents draft and review the work, and average diligence time per deal fell by more than half.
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
      - label: How the diligence platform works
        href: /projects/vc-diligence
  - name: Portfolio manager
    metric: Daily use since spring 2025
    status: Human-in-the-loop.
    summary: A personal monitoring and decision-support system that combines gradient-boosted tree ensembles, hidden Markov regime models and a committee of specialist agents. Every trade recommendation needs human approval.
    schematic:
      label: Portfolio manager decision loop, ending at human approval
      stages:
        - title: Market data
        - title: Model ensembles + regime models
          nodes: [LightGBM / XGBoost / CatBoost, Random forest, LSTM / transformer, Hidden Markov regimes]
        - title: Specialist agent committee
          detail: Fundamentals, valuation, macro, catalyst and devil's advocate
        - title: Human approval required
          detail: Every trade recommendation, approved over Telegram
          highlight: true
      footer: Models must pass promotion gates before use; new features run in paper trading / shadow mode first
    links:
      - label: How the portfolio manager works
        href: /projects/portfolio-manager
moreWork:
  heading: Enterprise work
  cards:
    - name: Catalog content pipelines
      summary: "Two connected LLM pipelines for an industrial supplier's product catalog: one discovers which attributes define a new product presentation, the other drafts the presentation copy."
      links:
        - label: See the pipelines
          href: /projects/catalog-pipelines
    - name: Segmentation dashboard
      summary: "An interactive rebuild, on synthetic data, of a self-serve dashboard I built in Tableau, used by FP&A, senior leadership, customer service and marketing. The rebuild drills from the whole US down to a county, opens an industry to its companies and ranks top and bottom performers."
      links:
        - label: Try the dashboard
          href: /projects/segmentation-dashboard/#dashboard
background:
  heading: Operating background
  roles:
    - org: Tyree & D'Angelo Partners
      title: MBA Investment Intern, Lower Middle Market Buyouts
      dates: Sep 2026 – Dec 2026
      summary: "Supporting the Fund IV staffing thesis: location-quotient market sizing, a scorecard that ranks hundreds of staffing firms per metro, and reusable AI screening workflows (Claude skills) so the firm can keep screening after the internship."
    - org: Early-stage CPG venture fund (Fund I)
      title: Senior Associate (part-time)
      dates: Mar 2025 – present
      summary: Led diligence and IC memos with partner recommendations, and built Fund I's portfolio construction and return model. Designed, directed and approved the fund's multi-agent diligence platform, which cut average diligence time from **about 60 hours per deal to about 25**.
      links:
        - label: VC deal-diligence platform
          href: /projects/vc-diligence
    - org: McMaster-Carr
      title: Research & Strategy Manager · Product Development Manager · FP&A Project Manager
      dates: 2023 – 2026
      summary: Led an **8-person team** building an agentic product-development workflow that cut new-product launch time **40–60%** across 10 pilots. Managed the 6-person analytics team as its throughput rose **about 33%**, and cut copy effort per product page **about 75%** with an LLM copy workflow.
      links:
        - label: Catalog content pipelines
          href: /projects/catalog-pipelines
        - label: Segmentation dashboard
          href: /projects/segmentation-dashboard
    - org: ExxonMobil
      title: Commercial Scheduler (Ethane & Ethylene) · Strategic Business Analyst · Process Engineer
      dates: 2018 – 2023
      summary: Process engineering, business analysis and commercial scheduling in Houston, Corpus Christi and Baton Rouge. Coordinated 53 term and spot contracts with the trader to help capture **$7M margin** during Winter Storm Uri.
  education: MBA, Northwestern University Kellogg School of Management (expected Dec 2026) · B.S. Chemical & Biomolecular Engineering, Georgia Institute of Technology (2018)
  link:
    label: Full work history on the résumé
    href: resumePath
howIBuild:
  heading: How I build
  body: I own system architecture, data modeling, evaluation design and adversarial reviews end to end. I direct multi-agent coding workflows for implementation, treating AI coding agents as execution multipliers while keeping human ownership of correctness, auditability and reliability.
  stack: [Python, SQL / Postgres, LightGBM / XGBoost, Knowledge graphs / RAG, TypeScript / React, Astro, Supabase]
builds:
  heading: Interactive product builds
  subtitle: Full-stack consumer apps, a 3D cellar and a multi-user class app, built for wine education and collection management.
  cards:
    - name: Wine journal
      preview: cellarPreview
      previewAlt: Screenshot of the wine journal's 3D cellar
      clip: cellarClip
      clipCaption: "Screen recording of the live wine journal's read-only demo collection: the 3D cellar, the catalog, one bottle and the atlas."
      summary: A journal of my own tastings with stock tracking, a 3D cellar of photo-labeled bottles and an atlas of wine regions.
      links:
        - label: Open the demo collection
          href: cellarApp
    - name: Class tasting
      preview: classTastingPreview
      previewAlt: Screenshot of the instructor's run console beside a student's class-tasting sheet
      clip: classTastingClip
      clipCaption: "Screen recording of a staged class on a local copy of the app: invented instructor and students, one wine, reveal and scoring. The instructor's console is on the left, one student's phone on the right."
      summary: A shared Wine Professional 25-point tasting sheet for a wine class. Each student's sheet is scored against the instructor's answer key, with point-by-point feedback. Students can never read the answer key.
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
      summary: "A phone-motion practice round for the Wine Professional Level III deductive tasting exam: swirl, nose and sip a simulated glass, fill in the tasting sheet, and get a 25-point scored report."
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
