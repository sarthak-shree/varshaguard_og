# Bihar gauge study · 6 December 2026

**Decision — keep the candidate offline.** The Android Model study panel shows frozen station-specific results. Live predictions still come from the existing experimental CWC rolling model via the probability and model/live endpoints. Observed levels take precedence. No candidate score enters the API, chat or notifications. This study does not validate the deployed model.

## Data and rights

The existing hourly fetcher, rolling and next-day trainers, live_prediction module, joblib model and independent event registry were reviewed. The older general flood CSV and daily-maximum target were excluded. We used a longer direct CWC series in place of the three-year hourly mirror.

The JSON artifact records exact request URLs, hashes, local snapshot save times in UTC, coordinates, threshold metadata and missingness by station and season. A source hash precedes removal of operator metadata from CWC responses. Save time differs from issue and publication time. Raw datasets and PDFs stay outside Git.

- [CWC FFS](https://ffs.india-water.gov.in/) HHS stage in metres, June–November 2018–26. 68,087 records, 68,059 accepted. Station 0 is 003-MGD5PTN Gandhighat, Patna, warning 47.60 m. Station 1 is 004-MGD4PTN Sikandarpur, Muzaffarpur, warning 51.53 m. Station metadata from [diagram-chasing's CWC archive](https://github.com/diagram-chasing/cwc-flood-forecasts), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Current thresholds are assumed historically constant. Direct CWC redistribution rights were not established.
- CWC MPS observations for the 2025 season and both data types for 27 November–5 December 2026. Absent MPS hourly bins in 2025 were 4,207 and 3,138 of 4,392. Sampling is irregular. Absence cannot be interpreted as zero rain.
- [Open-Meteo previous runs](https://open-meteo.com/en/docs/previous-runs-api), GFS day-one precipitation for both coordinates, 2025 season, 4,392 hourly values each, no nulls. Current VarshaGuard rainfall snapshots also saved. [Open-Meteo](https://open-meteo.com/) data use CC BY 4.0. Verify service terms before production. Forecast provenance lacks a verified delivery time for each historical issue. Rain and forecasts are excluded from fitting.
- Downloaded all three documents in the [existing event registry](../data/bihar_live/research/independent_flood_events.csv). NRSC/ISRO snapshots dated 27 September 2024 and 6 October 2025 and Bihar DMD's 2 August 2025 report are independent evidence of regional conditions. Times are registry snapshot times only. Text extraction could not confirm the October map timestamp. No verified gauge-adjacent onset or negative control periods. Zero eligible independent flood labels. Redistribution rights unconfirmed.

## Design

All CWC timestamps interpreted as IST. Issue and hit integers in the local issues table and artifact represent naive IST seconds since 1970-01-01 local midnight. Conflicting same-time values are dropped and identical repeats collapsed. Reject values outside warning minus 25 m to highest flow plus 2 m and jumps over 0.15 m plus 0.3 m per elapsed hour since the last accepted reading. These heuristic filters can remove real extremes.

Issue at the first reading in each six-hour clock block while below warning. Label positive if an accepted reading reaches warning in (issue, issue + 24h]. Require no gap over six hours and a final reading within two hours of window end. Short or unobserved crossings may be missed. Missing windows are excluded. Predictors are distance below warning and rates in m/day from observations 6–9 and 24–27 hours earlier. No future filling. Historical corrections, reporting delays and datum changes are unknown.

Logistic regression with fixed C=10 and cutoff 0.5. Compute sigmoid(intercept + dot(coef, features)) for offline replay only. Fit 2018–22, 4,449 issues including 84 positives. Test 2023–26 without tuning, 3,823 issues including 44 positives. The seasonal gap separates training labels from test history. Two additional fits exclude the entire evaluation station from training. Above-threshold readings within 72h form one episode. Count the first crossing only when the preceding below-warning reading is within six hours. All 11 eligible test episodes had a preceding eligible issue. Episodes can share weather systems. This is retrospective testing, without independent third-party review.

## Results

| Method | Correct flags | False flags | Missed positive checks | Episodes detected | Brier score |
|---|---:|---:|---:|---:|---:|
| Logistic | 19 | 13 | 25 | 9/11 | 0.00692 |
| Six-hour linear extrapolation | 26 | 24 | 18 | 10/11 | 0.01099 |
| Persist below warning | 0 | 0 | 44 | 0/11 | 0.01151 |
| Training prevalence | 0 | 0 | 44 | 0/11 | 0.01143 |

Overlapping checks are correlated. Precision 59.4% and recall 43.2%. False-positive rate 0.34%, but 40.6% of flags were false. Mean probability among flags 69.2%, observed frequency 59.4%. Calibration bins list lower edge, count, mean probability and observed frequency. No post-hoc calibration on test data. Approximate 95% season-bootstrap intervals are 45.7–75.0% for precision and 36.0–52.6% for recall. Four years give unstable uncertainty estimates. Undefined draws are excluded and counted.

The earliest positive check preceded the first above-threshold reading by 3–23 hours, median 17 hours among nine detected episodes. The preceding below-threshold reading gives a lower bound under a continuous single crossing assumption. Artifact lead tuples contain station, first hit, lower hours and upper hours. No detected episode demonstrated 24 hours of notice. Actual delivery delays are excluded.

Training only on the other station gave Patna 21 correct, 15 false, 15 missed checks and 8/9 episodes. Muzaffarpur had 1 correct, 3 false, 7 missed and 1/2 episodes. Two episodes cannot support a reliable local claim.

## Reproduction

Use a fresh private dataset directory. Remote data may change. Compare hashes against the frozen manifest. Use Python 3.12, NumPy 2.2.6, scikit-learn 1.7.2 and DuckDB 1.4.1.

```sh
python scripts/gauge_sources.py DATA
python scripts/test_stage_study.py
python scripts/gauge_study.py DATA result.json
node android-app/test-gauge.cjs
node android-app/test-watch.cjs
```

The browser test requires playwright-core and Edge. Before deployment, archive data and forecasts as received, obtain independent geolocated flood onset and non-event records, calibrate on separate seasons, freeze alert thresholds and test prospectively. Measure event misses, false notifications, delivery delay and actual lead time. Require independent review and authorized official warning integration.
