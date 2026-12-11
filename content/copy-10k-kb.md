---
title: 10-K / 10-Q research knowledge base | Andrew Kell
description: The portfolio manager's research knowledge base for cited questions across SEC filings, with every passage dated by its filing, over a private 973-filing corpus. Replayable query traces from a separate public 61-filing sample, with the evals and limits.
---

The portfolio manager's research knowledge base for SEC filings. I ask it ad-hoc questions about 10-Ks when I weigh changes to the portfolio or watchlist, and it gives the portfolio manager's agents reputable, cited financial details to work from. It is built to answer cross-year questions with each sentence cited to its source. For example: *How did NVIDIA's risk-factor disclosures on export controls and customer concentration change between its FY2022 and FY2026 10-Ks?* Every passage and claim is dated by its filing, and superseded versions are kept rather than deleted. Date-filtered queries over those versions are the next piece of work.

The private corpus holds 973 filings from 186 companies: mostly 10-Ks, plus 44 10-Qs and some 20-Fs, filed 2022–2026. The public demo is a separate 61-filing sample that anyone can replay.

- 394,913 text chunks, embedded with Qwen3-Embedding-0.6B and stored in ChromaDB
- 45,791 entities and 70,458 relationships
- 40,910 claims extracted by an LLM into 9 claim types, including risks, material events, capital structure, legal proceedings and guidance

I use it live for research: I ask it questions through its explorer front end, and agents run ad-hoc analysis on it. What runs in shadow mode is its wiring into my portfolio manager's n8n workflows and approval triggers, where its filing signals are computed but change no recommendation.

The design boundary: in the portfolio manager, filings serve manual fundamental research today, with automated signals in shadow mode. They are built to act as asymmetric risk vetoes and as verbatim citations for adversarial review, not as short-horizon return predictors.

## Query traces

The traces come from a public rewrite of the pipeline, run on a sample of 61 filings: 12 companies, five fiscal years each, plus one 10-K/A.

For each question, retrieval takes the top 20 chunks per filing and section. Passages that score under a display cutoff of 0.35 are not shown to the model. The rest, up to 40, go to `claude-sonnet-4-6`, which answers in single sentences, each one citing the passages behind it. A trace shows that answer, every passage with its score and SEC link, up to 10 of the best rejected candidates (some traces have none), and the claims behind it.

I ran thirteen questions. A UNH question passed the automated checks but failed my own review on three weak sentences, so I dropped it. The other twelve are exported, and the demo features eight of them.

## How the private pipeline works

- Section detection for 10-K and 10-Q items, then sentence-boundary chunking of long sections.
- Claude extraction into a closed vocabulary of claim and entity types.
- Identifier-first entity linking: ticker or CIK first, then a fuzzy name match. Ambiguous matches go to a manual-review queue.
- Time-decayed confidence on extracted facts.
- A query layer with semantic vector search, graph and SQL lookups and traversal, a read-only FastAPI and React explorer, and agent skills that query it.

### Operational controls

Versioning is bitemporal: prior versions are closed out, never deleted, so the record of what was on file at each date is kept. Each chunk carries its filing and section, for example *Item 1A Risk Factors*. Extraction is limited to a fixed set of claim and entity types, and ambiguous entity matches go to a manual-review queue for a person to check.

## Filing signals (shadow mode only)

Three signals compare a filing with the prior year's: tone shift (embedding drift between a section and the same section a year earlier), FinBERT sentiment shift, and an LLM claim-by-claim diff between the two filings. I got the tone-shift idea from the *Lazy Prices* paper. I did not replicate the paper and make no claim about returns.

Their wiring into the portfolio manager's n8n workflows and approval triggers runs in shadow mode: the system computes the signals but keeps them switched off for trading, so the knowledge base does not drive trades.

FinBERT reads at most 512 tokens. In the public sample, 747 of the 2,898 chunks scored (25.8%) were longer and were truncated, so their sentiment reflects only their first 512 tokens.

## The public rewrite

The public repository is a rewrite of the private pipeline: the code is rewritten, not copied. The v3 extraction prompt and the extractions it produced come over unchanged and are committed to the repository. `make traces-from-cache` rebuilds every trace from the committed answers with no API key and no network. `make sample-refresh` re-runs extraction live, with your own API key and at your cost.

## My role

I set the architecture: bitemporal versioning that closes out old facts instead of deleting them, identifier-first entity linking with a manual-review queue, and a closed vocabulary of claim types. I chose the extraction model by A/B test, keeping Sonnet 4.6 over Sonnet 5 and the open models, and I designed the evals, freezing the 30 recall questions before building any pool and labeling every sheet blind. I wrote code, and AI coding agents multiplied execution.

## Known limits

**Private system**

- The filing signals' wiring into the portfolio manager's workflows runs in shadow mode only.
- The corpus is mostly 10-Ks: 44 10-Qs, some 20-Fs and no 8-Ks.
- About 25,000 entity-resolution reviews are still open.
- Ingests ran as manual batches through mid-November 2026.

**Public sample**

- **Sample size.** 12 companies, 61 filings and 12 traces, one run and one model each. They show how the pipeline works; they don't evaluate it.
- **Fidelity coverage.** The section-text fidelity check covers 682 of 824 sections. Sections the private pipeline split, and sections the public detector did not find, are not in it.
- **Sentiment truncation.** FinBERT truncated 747 of the 2,898 chunks it scored (25.8%). 4 of the 96 signal rows have no sentiment or tone value.
- **Same-day amendment.** AMD filed its FY2025 10-K and 10-K/A on the same day (2026-02-04), so a date-based point-in-time query can't show the 17 superseded claims. The AMD trace shows them from their close-out record instead.
- **Missing MD&A.** No Item 7 is detected in Intel's 10-Ks, and CVX, JPM and XOM incorporate theirs by reference, so the questions avoid Item 7 for those four companies.
- **Table figures.** A number that a cited passage holds only as a bare table cell is checked by a person, not by code. 8 of the 144 numbers in the 12 answers are on that audit list.
- **Reproducing extractions.** The committed extractions come from the private pipeline. A new model run will not reproduce them exactly.
