---
title: Portfolio manager | Andrew Kell
description: An AI governance sandbox for high-stakes decisions, tested on my own equity research since spring 2025. A five-layer decision architecture with promotion gates, a shadow-mode agent committee, 10-K filings as risk vetoes rather than price predictors, cross-account tax checks, and my approval on every order except a protective stop.
disclaimer: Personal research project; not investment advice.
schematic:
  label: Portfolio manager target decision architecture in five layers, ending at human approval
  stages:
    - title: 1 · Evidence & state store
      detail: "Live: daily price snapshots, an as-traded close history and the 10-K / 10-Q knowledge base (SQL, vector and graph). Built, not yet scheduled: a point-in-time fundamentals table"
    - title: 2 · Regime & risk context
      detail: Sets sizing and risk tolerance; never starts a trade
      nodes: [Two-state hidden Markov model (live), LSTM exit urgency (live), HAR sizing (shadow), Corrected transformer encoder (install pending)]
    - title: 3 · Quantitative screening & veto
      nodes: [Engine A 5-day outlook (live), Engine D buy veto (live), 10-K filing flags (shadow)]
    - title: 4 · Governed specialist committee
      detail: "Shadow, verdicts recorded. Planned: a cited dossier from the knowledge base for held positions"
    - title: 5 · Portfolio, tax & human gate
      detail: "Live: household wash-sale calendar and my Telegram approval on every order except protective stops. Also: a holding-period rule and lot-method checks"
      highlight: true
  footer: Contracts between layers are fixed; a component moves up only by passing its promotion gates in shadow mode first
---

An AI governance sandbox for high-stakes decisions, with my own equity research as the test case. It trades live money once a model passes its governance bars. The target design has five layers with fixed contracts between them: evidence, regime and risk context, quantitative screening and veto, a specialist agent committee, and portfolio, tax and human approval. A new component has to pass promotion gates in shadow mode before it can affect a live decision, and the status table below says which parts are live today. The system has run daily since spring 2025.

**What drives a trade today.** Engine A's 5-day outlook, with Engine D able to veto a buy and a two-state regime model as context, produces a read-only research report in Telegram, with no Execute button. Executable orders start on the dashboard and need my approval in Telegram before the system sends them to the broker; protective stop orders are the one automated exception. It is decision support for a small personal allocation, and I override its recommendations daily.

## The five layers

1. **Evidence and state store.** Daily as-of price snapshots and an as-traded close history with split and dividend events, plus the 10-K / 10-Q knowledge base, where every claim and passage traces to its SEC accession number and filing date and superseded sections are closed out rather than deleted. A point-in-time fundamentals table is built, but its nightly ingest is not yet scheduled or backfilled.
2. **Regime and risk context.** It sets sizing and risk tolerance and never starts a trade. The two-state hidden Markov model labels the market bull or bear (live), reading the regime encoder's 32-number market state plus 7 macro features: VIX level and term structure, the 10-year yield, market breadth, SPY trend, credit-spread momentum and sector dispersion. Alongside it, the LSTM flags extreme volatility for exit urgency (live), and the HAR model logs sizing suggestions in shadow mode. The corrected transformer encoder is validated offline, with its install pending.
3. **Quantitative screening and veto.** Engine A scores the 5-day outlook, Engine D can veto a buy over 63 days, and filing flags run in shadow mode. The design choice: 10-K and 10-Q filings belong in the loop as asymmetric risk vetoes and conviction flags (new litigation, an escalating risk factor, a guidance cut), not as 5-day price predictors.
4. **Governed specialist committee.** Six specialist agents and an aggregator review candidates in shadow mode, and their verdicts are recorded without changing a recommendation. Planned next: for held positions with a new filing, a structured dossier with a bull case, a devil's-advocate case and cited risks drawn from the knowledge base and the layer 3 scores.
5. **Portfolio, tax and human gate.** One 61-day wash-sale calendar across the household's taxable and retirement accounts, a holding-period rule that can hold back a sale close to long-term treatment, and my approval in Telegram before any order reaches the broker. Protective stops are the one automated exception.

## How a component earns influence

| Stage | What it means | Example today |
| --- | --- | --- |
| 0 · Offline research | Walk-forward tests and a reserved holdout must beat the simpler incumbent on a metric fixed in advance | Corrected transformer encoder |
| 1 · Shadow, logged | Runs on live daily data and writes to evaluation logs, with no effect on recommendations | HAR sizing, the agent committee, 10-K filing signals |
| 2 · Advisory or veto | Appears in the Telegram brief or blocks a buy, but cannot start or size an order | Engine D's buy veto |
| 3 · Live, gated | Informs the orders I start on the dashboard, which then pass the layer 5 tax checks and my approval | Engine A |

