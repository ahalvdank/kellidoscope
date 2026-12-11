---
title: VC deal-diligence platform | Andrew Kell
description: An agentic diligence platform for an early-stage CPG venture fund, still its standard diligence process. Average diligence time fell from about 60 hours per deal to about 25.
disclaimer: All deal data, company names and fund figures omitted.
catches:
  - title: "Caught #1: a valuation method applied at the wrong stage"
    body: "In a snack brand's convertible-note deal, the IC-review agent found the scorecard method anchored to a seed-stage benchmark, although the company already had substantial trailing revenue. It also found that the return math left out dilution from the coming Series A, which overstated the return multiple by about 20%. Both were corrected in the model, and Series A dilution is now built into the platform's return calculations."
  - title: "Caught #2: a broken formula, fixed at the cell"
    body: "In a Series A beverage deal, the drafting agent writing the ownership section found the financial model showing ownership about six times the figure in the approved valuation file. The cause was one formula pointing at an operating-expense cell instead of the post-money valuation. It was fixed at that cell, and the memo was not rewritten to fit the wrong number."
  - title: "Caught #3: a deck that marketed the original budget"
    body: "In the same deal, the first checkpoint flagged two different revenue figures for the year as critical. The financial-modeling stage traced the deck's figure to the original budget; the company's own reforecast was about 11.5% lower and relied on booking about three-quarters of the year's revenue in a single month of channel fill. The devil's-advocate agent graded that revenue pillar weak, and it became the deal's central finding."
---

An agentic diligence platform for an early-stage CPG venture fund. It is still the fund's standard diligence process. Average diligence time fell from about 60 hours per deal to about 25, roughly 58% less. The baseline is the time I spent on each of the four deals before the platform existed (30, 80, 70 and 60 hours); the next four averaged 25. The sample is small: 4 deals before and 4 after.

## Methods

The platform selects valuation methods by company stage and the data available: revenue multiples, the VC method for convertible notes and SAFEs, DCF (CAPM, a VC-adjusted CAPM, or WACC when the company has debt), and a scorecard method for seed-stage companies with a benchmark. It presents every method's result, flags methods that differ by more than 50%, and recommends one method with a justification rather than blending them. Its financial models are Excel workbooks with live formulas, so the numbers in the memo can be audited cell by cell. The agents supply the assumptions; Python code, not the LLM, writes every formula, and the stage fails if fewer than 30% of the workbook's cells are formulas.

## How it works

- **Knowledge base.** Prior deal data, licensed market data and industry research, and the target company's own documents.
- **Two-layer retrieval.** Structured fact tables that can be queried like a database, plus a pgvector database of chunked embeddings for semantic matching. Retrieval uses parent-child chunking: it finds small chunks and returns the full parent passage. Chunks are split by headings and chapters, a whole table stays in one chunk, and the target size is about 500–700 tokens.
- **Tables.** A parser pulls tables out before embedding, and their data is also structured into SQL and JSON. That fact basis is what review agents check against and what drafting agents work from.
- **Provenance.** Every chunk and every fact carries its source, page, document name, date and exact original wording.

### Agents

- **Specialists:** valuation and model builders, drafting agents that each own one memo section, judge agents, and critics.
- **A committee** that reviews the full package, with distinct roles: an adversarial reviewer, an associate, a partner and others.
- **One orchestrator,** in custom Python rather than an agent framework, runs the stages. The model writes its reasoning to a separate journal, with my responses, so the reasoning can be reviewed independently of the result.
- **A retrospective** reviews that journal after a deal and records lessons for the next diligence; so far I have run it by hand.

### Engineering

Stages are idempotent and resumable. The harness is model- and provider-agnostic: OpenAI, Anthropic or local models, assignable per role.

## My role

I designed, directed and approved the platform. I wrote code, and AI coding agents multiplied execution. I set the direction, designed the system and the agent flow, inspected the work, approved the pull requests, and audited the outputs and tuned the prompts against actual memos and files. I was the final judge of quality on the financial models and memos. I also made these technical decisions: the database schema, the embedding model, the chunking strategy, the repo and branching workflow, and the evaluation protocol.

## Evaluation

- **Development benchmark, not a held-out test.** My 4 hand-written diligence reports were the benchmark. I would generate a report, compare it against mine, tune, and move on to the next report and model.
- **Embedding choice by experiment.** In my tests, OpenAI text-embedding-3-large was not meaningfully better than text-embedding-3-small, so I selected small, which is about 6× cheaper.
