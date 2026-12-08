---
title: Andrew Kell | Strategy Through Applied AI
description: "Engineer, operator and investor working between executive economics and grounded AI systems, in SEC research, venture diligence and enterprise operations."
hero:
  headline: Engineer. Operator. Investor. Built to own the whole stack.
  subhead: Most initiatives stall between the executives who own the economics and the engineers who build the systems. I work across both. I look for failure modes early, translate between strategy and the details, and use AI to ship grounded solutions much faster.
  credentials:
    - text: Georgia Tech ChemE
      logo: /logos/georgia-tech.svg
      note: ChemE
    - text: Ex-ExxonMobil
      logo: /logos/exxonmobil.svg
      note: 2018–23
    - text: Ex-McMaster-Carr
      logo: /logos/mcmaster-carr.svg
      note: 2023–26
    - text: Kellogg MBA '26
      logo: /logos/kellogg.png
      logoDark: /logos/kellogg-white.png
      note: MBA '26
  cta:
    label: Inspect 10-K Query Traces
    href: /demos/10k-kb
  secondaryCta:
    label: View Résumé
    href: resumePath
flagships:
  - name: 10-K / 10-Q research knowledge base
    preview: filingsKbPreview
    previewDark: filingsKbDarkPreview
    previewAlt: "Screenshot of one cited source in a 10-K query trace: NVIDIA's FY2022 Item 1A risk factors, scored 0.484, with the quoted passage highlighted"
    metric: 973 filings · 186 companies
    status: Active research use
    summary: A point-in-time research engine over SEC filings from 2022 to 2026, combining semantic search with a bitemporal knowledge graph, so a query sees what was known at that time. Retrieval scores 0.96 recall@10 on a 30-question public eval (65 of 68 relevant passages), and I dropped one trace that passed every automated check but failed my own review.
    links:
      - label: Inspect query traces
        href: /demos/10k-kb
      - label: How it works
        href: /projects/10k-kb
  - name: VC deal-diligence platform
    preview: vcDiligencePreview
    previewDark: vcDiligenceDarkPreview
    previewAlt: "Screenshot of the method selection step for the synthetic Example Crisps deal: each valuation method, whether it applies and why, with the VC method recommended"
    metric: ~60h → ~25h per deal
    status: Fund standard
    summary: A multi-agent diligence platform that became an early-stage CPG fund's standard workflow. It ties deal facts to their source pages, builds financial models with live formulas and puts the IC memo through adversarial review, and average diligence time per deal fell by more than half.
    links:
      - label: How it works
        href: /projects/vc-diligence
  - name: Catalog content pipelines
    preview: catalogQaPreview
    previewDark: catalogQaDarkPreview
    previewAlt: Screenshot of the catalog QA view on synthetic data, with presentation, candidate, kept and excluded attribute counts above the per-run results for each product family
    metric: ~75% less copy effort
    status: 10-pilot system
    summary: Two connected LLM pipelines for an industrial supplier's catalog find the attributes that define a product page, then draft copy and score it against a rubric, cutting copy effort per page ~75%. They are one part of an agentic product-development system, built by the 8-person team I led, that cut new-product launch time 40–60% across 10 pilots.
    links:
      - label: See the pipelines
        href: /projects/catalog-pipelines
  - name: Portfolio manager
    preview: portfolioPreview
    previewAlt: Screenshot of the portfolio manager dashboard on synthetic demo data
    metric: Daily use since spring 2025
    status: Human-in-the-loop
    summary: An AI governance sandbox for high-stakes decisions, tested on my own equity research. ML models at several horizons, a custom transformer regime autoencoder, a shadow-mode agent committee and cross-account tax checks share one decision loop. New components must pass promotion gates in shadow mode, and every order except a protective stop needs my approval.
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
      summary: "Supported the **Fund IV staffing thesis** with location-quotient market sizing and a quantitative scorecard that ranked hundreds of staffing firms per metro. Encoded the screening method in reusable AI workflows (Claude skills), handed off so the firm can continue the screening work after the internship."
    - org: Beckett Industries
      title: Senior Associate (part-time), early-stage CPG venture fund (Fund I)
      dates: Mar 2025 – present
      track: Part-Time Investing
      summary: Led deal diligence, IC memos and partner recommendations, and built Fund I's portfolio construction and return model. Designed, directed and approved the fund's multi-agent diligence platform, cutting average diligence time from **~60 hours per deal to ~25**.
    - org: Impact Engine
      title: VC Lab Fellow
      dates: Aug 2025 – Dec 2025
      track: MBA Investing
      summary: Authored a solar investment thesis by modeling project-level cash flows for residential, community, C&I and utility-scale solar under rate, incentive and policy scenarios. In that modeling, community and utility-scale projects kept their economics without federal tax credits.
    - org: McMaster-Carr
      title: Research & Strategy Manager · Product Development Manager · FP&A Project Manager
      dates: Mar 2023 – Aug 2026
      track: Full-Time Operating
      summary: Led an **8-person team** building an agentic product-development workflow that cut new-product launch time **40–60% across 10 pilots**. Managed the 6-person analytics team and raised its output from 43 to 57 data requests per person per day (**~33%**), and designed an LLM copy workflow that cut copy effort per product page **~75%**.
      artifact:
        label: "Interactive artifact: Customer segmentation dashboard (synthetic data)"
        href: /projects/segmentation-dashboard/#dashboard
        summary: "A self-serve dashboard I built in Tableau, used by FP&A, senior leadership, customer service and marketing. The version here runs on synthetic data and drills from the whole US down to a county, opens an industry to its companies and ranks top and bottom performers."
    - org: ExxonMobil
      title: Commercial Scheduler (Ethane & Ethylene) · Strategic Business Analyst · Process Engineer
      dates: Dec 2018 – Mar 2023
      track: Full-Time Operating
      summary: Process engineering, strategic analysis and commercial scheduling across Houston, Corpus Christi and Baton Rouge. When Winter Storm Uri shut down Gulf Coast refineries and steam crackers, coordinated **53 term and spot contracts** with the trader to take on the excess ethane and ethylene at low prices and help capture **$7M margin**.
  education: MBA, Northwestern University Kellogg School of Management (Dec 2026) · B.S. Chemical & Biomolecular Engineering, Georgia Institute of Technology (2018)
  link:
    label: Full work history on the résumé
    href: resumePath