## What is live and what is gated today

| Component | Plain-English job | Status |
| --- | --- | --- |
| Engine A (LightGBM, XGBoost, random forest, ElasticNet) | Scores each stock's 5-day outlook | Live |
| Engine D (LightGBM, XGBoost, random forest) | Picks stocks over 63 days and can veto a buy | Live, as a buy veto |
| Two-state hidden Markov model | Labels the market bull or bear, as context for the other models | Live |
| Cross-account wash-sale guard | Blocks a buy that would trigger a wash sale in any household account | Live on every real buy |
| Telegram approval | I approve each order before it goes to the broker | Live |
| Protective stop orders | Placed without an approval tap | Live, automated |
| Transformer regime encoder | Compresses 60 days of market features into a 32-number state for the regime model | Corrected version validated offline; install pending |
| HAR volatility model | Forecasts volatility for position sizing; chosen over GARCH and 14 other forecasters | Shadow: sizing suggestions logged, not applied |
| LSTM volatility forecaster | Flags extreme volatility, which can turn a trim into a sell | Live, exit urgency only |
| Specialist agent committee | Six agents review each candidate from different angles | Shadow; runs weekly, verdicts recorded |
| 10-K knowledge base | Answers my research questions and agents' ad-hoc analysis | Live for research |
| 10-K filing signals in the n8n workflows | Flag year-over-year filing changes to the recommendation and approval triggers | Shadow |
| Loss-harvesting scanner | Proposes tax-loss sales | Built, switched off |
| Engines B and C | Sector-relative ranking and valuation | Off |

### Planned next (not yet built)

- Remove the retired experimental engines, and make every model refuse to run when its serving artifacts don't match training.
- Feed cited knowledge-base passages and filing risk alerts into the committee's dossier for held positions.
- Keep promotion and rejection records in one model-promotions ledger table.

## How it works

- **Classic ML.** Gradient-boosted tree ensembles (LightGBM, XGBoost) with random forest and ElasticNet, an LSTM volatility forecaster, a two-state hidden Markov regime model, and a custom transformer autoencoder built to feed it. A model has to pass promotion gates before it is used.
- **Agent committee.** Fundamentals, valuation, macro, catalyst, devil's-advocate and knowledge-base specialist agents, plus an aggregator. The committee runs every Sunday in shadow mode, after the weekly discovery run. Its verdicts are recorded, starting with a first batch of 900 evaluations of 30 candidates, and they do not change a recommendation.
- **The knowledge base is live for research, not for trading.** I query it through its front end and agents run ad-hoc analysis on it. Its filing signals' wiring into the n8n workflows and approval triggers runs in shadow mode and does not drive trades.
- **Human approval.** Every order needs my approval, given over Telegram, before the system sends it to the broker by API. Protective stop orders are the one exception.
- **Tax-aware.** It checks wash sales, tax lots and holding periods (details below).
- **Stack.** Python, FastAPI, n8n workflows and a 25-page React dashboard.

## The regime encoder

I designed and trained a transformer autoencoder to replace an LSTM one. It reads 60 trading days of 15 market features, compresses them into a 32-number state and rebuilds the window from it. That state feeds the hidden Markov regime model. The chosen design has 2 layers, 4 attention heads, model width 64, feed-forward width 256, sinusoidal positions, mean pooling and a transformer decoder.

### Architecture sweep

Seven variants changed depth, attention heads, pooling, position encoding and decoder. Each was one run at a 16-number state, scored by reconstruction error on 2020 to 2022 data (lower is better).

| Variant | Parameters | Validation error |
| --- | --- | --- |
| 2 layers, 4 heads | 155k | 0.363 |
| 4 layers, 8 heads, LSTM decoder | 238k | 0.371 |
| 4 layers, 8 heads | 305k | 0.388 |
| 4 layers, 4 heads | 305k | 0.403 |
| 4 layers, 8 heads, learned positions | 313k | 0.457 |
| 6 layers, 8 heads | 455k | 0.471 |
| 4 layers, 8 heads, class-token pooling | 305k | 0.477 |

### Against the LSTM, then size and loss

- **Transformer against LSTM:** lower reconstruction error in all four walk-forward folds, a mean of 0.353 against 0.396.
- **State size:** the transformer's error was 0.353, 0.309 and 0.292 at 16, 24 and 32 numbers.
- **Loss design:** a 60-cell sweep (five losses, three state sizes, four folds). At size 32, adding a VICReg variance term lowered the share of the state explained by four obvious inputs from 0.77 to 0.25, with reconstruction error about unchanged (0.292 to 0.290, a gap that is small next to the spread between folds).
- **Rejected:** a contrastive variational autoencoder retrain failed three of five hard gates and was not promoted.

