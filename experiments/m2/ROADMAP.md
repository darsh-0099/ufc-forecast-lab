# M2 experimental development roadmap

Status: initial retrospective model and market comparison executed 2026-12-11. Production M0/M1 and frozen records are unchanged. No computer vision, video collection or footage analysis is in scope.

## Reproduce the initial experiment
Source: Bair, N. (2026). UFC Data: scorecards, round statistics, and betting odds, 2013 to 2026, v0.1.1. https://doi.org/10.5281/zenodo.23458636. Publisher states CC BY 4.0; attribute original UFCStats, MMA Decisions, BestFightOdds and ranking sources. Review upstream rights before redistribution. Download data/ufc_all_fights_wide.csv from the versioned release (https://github.com/nlbair/ufc-data/tree/v0.1.1) outside the repo; do not commit raw third-party data. Source blob SHA 42d406ae2c3e0fe04855697bef151d45146da0fe.

From repo root, with Node and the CSV saved at /path/to/fights.csv:

```js
import {readFileSync} from 'node:fs';
import {parseCSV,buildFeatures,evaluate,selfTest} from './experiments/m2/chronological.mjs';
console.log(selfTest());
const data = buildFeatures(parseCSV(readFileSync('/path/to/fights.csv','utf8')));
console.log(JSON.stringify(evaluate(data.rows),null,2));
```

Run using a root-level temporary .mjs file. The saved initial-backtest.json contains fold models and scores, market-calibration-v0.json contains matched market and calibration comparisons. These historical years have now been inspected; do not advertise them as untouched future holdouts. Initial model uses prior-date decisive UFC bouts only, calendar-date grouping, canonical fighter IDs and difference features. Excluded draws/NC and earlier non-UFC history; no age, static reach, ranking or market features yet. Dates are a conservative proxy for availability, not timestamp-certified provenance. The 2022–2026 evaluation contains 2,471 bouts; market matches 2,448. Source odds timestamps and crosswalk need audit.

## Development queue (one tested, reviewable increment per run)
1. Data: pin release/checksum, audit identity, missingness, duplicate events, outcome and odds crosswalk, historical source terms and attribute availability; extend pre-2013 coverage only after verification. Build versioned ingestion and incremental official results/market snapshot adapters. Keep source timestamps, provenance and exclusions.
2. Features: expand into past-only age, reach (as-of verified), division changes, pace, recency-weighted offense/defense, opponent-relative residuals, opponent-adjusted grappling/control, prior finishes and durability proxies, uncertainty for scarce observations. Add missingness flags, date-blocked updates, orientation symmetry and future-mutation tests. Rank and injury/weight-cut information only with valid availability.
3. Models: compare regularized logistic, dynamic Elo/Glicko, gradient boosting and hierarchical shrinkage. Use inner chronological training/validation only for tuning; no repeated tuning on the inspected 2022–2026 cohort as a claimed untouched test. Freeze candidates, use new prospective shadow forecasts, report identical-cohort metrics and event-block uncertainty. Keep M0/M1 as controls.
4. Market and calibration: test fixed and learned priors only with timestamp-valid paired prices; retain market-only benchmark. Fit calibration on earlier folds, test on later folds. Include Brier/log loss, calibration buckets, reliability, coverage and subgroup counts. Separate aleatoric outcomes from epistemic uncertainty; use bootstrap or posterior intervals with documented assumptions.
5. Methods and dynamics: train competing-risk round finish hazards (A/B KO and submission), survival to decisions and judge outcome models. Evaluate against observed round outcomes and scorecards. Fit from prior bouts only; simulate identifiable round-level states, not invented exchange-by-exchange transitions. Keep categorical sampling as benchmark, validate counts and reproducibility. No video or footage.
6. Operations: deterministic scripts for data refresh, feature builds, train/evaluate, inference, immutable forecast export, scoring and dashboard generation; GitHub Actions with read-only validation first, minimal permissions, safe retry and artifact checks. Never trigger live forecast replacement; maintain production separation. Confirm CI execution rather than claiming success on commit alone.
7. Dashboard: responsive actual-data static site with fight cards, model vs market, method/round distributions, archive, calibration, Brier/log-loss trends, confidence intervals, data coverage, provenance and model version. No simulated benchmark numbers masquerading as actual. Deploy only after data checks.

## Promotion criteria
No new model becomes production merely because it beats basic Elo. Preregister primary Brier/log-loss tests and matched timestamp-consistent market and incumbent comparisons; require repeated prospective evidence and uncertainty bounds without material coverage/calibration regression. No automatic persistent weight changes. Store model version, input hashes, cutoffs, dependency versions, tests, metrics and candidate failures. Every run should complete a concrete artifact or identify exact blocking operation; do not report plans as implementation.