howIBuild:
  heading: How I build
  body: Before AI, I solved operational and commercial bottlenecks with engineering models, Excel and Tableau. The process is the same now. I find the real constraint, work out where a solution will break and test it against reality. What AI changes is how fast I can take in context, test hypotheses and ship working systems. I own the architecture, data modeling, evaluation harnesses and adversarial reviews. Coding agents multiply the execution, and I stay responsible for whether the result is correct and reliable.
  stack: [Python, SQL / Postgres, LightGBM / XGBoost, Knowledge graphs / RAG, TypeScript / React, Astro, Supabase]
  principles:
    heading: Operating principles
    items:
      - title: Provenance over fluency
        detail: Every claim traces to a primary source, filing section or page number.
      - title: Promotion gates over demos
        detail: Models and agent workflows prove themselves in shadow mode or side-by-side evals before they touch live decisions.
      - title: Human sign-off on high-stakes actions
        detail: Agents do the synthesis, modeling and adversarial critique. People give final approval.
builds:
  heading: Independent products
  subtitle: "A domain-craft and full-stack engineering lab: consumer, 3D spatial and multi-user apps for wine education and collection management."
  cards:
    - name: Wine journal & 3D atlas
      preview: cellarPreview
      previewAlt: Screenshot of the wine journal's 3D cellar, a stone-vaulted passage between wooden wine racks
      clip: cellarClip
      clipCaption: "Screen recording of the live wine journal's read-only demo collection: the 3D cellar, the catalog, one bottle and the atlas."
      page: /projects/wine-platform
      # Flipping a status (Map prints to live, say) is one line here; also update that part's section in copy-wine-platform.md.
      entries:
        - name: 3D cellar
          summary: A Three.js cellar of bottle models with photo labels, where a usable photo exists.
          status: Live demo
          anchor: 3d-cellar
        - name: Wine atlas
          summary: A MapLibre atlas of wine regions on 3D terrain.
          status: Live
          anchor: wine-atlas
        - name: Map prints
          summary: Poster studio for region maps; checkout and fulfillment code built, tested only against stand-ins.
          status: Studio live · ordering off
          anchor: map-prints
        - name: Sommelier
          summary: Offline knowledge base built from four wine reference books.
          status: In development
          anchor: sommelier
      links:
        - label: Open the demo collection
          href: cellarApp
          event: demo-cellar
        - label: How it works
          href: /projects/wine-platform
    - name: Class tasting
      preview: classTastingPreview
      previewPortrait: classTastingPortraitPreview
      previewDim: true
      previewAlt: Screenshot of a student's class-tasting sheet
      clip: classTastingClip
      clipCaption: "Screen recording of a staged class on a local copy of the app: invented instructor and students, one wine, reveal and scoring. The instructor's console is on the left, one student's phone on the right."
      summary: Replaces paper tasting sheets in wine classes. Students calibrate their tasting in real time, answer keys stay on the server, and each sheet is scored point by point at the reveal. Demoed to the program, revised to its requests, dry-run tested, and now used live in every class of a Chicago wine professional program.
      links:
        - label: Try demo
          href: classTastingDemo
          event: demo-class
        - label: Overview
          href: classTastingApp
    - name: Blind-tasting game
      preview: blindTastingPreview
      previewPortrait: blindTastingPortraitPreview
      previewDim: true
      previewAlt: Screenshot of the blind-tasting game
      clip: blindTastingClip
      clipCaption: "Screen recording of the live blind-tasting game, one practice round. The recording script simulated the phone's motion sensors for the swirl, nose and sip."
      summary: "Practice deductive tasting without the cost of frequent in-person blind tastings. You can't smell through a phone, so the game uses visual aroma cues as the nearest stand-in: swirl, nose and sip a simulated glass, fill in the sheet and get a 25-point breakdown."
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
