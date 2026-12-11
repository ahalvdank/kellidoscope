---
title: Catalog content pipelines | Andrew Kell
description: Two pipelines Andrew Kell owned and designed for an industrial supplier, turning product catalog source data into structured, reviewable content.
disclaimer: Sanitized for portfolio use. Names, tables and data are omitted or synthetic.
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
---

Two connected LLM pipelines for an industrial supplier's product catalog. One discovers which attributes define a new product page; the other drafts that page's copy. The diagrams and QA view below call such a page a *product page*: the way a set of related products is laid out and described for buyers. The page covers both designs, the QA view used to check them and a prompt refactor. Company, table and product names are removed, and the QA data is synthetic.

## Two connected pipelines

- **Attribute discovery** searches the catalog for product pages that share a primary feature, gathers their attributes, and uses an LLM to keep the ones that matter and label each one's role.
- **Copy generation** extracts features, turns them into customer benefits, then drafts, scores and revises copy against a quality rubric until it clears the bar.
- **The hand-off:** discovered attributes and similar-product-page copy become the raw input for feature identification in the copy pipeline.

**Stack:** Python, SQL Server, Elasticsearch, BGE-large-en-v1.5 embeddings, TF-IDF pre-filtering, LLM chat completions, prompt engineering with a role/task/context/output structure in XML sections, and HTML QA dashboards.

In a time study of about 100 product pages, the LLM copy workflow cut total copy effort per page by about 75%: from 4–8 hours, counting everyone involved in drafting, review and rewriting, to about 1–2 hours.

The two pipelines are one part of an agentic product-development system, built by the 8-person team I led. Across the 10 pilot projects in the initial rounds, while I was on the team, that system cut new-product launch time 40–60%; the result belongs to the whole system, not to these two pipelines alone.

## Copy generation

The diagram shows how product data becomes finished product page copy. The first row is upstream preparation, drawn faded. The third row is the draft, score and revise cycle: two drafts are scored against a copy-quality rubric, and the reviewer's feedback goes back to the drafting steps until the quality bar is met. A final polish always runs once at the end.

## Attribute discovery

A new product page needs distinguishing attributes. In the running example, it has the primary feature "Cordless". Other families that share that feature, such as saws, grinders and impact wrenches, show which attributes matter for cordless products (battery voltage, runtime, charger type).

The first diagram is the plain-language view, made for a non-technical audience. The second is the same pipeline with the mechanics: what is loaded, how candidates are assembled, and where the LLM is used.

## QA view

Each product page is run several times through attribute discovery. In the view below, the run dots show how many attributes each run kept, and the stability badge shows how many of the 5 runs agreed on an attribute. Attributes are kept or excluded by a per-role confidence floor; the floors shown are settings in this synthetic view.

The families, product pages and attributes are invented. The layout, role scheme and stability mechanics mirror the original QA dashboards. The summary table rolls the same synthetic data up by family, for a leadership audience.

## Retrieval rebuild

Attribute discovery depends on finding product pages in other families that share a primary feature, and semantic search was missing them. I measured why: the embeddings clustered by product family, with a spread of 0.21 within a family against 2.65 within a feature. In the running example, a cordless saw's nearest neighbors tended to be other saws, not other cordless tools.

- **One query instead of seven.** I replaced a merge of 7 separate queries with one deterministic, multi-field Elasticsearch query over 1024-dimension BGE-large-en-v1.5 vectors, with text boosts, deterministic string splitting and a synthetic field for the differentiating feature, alongside the existing TF-IDF pre-filtering. It returns the top 50 candidates in about a second. The vectors sit in an incrementally refreshing index of about 41,000 product pages.
- **A gold set first.** I built a 100-query gold set, stratified by modifier, and a test suite that holds out whole families.
- **Half the LLM scoring.** The recall curve showed the top 25 already held 95% recall, so the LLM now scores 25 candidates instead of 50. That halved the scoring calls and kept 95% of the top-1 matches the 50-candidate run found (95% CI 88.8% to 97.8%).
- **Stable output.** The attribute workflow runs in three LLM stages on GPT-5.2: organizing, comparing and confirming. Across 100 identical runs, tuning the role classifier cut single-run attribute flicker from 44% to 9%, and index and prompt updates took zero-attribute outputs from 8 of 24 to none.