### Finding my own defects

I later traced three silent differences between training and serving: input columns in the wrong order, a missing scaling step, and a loader that built 8 attention heads where training used 4, which still loaded the weights without an error. With all three corrected, the serving code reproduced the recorded validation loss (0.1532 against 0.1541). The corrected loader refuses to run without matching artifacts, and installing them is still pending.

### Retrains have to earn promotion

The bars were fixed before each run: stability of the learned state, reconstruction error against the current model, and its relation to market volatility. Three retrain runs failed them, the latest at 1.36 times the current model's error against a limit of 1.05, so none was promoted. I also compared trained encoders with untrained ones and with raw inputs; on agreement between regime labels, training showed no detectable gain. The open item is a pre-registered test of whether the encoder earns its place.

## Choosing the number of regimes

- The first version had four states: breakout, churn, neutral and defensive.
- I compared two, three and four states on held-out likelihood across encoders and covariance types. With full covariance, two states won in four of five alternate holdout windows at state size 16 and in all four walk-forward rotations of the VICReg model at size 32; with diagonal covariance at size 16, four states scored best.
- Since June 2026 the design uses two states, bull and bear, plus a separate anomaly percentile. Together they reproduced 80% of the old four-state labels.
- A panel of AI reviewers voted 6 to 0 to replace the hidden Markov model with a Gaussian mixture, because the labels agreed 97 to 100% of the time. I rejected the change: agreement on history measured no benefit from swapping, and keeping the model cost little.
- Further testing showed the two-state label describes recent momentum and does not forecast returns on its own, so it is used to condition other models.

## Model engines

| Engine | Job | Models and data | Status |
| --- | --- | --- | --- |
| A | 5-day outlook | LightGBM, XGBoost, random forest and ElasticNet; 78 features; 447 symbols | In use |
| B | 5-day sector-relative ranking | Separate ranker; 26 features | Off: judged not deployable |
| C | 60-day sector-relative valuation | Random forest on valuation ratios | Off |
| D | 63-day stock selection | LightGBM, XGBoost and random forest; 50 features; 524 symbols, including delisted ones | Can veto a buy |

Automated pipeline recommendations arrive in Telegram as a read-only report with no Execute button. Executable orders start on the dashboard.

### Volatility bake-off

I pre-registered a contest of 16 volatility forecasters from five families on 342 stocks and 54 funds. A classical range-based HAR model beat my LSTM (loss 0.284 against 0.326, lower is better), although it under-forecast shocks more often than a simple trailing measure. It also beat the best GARCH model on the validation window (0.377 against 0.387). The HAR model is now the forecaster for position sizing, which runs in shadow mode: it logs a suggested size for each buy without changing a share count. The LSTM does not size positions; it only flags extreme volatility, which can turn a trim into a sell.

## Tax awareness

- **Lot relief.** Highest-cost, minimum-tax and first-in-first-out methods. The loss-harvesting scanner is built but not yet switched on, and refuses to act if its lot method and the broker's disagree.
- **Wash sales.** One 61-day calendar across household accounts, retirement accounts included, checked on buys and sells.
- **Holding periods.** A rule can overrule a model's sell on a taxable gain that is close to becoming long-term.
- **Limit.** Wash-sale adjustments to cost basis are not modeled; the broker's tax form is the authority.

## How changes earn their way in

- Walk-forward testing with date splits, plus a reserved window that no model trains, validates or tests on.
- An overfitting gate failed. An audit found the statistic averaged 0.65 even on data with no overfitting, so I registered a successor, froze the list of 22 trials before computing it, and kept the original failure on record. One part of the successor is still unmeasured.
- I found label leakage in 2.4% of training rows and reran: the gate's information coefficient fell from 0.077 to 0.068 and still passed.
- I dropped an insider-filing signal that passed its raw test (t of 4.4) but fell to about 1.5 after adjusting for autocorrelation.
- Promotions are logged as well as rejections: Engine D's arm A2 passed its gates and was promoted on 2026-09-04, while all three regime-encoder retrains were blocked.
- The repository holds more than 90 decision records and 9,000 test functions.

## My role

I designed the decision loop and its controls: promotion bars fixed before each retrain, a reserved window no model trains on, one wash-sale calendar across accounts, and my approval before any order reaches the broker. I designed and trained the transformer regime encoder, chose two regimes over four on held-out likelihood, and turned down the AI reviewers' 6 to 0 vote to replace the hidden Markov model. I wrote code, and AI coding agents multiplied execution.

## What this page leaves out

This page shows no holdings, positions, returns or account values.
