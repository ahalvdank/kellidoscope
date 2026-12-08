---
title: Portfolio manager | Andrew Kell
description: A personal research and portfolio-management system, running since spring 2025, with a custom transformer regime encoder, several model engines, tax-aware checks and an agent committee. Every order except a protective stop needs my approval.
disclaimer: Personal research project; not investment advice.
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
      detail: Every order except protective stops, approved over Telegram
      highlight: true
  footer: Models must pass promotion gates before use; new features run in paper trading / shadow mode first
---

A personal research and portfolio-management system, in daily use. It has been running since spring 2025, with new features added continuously. It trades some live money; new features run first in paper trading / shadow mode before they touch live money. I approve each order before the system sends it to the broker, and I override its recommendations daily.

## How it works

- **Classic ML.** Gradient-boosted tree ensembles (LightGBM, XGBoost) with random forest and ElasticNet, an LSTM volatility forecaster, and a hidden Markov regime model fed by a custom transformer autoencoder. A model has to pass promotion gates before it is used.
- **Agent committee.** Fundamentals, valuation, macro, catalyst, devil's-advocate and knowledge-base specialist agents, plus an aggregator. The committee runs every Sunday in shadow mode. Its verdicts are recorded beside each week's candidates, and I read them when I review recommendations, but they do not yet change a recommendation on their own.
- **Filing signals stay out of trading.** The 10-K knowledge base's filing signals run in shadow mode and do not drive trades.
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

Model recommendations arrive as a daily report and cannot be executed from it; an order goes out only after I enter or approve it.

### Volatility bake-off

I pre-registered a contest of 16 volatility forecasters from five families on 342 stocks and 54 funds. A classical range-based HAR model beat my LSTM (loss 0.284 against 0.326, lower is better), although it under-forecast shocks more often than a simple trailing measure. The recommendation is to trial the swap in shadow; the LSTM is still in use.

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
- The repository holds more than 90 decision records and 9,000 test functions.

## My role

I was the architect, product manager and engineering team lead. I wrote code, and AI coding agents acted like my staff engineers and force multipliers.

## What this page leaves out

This page shows no holdings, positions, returns or account values.