| Measure | Before | After |
| --- | --- | --- |
| Recall@10 | 43% | 79% |
| Recall@25 | 69% | 95% |
| Median rank of the best match | 28 | about 3 |
| Family contamination in holdout tests | — | 0% |

## Prompt refactor

By the time the pipelines worked, the prompts had sprawled into long inline strings, duplicate copies of the same execution helper, and domain guidance buried in code. I planned and ran a structured cleanup.

### Goals

1. **Model migration.** Move the remaining prompts from the older model to the current one, so every stage runs on the same model generation.
2. **Structured prompts.** Convert every prompt to a role, task, context and output layout with XML sections and an explicit JSON output contract.
3. **Consolidate utilities.** The duplicate copies of the LLM execution helper became one shared function with a response-mode parameter, and the duplicate product formatters became one.
4. **Externalize guidance.** Style guides, rubrics and exemplar copy moved out of code into reference files that are loaded into prompts and that non-developers can review.

### Execution order

1. **Shared infrastructure:** the unified execution helper and formatter first, so later changes build on one path.
2. **Upstream pipeline:** the feature extraction and normalization prompts.
3. **Copywriter:** the largest prompts, split into focused sessions.
4. **Orchestrator:** wire it up, verify end to end, and clean out dead code.

### Before and after

Example (illustrative), not the verbatim prompts. Before, an unstructured prompt:

```text
Extract the features worth highlighting
from the supplier text. Skip setup specs
and plain table data. Prefer features that
help a customer decide. Return JSON.
```

After, structured (abridged):

```xml
<role>Product feature analyst</role>
<constraints>Quality over quantity; let
category complexity set feature count</constraints>
<validation_tests>
  customer_problem, purchase_decision,
  job_to_be_done
</validation_tests>
<exclusion_framework>setup data, bare
selection specs</exclusion_framework>
<examples>good and bad, per category</examples>
<output_contract>JSON only</output_contract>
```

### Prompt inventory

| Stage | Role in pipeline | Notes |
| --- | --- | --- |
| Feature extraction | Lists features from specs and reference copy | Validation tests plus exclusion framework |
| Normalize and differentiate | Merges wording, flags what sets a product page apart | Shared formatter |
| Benefit writing | Turns features into customer benefits | Compact style checklist injected |
| Brief assembly | Builds the structured writing brief | No LLM; template only |
| Copy steps 1 to 5 | Read brief, lead, narrative, score, polish | Long guidance moved out to reference files |
| Attribute selection passes | Relevance, family fit, role | Used as the reference pattern for the rest |

### Outcomes

- Every prompt builder converted, with system and user prompts separated.
- Domain guidance lives in editable reference files instead of code.
- AI-writing anti-patterns handled by placement: I put the full reference where drafts are shaped (the narrative step) and a compact checklist where they are scored and polished.
- Legacy code deleted rather than commented out.

## My role

I owned and designed the two pipelines shown here end to end: retrieval, candidate assembly, multi-pass LLM selection, and the draft, score and revise loop for copy. I also led the team that built the wider agentic product-development system, which did more work than these two pipelines; the two pipelines are part of that larger system.

- **The QA loop:** run a test batch, audit the output, find the stage that needs work, fix it, and repeat. The QA dashboards compare repeated runs to measure stability.
- **The prompt refactor:** system and user prompts separated, structured XML, domain guidance moved into editable reference files, and a shared execution path.
- **The diagrams:** I made the process diagrams for non-technical readers, with light technical detail where it helps.

## Known limits

This page is sanitized: company, table and product names are removed, and the QA view runs on synthetic data. The product-development system's other parts and the detailed project files are not shown. The time-study and pilot figures are reported results; the studies behind them are not shown here. The retrieval figures come from a 100-query gold set over the company's catalog; the queries and the catalog are not shown.
