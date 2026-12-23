# Quant module: methodology

The statistics and rules behind the paper-trading system, written for a reader who knows probability and model evaluation but has not seen this repository. Every constant below was read from the code on 2026-10-26; the file that owns it is named so you can check it. Nothing here places a real bet: the system never handles money, by design (rule 1 in [`AGENTS.md`](../AGENTS.md)).

## Quick path

1. The loop in one table: [section 1](#1-the-loop-in-one-table).
2. The maths of a bet: sections [2](#2-odds-mechanics), [3](#3-elo-the-champion), [4](#4-spread-probabilities), [6](#6-betting-policy).
3. How a model earns the champion's seat: sections [8](#8-evaluation-protocol) and [9](#9-promotion-retirement-and-rollback).
4. Reading the output: [section 12](#12-how-to-read-the-reports).
5. What not to over-read: [section 13](#13-limits-and-honest-expectations).

## 1. The loop in one table

| Stage | What happens | The number that matters | Owner |
|-------|--------------|-------------------------|-------|
| Capture | Quotes from 7 bookmakers, Pinnacle as the sharp reference | 500 credits per month on the free plan | `odds_snapshot.py` |
| Predict | Every active model publishes probabilities before tip-off | Predictions are never recomputed after the fact | `prediction_recorder.py` |
| Bet | Only the champion bets, only with an edge over the de-vigged Pinnacle price | Edge of at least 2 percentage points and EV of at least 2% | `betting_policy.py` |
| Settle | Win, loss or push from the final score | Push is a refund | `settlement.py` |
| Measure | Closing-line value and Brier against Pinnacle's close | Both converge faster than ROI | `paper_report.py` |
| Compare | Challengers are scored on the same games as the champion | Paired log loss | `model_evaluation.py` |
| Decide | Promote, retire or roll back only when the evidence passes the gate | At most one decision-grade look a week | `model_promotion.py` |

Why judge by CLV and Brier rather than ROI: ROI needs thousands of bets before it separates skill from luck; the closing price is a much lower-variance target (decision recorded in [`DECISIONS.md`](DECISIONS.md), D-05).

## 2. Odds mechanics

| Concept | Definition | Code |
|---------|-----------|------|
| American to decimal | `+a` becomes `1 + a/100`; `-a` becomes `1 + 100/a`. The helper rounds to 3 decimals; the generated column `odds_history.price_decimal` keeps 4 | `props_engine.american_to_decimal` |
| Implied probability | `1 / d` | `props_engine.decimal_to_implied_prob` |
| De-vig (two-way market) | Proportional: `p_i = (1/d_i) / (1/d_1 + 1/d_2)`; the two fair probabilities sum to 1 | `props_engine.devig_two_way` |
| Push | Integer spread lines can land exactly on the line: the stake is returned | `elo.spread_probabilities` |
| Conditional win probability | `p_cond = p_win / (p_win + p_loss)`: win probability given no push. This is what a de-vigged two-way price estimates | `betting_policy.evaluate_candidate` |
| Expected value per unit staked | `EV = (1 - p_push) * (p_cond * d - 1)`, equal to `p_win * (d - 1) - p_loss` | `betting_policy.bet_ev` |
| Kelly fraction | `f* = (b * p_win - p_lose) / b`, with `b = d - 1`, `p_win = p_cond * (1 - p_push)`, `p_lose = (1 - p_cond) * (1 - p_push)`, floored at 0 | `betting_policy.kelly_fraction` |

Two remarks derived while writing this document (not stated in the code comments):

- Proportional de-vig is the simplest method and assumes the margin is spread proportionally across the sides. It is known to understate the true probability of long shots relative to favourites; Pinnacle's margin is small, so the effect is small, but it is a modelling choice and not the only one (power and Shin methods exist).
- With pushes, the exact growth-optimal fraction is `(b * p_win - p_lose) / (b * (1 - p_push))`. The code omits the `(1 - p_push)` divisor, so it is slightly conservative on integer lines. Under quarter Kelly and a 2% per-bet cap the difference does not matter in practice.

## 3. Elo: the champion

`analytics/elo.py` is a FiveThirtyEight-style Elo. The champion is registered as `model_version` `elo_538` 1.1.

| Item | Definition or value |
|------|---------------------|
| Rating gap | `diff = R_home + HOME_ADVANTAGE - R_away` |
| Win probability | `p_home = 1 / (1 + 10^(-diff / 400))` |
| Update | `delta = K * mov * (S_home - p_home)`; the home team gains `delta`, the away team loses it (zero-sum) |
| `K` | 20 |
| Margin-of-victory multiplier `mov` | `(|margin| + 3)^0.8 / (7.5 + 0.006 * diff_winner)`, where `diff_winner` is the winner's rating minus the loser's, home edge included. Exponent 0.8 |
| New team | Starts at 1500 |
| New season | On a team's first counted game of a season: `R = 0.75 * R + 0.25 * 1505` |
| Expected home margin | `diff / 28` points (28 Elo points per point) |
| Margin sigma | 14.14 points, from walk-forward residuals of the last five completed seasons; stored in `model_version.params`. Use the registered value, not the unregistered fallback of 12 |
| Games counted | NBA game types 2 (regular season), 4 (playoffs), 5 (play-in), 6 (Cup final). Preseason (1) and all-star (3) are excluded, as are non-NBA teams and 12 neutral-site games with two "away" rows |
| Franchise continuity | NJN to BKN, NOH and NOK to NOP, SEA to OKC |

### Why the home advantage is 60, not 100

FiveThirtyEight used 100 Elo points (3.6 points of margin). Walk-forward residuals over the last five completed seasons (2021-22 to 2025-26) showed the home side overrated by 1.2 to 1.9 points at 100 and about 0 at 60 (2.1 points). The value was tuned in-sample on those same five seasons, so the reported Brier of 0.2167 is slightly optimistic. Source: [`odd/tasks/elo-prediction-recorder.md`](../odd/tasks/elo-prediction-recorder.md).

## 4. Spread probabilities

The home margin `M` is an integer. It is approximated by a normal `N(mu, sigma)` with a continuity correction, so integer lines produce a push probability.

For a home spread line `L`, the home side covers when `M + L > 0`. Let `t = -L`:

| Line type | Home wins | Push | Home loses |
|-----------|-----------|------|------------|
| Half-point (for example -4.5, so `t = 4.5`) | `1 - Phi((floor(t) + 0.5 - mu) / sigma)` | 0 | `Phi((floor(t) + 0.5 - mu) / sigma)` |
| Integer (for example -5, so `t = 5`) | `1 - Phi((t + 0.5 - mu) / sigma)` | `Phi((t + 0.5 - mu) / sigma) - Phi((t - 0.5 - mu) / sigma)` | `Phi((t - 0.5 - mu) / sigma)` |

`mu` is the model's expected home margin (stored in `model_prediction.projection`) and `sigma` its registered margin standard deviation. The away side is the mirror image. Implementation: `elo.spread_probabilities`.

## 5. `margin_features`: the challenger family

`services/margin_features_model.py` with features from `analytics/features.py`. Two heads on the same 12 features: a **ridge regression** for the home margin (gives `mu`) and a **logistic regression** for `P(home win)` (gives `p_home`). Consequence: the h2h probability comes from the logistic head and the spread probabilities from `mu` and `sigma`, so the two markets are not forced to agree.

### The 12 features (all known strictly before tip-off)

| # | Name | Definition |
|---|------|-----------|
| 1 | `elo_edge` | Rating gap including the home edge, from an internal Elo replay with the default parameters (independent of any registry model and its database rows) |
| 2 | `rest_home` | Days since the home team's previous game, capped at 7 (7 when it has none) |
| 3 | `rest_away` | Same for the away team |
| 4 | `b2b_home` | 1 when the home team's previous game was the day before, else 0 |
| 5 | `b2b_away` | Same for the away team |
| 6 | `games7_home` | Games the home team played in the 7 days before the game |
| 7 | `games7_away` | Same for the away team |
| 8 | `margin10_home` | Sum of the home team's point differentials over its last up to 10 games, divided by `(n + 5)` (shrunk toward 0) |
| 9 | `margin10_away` | Same for the away team |
| 10 | `winpct_home` | Season-to-date win rate shrunk toward 0.5: `(wins + 5) / (games + 10)` |
| 11 | `winpct_away` | Same for the away team |
| 12 | `season_progress` | Mean of the two teams' games played this season, divided by 82 |

### Why it is leak-free

One `FeatureState` class serves training and serving. A single chronological pass takes a game's vector **before** adding that game to the history. At prediction time the state is built from the completed games and, if a team already has a game on or after the date, restricted to games strictly before that date. Tip-off times are shifted back 6 hours to land on the US calendar date `player_game_log` uses. The independent leak check (perturbing the future leaves earlier features bit-identical; scrambling the hold-out leaves selection untouched) is recorded in `odd/tasks/model-learning-loop.md` (L2).

### Training

| Step | Detail |
|------|--------|
| Scaling | Standardize with the training mean and standard deviation |
| Ridge | Closed form, unpenalized intercept; penalty from `0.1, 1, 10, 30, 100, 300, 1000, 3000, 10000`, chosen by squared error |
| Logistic | `C` from `0.0003, 0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1.0`, chosen by log loss |
| Selection | Expanding-window time-series CV over the last 5 training seasons: each is predicted by all seasons before it. Without folds the defaults apply (ridge 300, `C` 0.1) |
| Sigma | Standard deviation of the out-of-fold ridge residuals |
| Deployment | The deployed version is refit on every completed season (the first season of the data is a burn-in and dropped) |
| Storage | `model_version.params` as JSON: feature names, scaler, coefficients, intercepts, penalties, sigma, `trained_through`, seeds. No pickles. Inference is numpy-only |

### `totals_pace`: the shadow totals model

`analytics/totals_model.py`, registered in `model_version` as `totals_pace` v1 with role `'shadow'` (migration `b3d5f7a9c1e4`).

| Item | Value |
|------|-------|
| Purpose | Shadow-only forecasting model for game totals (over/under). It records predictions at Pinnacle's lines to measure statistical edge against the close; it NEVER bets |
| Expected total $\mu$ | Pace/efficiency style estimate from each team's rolling combined points (points scored + allowed, last N=10 games), shrunk toward the season league mean with prior weight 5.0: $\mu = (T_{\text{home}} + T_{\text{away}}) / 2$ |
| Residual $\sigma$ | Standard deviation of $(Y - \mu)$ computed from the SAME rolling procedure over completed past games only (default 17.7 points when fewer than 2 residuals exist) |
| Over probability | $p_{\text{over}}(\text{line}) = 1 - \Phi((\text{line} - \mu) / \sigma)$. Push mass on integer lines is ignored under the continuous normal distribution approximation |
| Leak-free design | Mirrors `FeatureState`: features for game $i$ are formed before $i$ updates the state; perturbing future games leaves earlier predictions bit-identical |
| Role isolation | Role `'shadow'` is strictly ignored by the model league, promotion gates, active models list, and candidate proposals |
| Evaluation | Benchmarked against Pinnacle's de-vigged closing quotes in `scripts/market_audit.py` and `scripts/paper_report.py`: reports $n$, Brier, log loss, paired differences with bootstrap 95% intervals, and model total error mean and sd; prints "insufficient data" when $n < 30$ |

### `props_nb`: the shadow props model

`analytics/props_engine.py`, registered in `model_version` as `props_nb` v1 with role `'shadow'` (`model_registry.py`).

| Item | Value |
|------|-------|
| Purpose | Shadow-only forecasting model for player props (points, rebounds, assists, PRA). Evaluates statistical calibration of negative-binomial projections against sportsbook quotes without betting |
| Probability calculation | Negative-binomial machinery from `analytics/props_engine.py` (mean $\mu = \text{avg\_minutes} \times \text{per-minute rate}$, dispersion parameter $r$). Evaluates $p_{\text{over}}(\text{line})$ for each stored quote's `(player_id, market, line)`. Players without database baseline data are skipped (never fabricated) |
| Prediction recording | One prediction row per `(game_id, market, player_id, line, side)` under `props_nb` v1 right after props capture within the tick prediction recording step; idempotent; zero bets created |
| Role isolation | Role `'shadow'` is strictly ignored by the model league, promotion gates, active models list, and candidate proposals |
| Settlement-free evaluation | Derives actual stat value from `player_game_log` (`pts`, `reb`, `ast`, `pra`) for final games. Classifies as over/under/push, or `VOID` when player has no log row or played 0 minutes (never guessed). Pushes on integer lines are excluded from binary scoring |
| Market benchmark | Compares model probability against the **same book's** de-vigged closing over/under quote (`devig_two_way`) at or before tip-off. Reports $n$, Brier score, log loss, paired differences with bootstrap 95% intervals, void count, and unmatched name count; displays "insufficient data" when $n < 30$ |
| Betting status | Zero bets. Props paper bets are deliberately not built: there is no universal sharp reference for player props and the sample is tiny. Revisit when shadow evaluation reaches $n \ge 200$ |

### `elo_injury`: the injury-aware challenger family

`services/elo_injury_model.py` with mathematics in `analytics/availability.py`, registered in `model_version` with family name `elo_injury` and role `'challenger'`.

| Item | Value |
|------|-------|
| Purpose | Challenger model competing directly in the model league, incorporating player availability from official NBA injury reports on top of 538-style Elo ratings |
| Player impact proxy | Measures a player's margin contribution in points per game relative to replacement level: $\text{impact} = \text{mpg} \times \max(0.0, r - r_{\text{rep}})$, where $r = \text{GameScore} / \text{minutes}$ and $r_{\text{rep}} = 0.20$ points/minute (~7.2 GmSc per 36 min) |
| Expected missing impact | Sum over team players of expected absence: $\text{missing} = \sum_i \text{impact}_i \times (1.0 - p_{\text{avail}, i})$ from the newest official snapshot |
| Margin adjustment | $\mu_{\text{adj}} = \mu_{\text{elo}} + \beta \times (\text{expected\_missing\_away} - \text{expected\_missing\_home})$. Sign convention: away missing impact increases expected home margin (+); home missing impact decreases expected home margin (-). Parameter $\beta$ is fit via historical OLS through origin |
| Win probability | $p_{\text{home}} = \Phi(\mu_{\text{adj}} / \sigma)$ from the normal margin model $M \sim \mathcal{N}(\mu_{\text{adj}}, \sigma)$ |
| Serving & fallback | Reads the latest `injury_report_snapshot` strictly before tip-off ($\le \text{game\_time}$) not older than 36 hours. If no snapshot exists or if stale, no adjustment is applied and the model equals Elo exactly (noted in predictions). Unmatched player names (`player_id is None`) are ignored and counted, never invented (Rule 3) |
| Upper bound caveat | **Train/serve skew**: Historical calibration fits $\beta$ on actual historical absences from `player_game_log` (binary: played vs did not play). At serving time, only noisy pre-game status probabilities from injury reports are available. Historical walk-forward metrics are strictly an **upper bound** of what live serving can achieve |
| League & promotion | Evaluated in shadow against the champion on paired games using proper scoring rules (paired log loss and Brier). Promotion is decided strictly by the scheduled `learn` step |

## 6. Betting policy

`analytics/betting_policy.py`, applied by `prediction_recorder.py`. Changing any value is a **new `model_version`** so every bet stays attributable (rule 8).

### Eligibility

| Rule | Value |
|------|-------|
| Reference | Pinnacle's two-sided pair at one line, de-vigged: `p_fair`. No pair, no bet |
| Raw edge | `p_cond - p_fair >= 0.02` (2 percentage points), same side |
| Blended probability | `p' = 0.5 * p_cond + 0.5 * p_fair` (`ALPHA = 0.5`) |
| EV | Computed with `p'` at the **best price across the 7 books quoted at Pinnacle's line**: `EV >= 0.02` (2%). Ties go to the alphabetically first book |
| Horizon | Games tipping off within 20 hours |
| Quote freshness | The game's newest capture (an odds row or a capture marker) at most 6 hours old |
| Never | At or after tip-off |
| Stale ratings guard | A game is skipped while either team has an earlier game that is not settled |
| Uniqueness | One bet per (strategy, game, market, side) across all runs |
| Markets | h2h and spreads are model-driven (champion and shadow challengers). Totals are evaluated and bet strictly by the model-free `market_edge` arm against Pinnacle's de-vigged over/under lines and attached to the benchmark model `market_pinnacle` (`role = benchmark`; champion model strategies `flat`, `kelly_fractional`, `kelly_shrunk` never bet totals). A shadow totals model `totals_pace` (`role = shadow`) records predictions for measurement only and never bets. Props quotes are persisted in `odds_history` and evaluated under the shadow model `props_nb` (`role = shadow`, negative-binomial engine); props are NEVER paper-bet (no sharp reference and tiny sample; revisit when $n \ge 200$) |

### Staking

| Strategy | Stake | Caps |
|----------|-------|------|
| `flat` | 1 unit | Per bet 2% of bankroll, daily 10%, per game 4% |
| `kelly_fractional` | `bankroll * f* * 0.25` (quarter Kelly), with `f*` computed from `p'` | Same caps |
| `kelly_shrunk` | `bankroll * f* * multiplier`, where `multiplier = 0.5 * shrink_factor(edge, noise_sd)` | Same caps |
| `market_edge` | 1 unit (flat) when `EV(p_fair, price) >= 0.02`, ignoring model edge | Same caps |
| `calibrated` | 1 unit (flat) on h2h and spreads when the model is within 6 pp of Pinnacle and the EV with the **logit blend** at the fitted weight `w` is at least 0.02; never while `w = 0` | Same caps |

#### Kelly shrinkage (Baker & McHale 2013)
Fixed quarter-Kelly assumes parameter certainty, but in sports betting model estimation error dominates the uncertainty. The `kelly_shrunk` strategy applies the shrinkage factor:
$$k = \frac{\text{edge}^2}{\text{edge}^2 + \sigma_{\text{noise}}^2} \in [0, 1]$$
where:
* $\text{edge} = p_{\text{blend}} - \frac{1}{\text{price}}$ is the edge of the blended win probability over the break-even probability.
* $\sigma_{\text{noise}} = 0.05$ (`MODEL_PROB_NOISE_SD`): an **estimate** of the standard error of the model's win probability, to be calibrated from the model league rather than treated as a known constant.
* Multiplier: $\text{multiplier} = 0.5 \times k$ (`KELLY_MULTIPLIER_SHRUNK_BASE = 0.5`). When edge is large compared to noise, the multiplier approaches half-Kelly; when edge is small or noisy, the stake shrinks smoothly towards zero.

#### Market-edge benchmark arm
`market_edge` serves as an un-modeled benchmark arm:
* Eligibility: takes a price whenever Pinnacle's sharp de-vigged fair probability gives an expected value $\text{EV} = p_{\text{fair}} \times \text{price} - 1 \ge 0.02$ (`MIN_EV`), completely independent of what the model predicts.
* Purpose: separates "the model has skill" from "line shopping the soft book against Pinnacle's fair quote pays".
* Staking: flat 1 unit, subject to the same bankroll, per-bet (2%), daily (10%), and per-game (4%) exposure caps.

Both `kelly_shrunk` and `market_edge` are research hypotheses to be judged by **CLV against Pinnacle's closing line**, not by raw paper ROI (which requires tens of thousands of bets to separate signal from luck).

#### `calibrated`: a fitted weight and a disagreement band (added 2026-11-01, D-67)
The v1 strategies (`flat`, `kelly_fractional`, `kelly_shrunk`) are left untouched as the control (rule 8). Measured on 93 settled flat bets: mean model probability 0.593, Pinnacle's fair probability at the bet 0.480, realized win rate 0.419, ROI -17.6%. The champion's Brier (0.242) is far worse than Pinnacle's de-vigged close (0.202), so "model above market by 2 pp" selects the model's largest errors (missing injury and roster information): adverse selection. `calibrated` answers it with three rules:

1. **Logit blend with a fitted weight.** $p_{\text{blend}} = \sigma\big(w\,\operatorname{logit}(p_{\text{model}}) + (1-w)\,\operatorname{logit}(p_{\text{fair}})\big)$, probabilities clipped to $[10^{-6}, 1-10^{-6}]$. $w=0$ is the market, $w=1$ the raw model.
2. **The weight comes from evidence.** $\hat w$ is the maximum-likelihood $w$ on the grid $0.00 \ldots 0.50$ (step $0.01$) of the log loss of the home outcome under the blend, over the **calibration games**: final games where the current champion recorded an h2h home prediction strictly before tip-off and Pinnacle had a two-sided h2h quote at or before that moment. The market side is Pinnacle's de-vigged home probability **at the prediction time** (`odds_history`, `captured_at <= predicted_at`), not the close. `model_prediction.fair_decimal` cannot be used: it is the generated column `1 / model_prob`, the model's own fair price. The weight used is $w = 0$ when $n < 100$, otherwise $w = \hat w \cdot n/(n+200)$: trust in the model grows only with evidence, and a model that adds nothing to the market gets $\hat w \approx 0$ and never bets. It is computed once per recorder run for the champion and applied to h2h and spreads; a challenger promoted to champion starts again from its own record.
3. **A disagreement band.** With $p_{\text{cond}} = p_{\text{win}}/(p_{\text{win}}+p_{\text{loss}})$, a side is a candidate only if $|p_{\text{cond}} - p_{\text{fair}}| \le 0.06$: when the model agrees with the market there is no edge, when it disagrees a lot it is probably wrong, so bets live in the band in between. Then $\text{EV} = (1-p_{\text{push}})(p_{\text{blend}}\cdot\text{price} - 1) \ge 0.02$ at the best price quoted at Pinnacle's line.

Decision reasons (`evaluate_calibrated`): `invalid_input`, `no_model_weight` ($w \le 0$), `disagreement_too_large`, `ev_below_min`, `ok`; in the recorder's skip counters they appear as `calibrated_<reason>`. Every `calibrated` bet stores the weight in `simulated_bet.blend_weight` (NULL for the other strategies). `python scripts/blend_weight.py` and the `paper_report.py` line print `w_used`, `w_hat` and `n` (the tick log line `record` and `record_predictions.py` print them too); the script also prints the distribution of $|p_{\text{model}} - p_{\text{fair}}|$ over the calibration games.

| Constant | Value | Meaning |
|----------|-------|---------|
| `W_MAX`, `W_STEP` | 0.5, 0.01 | Grid of the weight of the model |
| `MIN_CALIBRATION_GAMES` | 100 | Below it `w = 0` |
| `CALIBRATION_PRIOR_GAMES` | 200 | Shrinkage $n/(n+200)$ |
| `MAX_DISAGREEMENT` | 0.06 | Largest absolute gap between the model and Pinnacle that can be bet |
| `MIN_EV` | 0.02 | Shared with the other strategies |

Honest expectation: with the champion this far behind the market, $\hat w$ will probably be near 0 and `calibrated` will place few or no bets until a better model (injury-aware) or more data says otherwise. That is the intended behaviour.

Other constants: starting bankroll 100 units per strategy; a stake under 0.05 units is not placed; the bankroll is **100 plus settled P/L** (pending stakes are not subtracted); "daily" means the machine-local calendar day.

### Why the policy is deliberately aggressive in the first weeks

Elo cannot see offseason roster moves, so early on it disagrees with Pinnacle a lot (median raw edge 13.8% on the first dry run, 14 of 40 priced sides eligible). The policy was kept as the v1 hypothesis because more bets give a faster verdict on whether the baseline has any edge; it is judged by CLV, not ROI. Source: `odd/tasks/elo-prediction-recorder.md` (E2).

## 7. Settlement, CLV and their biases

### Definitions

| Item | Definition |
|------|-----------|
| Grading, h2h | Bet side against the winner |
| Grading, spreads | `line_taken` is the line of the bet's own side. Bet margin is `home - away` for a home bet and `away - home` for an away bet; `margin + line_taken > 0` wins, `== 0` pushes, `< 0` loses |
| Grading, totals | Total points `home_score + away_score`. `total > line` wins for `over`, `total < line` wins for `under`, `total == line` pushes (refund) |
| Profit | Win: `stake * (price - 1)`; loss: `-stake`; push: 0 |
| Closing price | The **same sportsbook's** latest quote of the **same market, side and exact line** at or before tip-off, taken from a `closing` capture that is **later than the bet** |
| CLV | `clv_pct = price_taken / closing_price - 1` (decimal prices; a database generated column). Positive means the bet beat the close |
| Line moved | If the book closed at another line, `closing_price` stays NULL (a price at a different line is not comparable); only `closing_line` is stored |
| Line-adjusted CLV | `clv_line_adjusted_pct` (migration `e2a5c9d3f7b1`), spreads and totals only. Pinnacle's **de-vigged** close is translated to the bet's own line with a Gaussian margin shift: `z = (L_bet − L_close) / σ_margin` with `σ_margin = 14.14` (the Elo margin sigma); the anchor probability shifts by `Φ(z) − 0.5` (home/over add it, away/under subtract it), then `clv_line_adjusted_pct = (price_taken / (1/p_adjusted) − 1)`. NULL for h2h and for non-Pinnacle books |
| Pinnacle CLV | Per-game CLV against Pinnacle's de-vigged close at the same line (supports h2h, spreads, and totals; lines that moved are excluded; bets placed in the closing tick are reported apart as an entry edge, D-73) |
| Brier vs the market | Brier of the champion's h2h home probability against Brier of Pinnacle's de-vigged closing home probability, on the same final games |

### Known biases

| Bias | Why it happens | Effect on the numbers |
|------|----------------|----------------------|
| Coverage | CLV needs a `closing` marker. Games are captured only when the PC is on and a tick runs inside the 30-minute window; 13 of 43 tipped-off games had no closing capture (2026-10-26). Since D-70 Pinnacle's close of those games is recovered from OddsPapi (`closing_oddspapi`, section 15); the other books' closes cannot be | Same-book CLV keeps the gap; Pinnacle CLV and Brier vs the market print the recovered games on a separate line |
| Stale close | The feed stores a row only when a book's own update stamp changes. A book that withdrew a market looks "unchanged", so an old quote could pass as the close. **Detected from migration `f1a9c3d7e5b2` on:** closing captures record payload presence in `odds_capture_presence`; quotes absent at close leave `closing_price` NULL and are counted as `absent_at_close` in CLV reports (legacy captures without presence rows retain old behavior) | Eliminates false 0 CLV on dropped markets for captures recorded from this release on |
| Survivorship | Bets whose book moved the line have no comparable same-book close and drop out | The average CLV is computed over lines that did not move; 35% of bets had a CLV (2026-10-26). `clv_line_adjusted_pct` fills this gap for spreads/totals by translating Pinnacle's close to the bet line, so line-moved bets are no longer dropped from the line-adjusted average |
| Near-close, not the close | The tick captures the first time a game is inside the 30-minute window, typically 15 to 30 minutes before tip-off, so the last minutes (and late news) are missed | The "close" is slightly earlier than the true close |
| Same-book CLV | CLV is measured against the book where the best price was found, which is often a soft book, not against Pinnacle | A soft book's close is a weaker benchmark; the Pinnacle-based test is the Brier comparison |
| Best-price optimism | The bet takes the best price over 7 books at the instant of the run; a human may not get it | Paper results are an upper bound on what is executable |

## 8. Evaluation protocol

Implemented in `services/model_evaluation.py`.

**Unit of evidence.** A final game for which both the champion and the challenger recorded an h2h home prediction strictly **before** tip-off. A prediction recorded at or after tip-off is excluded and counted (`n_late_excluded`); it could have seen the game, and the recorder is idempotent, so an early prediction that is missing is never repaired. Games only one model predicted are counted as `n_unpaired`.

**Per-game scores** (probabilities clipped to `[1e-6, 1 - 1e-6]`):

| Metric | Definition | Role |
|--------|-----------|------|
| Log loss | `-(y ln p + (1 - y) ln(1 - p))` | Primary |
| Brier | `(p - y)^2` | Secondary |
| Margin NLL | Gaussian negative log-likelihood of the actual margin, with `mu` from `projection` and the model's own sigma | Secondary |
| Market Brier gap | Brier of each model against the de-vigged Pinnacle close, on games that have a closing pair | Guard |

Every "gain" is **champion minus challenger**, so **positive means the challenger is better**.

**Uncertainty.** A seeded paired percentile bootstrap over games (seed 42). One set of resample indices serves every metric, which preserves the pairing. 2,000 resamples for monitoring rows, 5,000 for decision-grade looks. The report shows a plain two-sided 95% interval; decisions use one-sided bounds.

**Multiplicity.** The one-sided error per bound is `alpha / (k * 12)` with `alpha = 0.05`, `k` the number of active challengers and 12 the look budget below (Bonferroni over challengers and looks). That is a confidence of 99.58% for `k = 1` and 99.86% for `k = 3`.

**Look budget.** Re-testing the same challenger at every new batch of games inflates the false-promotion rate. So only **decision-grade looks** may promote, roll back or retire:

| Rule | Value |
|------|-------|
| Spacing | At most one look per challenger every 7 days |
| Budget | At most 12 looks per challenger-champion pairing; a new champion restarts the count |
| Minimum sample | 100 paired games (the smaller of the promotion and retirement gates) |
| Resamples | 5,000 |
| Everything else | A **monitoring row**: same numbers, decision `keep` or `insufficient_data` only, reason prefixed `monitor:` |

A look counts as spent only when the engine could have acted on it, that is, when `LEARNING_AUTOPROMOTE` is on. A cooldown block still spends the look.

## 9. Promotion, retirement and rollback

Decision order in `evaluate_paired` (first match wins). Every constant can be overridden through the `LEARNING_*` settings where noted ([`ARCHITECTURE.md`](ARCHITECTURE.md), section 7).

| # | Decision | Condition |
|---|----------|-----------|
| 1 | `retire` (significantly worse) | `n >= 100`, mean log-loss gain `< 0` and the one-sided **upper** bound `< 0`. Evaluated before the sample gate on purpose, otherwise the 100-game rule would be unreachable |
| 2 | `insufficient_data` | `n < 150` paired games (`LEARNING_MIN_GAMES`) or fewer than 14 days live (`LEARNING_MIN_DAYS_LIVE`) |
| 3 | `retire` (age) | Older than 150 days (`LEARNING_MAX_AGE_DAYS`) with `n >= 300` and the statistical gate not met. When the look budget is spent, this applies on any evaluation, whether or not the gate would pass now |
| 4 | `promote` | All of: lower bound of the log-loss gain `> 0`; lower bound of the margin-NLL gain `> -0.02` nats; when at least 50 games have a market close, the challenger's Brier minus the champion's on those games is at most `0.005`; at least 30 days since the champion's `promoted_at` (`LEARNING_COOLDOWN_DAYS`) |
| 5 | `keep` | Otherwise. If everything but the cooldown passes, the reason says so |

Details that matter:

| Topic | Rule |
|-------|------|
| Age and days live | Counted from the challenger's first recorded h2h home prediction; for the previous champion, from its demotion |
| Rollback | The previous champion (the model the current champion replaced, `parent_id`) is judged on games **since its demotion** only, with the same gate; success is labelled `rollback`. Otherwise the games that dethroned it would retire it a day later |
| One promotion per pass | If several challengers qualify, the one with the largest lower bound wins and goes first; the champion changes, so the pass ends and the others get a `keep` row saying they will be judged against the new champion |
| Atomic swap | The audit row and the role change are one transaction: demote the old champion, promote the new one (`promoted_at`, `parent_id`, `notes`). A failed swap rolls back and writes one `keep` row saying roles are unchanged |
| Protected models | The current Elo reference and the last active Elo model are never retired automatically (`keep`, "last Elo model is protected"); manual retirement needs `--force`. The rating updates and the lab baseline need an Elo model |
| Kill switch | `LEARNING_AUTOPROMOTE=false`: decisions are recorded as `dry_run`, nothing changes, proposed candidates are reported but not registered |
| Slots | At most 3 active challengers (`LEARNING_MAX_CHALLENGERS`) |
| Manual override | `model_league.py promote` and `retire` skip the statistical gate, never the invariants (one champion, atomic swap), and always write an audit row whose reason starts with `manual:`. Promote respects the 30-day cooldown unless `--force` |
| Audit row cadence | A challenger gets a row only when it has paired games it was not evaluated on and none was written the same local day |

## 10. The candidate lab

`services/model_lab.py`, run weekly by the `learn` step or by hand (`scripts/model_lab.py`).

| Item | Value |
|------|-------|
| Time split | `T` = latest completed season (a season is completed when it has at least 80% of the median game count). **Selection** on seasons `[T-9, T-2]` (the first season of the data is a burn-in). **Hold-out** on `[T-1, T]` (2 seasons), never used to choose anything |
| Elo search | 40 seeded random configurations (the tick uses the ISO year and week as the seed, so a new search runs each week and is reproducible from the audit row). Ranges: `K` 10 to 30, home advantage 30 to 110, carryover 0.6 to 0.9, margin exponent 0.6 to 1.0. Ranked by pooled walk-forward log loss on the selection window |
| `margin_features` | Walk-forward on the selection window; one fit through `T-2` for the hold-out; deployment fit on every completed season |
| Baseline | The champion's Elo parameters; if the champion is not an Elo model, the best active Elo model (lowest `brier_oos`), and the report says so |
| Sigma | Estimated walk-forward from the five seasons before each game's season, the same rule for champion and candidates |
| Historical gate | Hold-out log-loss gain `>= 0.0005` and parameters materially different from every active model (K by 1.0, home advantage by 4.0, carryover by 0.02, margin exponent by 0.02; a different family always differs). This gate is a point estimate; the strict statistics are in the live evaluation |
| Registration | Inserts gate-passing candidates as challengers with `parent_id` = champion, version `lab-<date of last training game>-<6-char hash>`, and backfills the ratings of Elo candidates. Refused when 3 challengers are active or, on a non-SQLite database, without `--confirm-database <name>`. The scheduled tick supplies that confirmation itself |
| Time budget | The learn step allows 4 minutes in total; the lab stops gracefully and the report is marked partial |

First real run (2026-10-20, seed 42, 29,642 games): on the 2,631 hold-out games (2024-25 and 2025-26) the champion scored log loss 0.6071, the best Elo from the search 0.6084 (gain -0.0013, rejected) and `margin_features` 0.6045 (gain +0.0026, 95% interval -0.0009 to +0.0063, passes the historical gate). It was registered as the first challenger.

### Multiple-comparison control on the selection window

Evaluating ~40 Elo configurations inflates the apparent outperformance on the selection window (data snooping / selection bias). `analytics/multiple_testing.py` implements three statistical controls:

| Statistic | Method | Definition & Purpose |
|-----------|--------|----------------------|
| `selection_pvalue_rc` | White's Reality Check (White 2000) | Paired bootstrap testing whether the maximum gain across evaluated candidates exceeds what chance produces under the null ($E[d_k] \le 0$). Conservative when inferior models are included. |
| `selection_pvalue_spa` | Hansen's SPA (Hansen 2005) | Studentized statistic ($t_k = \bar{d}_k / \text{se}(\bar{d}_k)$) that recenters only non-clearly-inferior candidates ($t_k \ge -\sqrt{2 \ln(\ln N)}$), avoiding the power loss of Reality Check. |
| `selection_pvalue_dm_hln` | Diebold-Mariano with HLN correction (1997) | Paired forecast test comparing the selected candidate directly with the champion, using the Harvey-Leybourne-Newbold small-sample correction and a Student-t reference ($h=1$). |

By default, these metrics are **report-only** (recorded in `LabReport` and persisted in `model_version.params` / `notes`, with registration behavior unchanged, obeying rule 8). When `LAB_MULTITEST_GATE=true` in `backend/app/config.py` (or `--multitest-gate`), a candidate must additionally achieve `selection_pvalue_spa < 0.20` on the selection window to pass the gate and register as a challenger.

## 11. Simulated error rates

The look budget was designed after an independent statistical attack on the first version. With **equal-skill** models and 8 games a day:

| Protocol | False promotion | False retirement | Source |
|----------|-----------------|------------------|--------|
| One look at day 20 | 4% | - | `odd/tasks/model-learning-loop.md`, look budget note |
| Weekly looks over days 21 to 91 | 15% | - | same |
| Daily looks, no budget | 17.7% | inflated the same way | same |
| Real code, daily evaluations, **with** the budget, `k = 1` (300 trials, 90 days) | 1.0% | 5.3% | same |
| Real code, same protocol, `k = 3` | 0.7% | 1.7% | same |
| Same protocol **without** the budget | about 21% | about 19% | same |

`tests/test_look_budget_simulation.py` (marker `simulation`) reproduces the protocol (60 trials each for `k = 1` and `k = 3`) and asserts that both rates stay under 6%; a control without the budget must exceed 10% combined, and a clearly better challenger must still be promoted within the 12 looks.

These are error rates under the null. They say nothing about power, which is the weak point (next section).

## 12. How to read the reports

### `python scripts/paper_report.py`

Read-only; takes no flags. Sections in order:

| Section | How to read it |
|---------|----------------|
| Strategy performance | One line per strategy. `win rate` = won / (won + lost). `P/L` in units. `ROI` = P/L over the stake of settled bets (pushes included). `avg CLV` and `beat close` are computed only over bets that have a CLV. With fewer than a few hundred bets, treat all of it as noise |
| CLV coverage | "X of Y bets on tipped-off games have a CLV": the share of bets with a comparable close. "closed at another line": bets dropped by the line-move rule. "Closing captures missed": tipped-off games with no `closing` marker, lost for good. A high missed count means the PC was off |
| Model skill of the champion | Brier of the champion against Brier of Pinnacle's de-vigged close on the **same** games. Lower is better. `difference` negative means the model beat the market. Needs a closing marker, a prediction and a two-sided Pinnacle close on a final game |
| Calibrated blend weight | One line: `w_used`, `w_hat`, n of the `calibrated` strategy. `calibrated` bets require `w_used > 0` and a model within 6 pp of Pinnacle; `w_used = 0` below 100 calibration games or when the model adds nothing to Pinnacle |
| Active models | The champion and each challenger with the number of predictions recorded and the final games they cover. Only the champion bets |
| Model league | See below |
| Bankroll | 100 units plus settled P/L per strategy |

### `python scripts/model_league.py status`

First a registry table: `id`, model, `role`, `parent` (the model it was derived from), `preds` (h2h home predictions recorded), `final` (those on final games), last evaluation. Then the same "Model league" section as the report:

| Line | Meaning |
|------|---------|
| `champion ...: N predictions (M on final games), predicting for D days` | How long the champion has been scored live |
| `challenger X: D days live, paired n=a/150` | Paired games so far against the 150 needed |
| `log loss  champion c | challenger x | gain g (95% CI lo .. hi)` | Positive gain means the challenger is better. The interval is the plain two-sided 95% one, wider than the decision bound |
| `margin NLL  gain ...` | The margin likelihood gain; must not be significantly negative |
| `vs market  Brier gap ...` | Each model's Brier minus the market's; the guard applies from 50 games |
| `gate  ...` | The promotion gate in words: `needs N more games`, `needs N more days`, `gate not passed: ...`, `cooldown until DATE`, `gate passed` |
| `looks  ...` | `decision-grade look k of 12 is due` or `monitoring only: ` plus why (not enough games, next look date, budget spent) |
| `last audit  ...; live verdict: ...` | What the engine last wrote and what it would decide right now |
| Promotion and retirement history | Role changes, newest first, manual ones prefixed `manual:` |
| `last candidate proposal DATE: summary` | When the lab last ran and what it found |

Audit `decision` values: `insufficient_data`, `keep`, `promote`, `retire`, `rollback`, `proposal` (a lab run; also the cadence marker), `dry_run` (an action suppressed by the kill switch).

## 13. Limits and honest expectations

| Fact (date) | What it means |
|-------------|---------------|
| Brier 0.2495 for the model against 0.2013 for Pinnacle's close on 30 games (2026-10-26) | The market is better than the baseline, as expected for an Elo with no injury or roster information. Walk-forward history gives Elo a Brier of 0.2167 against a coin flip at 0.25. Against 17 seasons of free historical closing lines Elo is 0.009 Brier worse than the close (section 14) |
| 56 flat bets, P/L -5.28 u, ROI -11.4% (2026-10-26) | A tiny sample. A unit bet at even odds has a standard deviation near 1 unit, so the standard error of ROI after `N` bets is about `1/sqrt(N)`: resolving a 2% edge at two standard errors takes on the order of 10,000 bets (derived estimate) |
| Average CLV +3.5% flat and +4.8% Kelly over 18 and 12 bets with a comparable close | Noise: tiny sample, 35% coverage, survivorship toward lines that did not move |
| `margin_features` at 41 of 150 paired games, log-loss gain +0.005, interval -0.017 to +0.030 | The interval spans zero by a wide margin |

**Power is the real constraint.** From that 41-game interval, the standard deviation of the per-game log-loss difference is about 0.077 (derived; the estimate is itself noisy). At the corrected confidence of 99.58%, the smallest gain a challenger can prove with `n` paired games is roughly `2.64 * 0.077 / sqrt(n)`:

| Paired games | About | Smallest provable gain (nats per game) |
|--------------|-------|----------------------------------------|
| 300 | The retirement sample, about 5 weeks in season | 0.012 |
| 1,200 | About 150 days at 8 games a day | 0.006 |
| 6,100 | About five seasons | 0.0026 |

The lab's one candidate so far had a historical gain of +0.0026. By this estimate it would need about five seasons of live data to reach the promotion gate. Most candidates will therefore end retired by the age rule. That is the intended conservatism: a promotion needs evidence, and a model whose edge cannot be seen in five months is not worth the risk of a swap. Real progress needs new **signal** (injuries and lineups, totals and props models, better priors), not more hyperparameter search ([`ROADMAP.md`](ROADMAP.md)).

Other limits to keep in mind:

| Limit | Detail |
|-------|--------|
| Paper trading is optimistic | Best price across 7 books, no limits, no slippage, no account restrictions |
| One reference | Pinnacle only; OddsPapi supplies the same book's timestamped path, not a second sharp source |
| Elo blind spots | Offseason moves, injuries, rest beyond the schedule |
| In-sample parameter | The home advantage of 60 was tuned on the same seasons used to report its Brier |
| Time zone | "Today" for the opening capture and the daily stake cap is the machine's local day |

## 14. Historical lines and the backtest

Added 2026-11-06 (D-68). Live data needs years to resolve a small edge (section 13); free archives turn that into a one-off backtest on ~22,000 games.

| Item | Detail |
|------|--------|
| Sources | SBRO archive pages 2007-08 .. 2023-01-16 (open and close spread and total, close moneyline; book not documented) and the Kaggle CC0 compilation `cviaxmiwnptr` 2007-08 .. 2025-26 (one line per game, identical to SBRO's close on 19,805 of 19,810 shared games; no moneyline after January 2023, no opening line). Raw files in `~/ArchetypeNBA-data/raw/`, outside git |
| Parsing | `analytics/historical_lines.py`: SBRO rows come in V/H pairs (N/N on neutral sites); in Open/Close the favourite's row holds the spread and the other row the total, told apart by magnitude (>= 60 is a total); `pk` = 0, `NL`/empty/unparseable = missing; a column with two spreads or two totals is ambiguous and missing. Lines are stored from the home side (negative = home favoured) |
| Storage | `historical_game_line` (migration `e9b1d3f5a7c2`), one row per source and game, teams as current franchises; `scripts/import_historical_lines.py [--dry-run]` reconciles against `player_game_log` |
| Backtest | `services/historical_backtest.py`, `scripts/historical_backtest.py`: read-only, walk-forward by season (season T uses only seasons before T), evaluated from the third season with lines (2009-10). Seeded iid bootstrap over games |
| Market probability | Proportional de-vig of the close moneyline; without a moneyline, `Phi(-close_spread / sigma)` with sigma = std of (margin + close spread) over past seasons (about 11.8 points) |
| Models | `elo` (champion parameters), `margin_features` (refit per season), `elo_blend` (`logit_blend` with `w` from `fit_blend_weight` on past seasons), `mkt_offset` (L2 logistic on logit(p_market) plus the 12 features; `_fixed` keeps the market as an offset), `_avail_ub` (plus missing-rotation impact from who actually played: post-game knowledge, an UPPER BOUND) |
| Opening-line value | A strategy picks a side from information known at the open. CLV points = `side * (open - close)` (spreads, home = +1) or `side * (close - open)` (totals, over = +1); CLV probability = `Phi(CLV / sigma) - 0.5`. Realized results at the opening number use an ASSUMED -110 price (the archives carry no spread or total prices). Strategies: model line vs open (`elo`, `margin_features`, `totals_pace`), a ridge regression of `close - open` on model-vs-open gaps, the open line and schedule/form features (`line_move_model`), its ablation without the model gaps, and naive baselines (always home, open favourite, open underdog, seeded coin, always over/under) |

### First run (2026-11-06, seed 42, 1,000 bootstrap resamples)

Skill against the close (21,797 games, 2009-10 .. 2025-26; Brier gap = model minus market, negative would beat the close):

| Model | Brier | Gap to close (95% CI) | Calibration slope |
|-------|-------|-----------------------|-------------------|
| market close | 0.2032 | 0 | 0.994 |
| market open (spread-implied, 17,173 games) | 0.2062 | +0.0025 (+0.0018 .. +0.0032) | 1.038 |
| elo | 0.2123 | +0.0091 (+0.0079 .. +0.0104) | 0.972 |
| margin_features | 0.2115 | +0.0083 (+0.0071 .. +0.0093) | 0.973 |
| elo_blend (w 0.03 .. 0.11) | 0.2032 | +0.0000 (-0.0001 .. +0.0001) | 1.008 |
| mkt_offset | 0.2037 | +0.0005 (+0.0002 .. +0.0008) | 0.957 |
| mkt_offset_fixed | 0.2034 | +0.0001 (-0.0000 .. +0.0003) | 0.965 |
| mkt_offset_avail_ub | 0.2038 | +0.0005 (+0.0002 .. +0.0009) | 0.957 |

No model beats the close, not even with post-game availability; the best a model does is tie it inside a blend. The open is worse than the close, as Gandar et al. (1998) found.

Opening-line value, spreads (17,168 games with open and close; mean move +0.02 points, sd 1.72, 16.8% unchanged):

| Strategy (bets when) | n | CLV points (95% CI) | Close moved toward | ATS win at open | ROI at ASSUMED -110 (95% CI) |
|----------------------|---|---------------------|--------------------|-----------------|------------------------------|
| elo, gap >= 3 | 4,420 | +0.12 (+0.07 .. +0.18) | 41.3% (against 41.6%) | 50.7% | -0.031 (-0.058 .. -0.004) |
| margin_features, gap >= 2 | 6,897 | +0.24 (+0.20 .. +0.29) | 45.4% (against 38.4%) | 50.2% | -0.040 (-0.062 .. -0.017) |
| line_move_model, predicted move >= 0.5 | 2,204 | +0.91 (+0.83 .. +0.99) | 65.0% (against 22.5%) | 52.7% | +0.005 (-0.035 .. +0.043) |
| ablation without model gaps, >= 0.5 | 1,946 | +0.90 (+0.82 .. +0.99) | 65.0% | 52.1% | -0.005 (-0.050 .. +0.036) |
| line_move_model + availability UPPER BOUND, >= 1 | 2,418 | +1.90 (+1.81 .. +1.99) | 79.8% | 57.0% | +0.087 (+0.049 .. +0.124) |
| naive open favourite | 16,747 | +0.03 (+0.01 .. +0.06) | 46.1% | 50.5% | -0.035 |
| naive coin flip | 17,168 | +0.01 (-0.02 .. +0.03) | 41.3% | 49.3% | -0.058 |

Reading:

- **Line movement is predictable from public pre-open information**: the move regression earns about 0.9 points of CLV, positive in each of the 14 seasons with opening lines. But the ablation without the model gaps does as well, so the information is in the opening line itself and schedule/form features, not in Elo or `margin_features` ratings. About half of it sits in back-to-back games (without them: +0.38 points at >= 0.25, n 3,465), where the open may be posted before the previous night's game ends; the archives have no timestamps to rule that out.
- **CLV did not become profit at an assumed -110**: 52.7% ATS against 52.4% break-even; the ROI interval spans zero. At reduced juice the same hit rate would be profitable, but no price exists in the data, opening limits are small and the book behind SBRO's open is unknown.
- **Totals**: `totals_pace` vs the open earns +0.23 .. +0.68 points of CLV (gap >= 2 .. >= 10) and the totals move regression +0.56 at >= 0.5; realized ROI at -110 is negative or spans zero.
- The availability upper bound is the positive control: knowing who plays moves the needle (+1.9 points, 57% ATS), which shows the test can detect real information, and that the market prices it by the close (its h2h gap to the close is not negative).
- Robustness: excluding games whose spread moved more than 4 points (news and archive errors cannot be told apart) leaves `line_move_model` at +0.70 (n 2,093) and `elo` at about 0.

Full report: `~/ArchetypeNBA-data/reports/historical_backtest_<timestamp>.md`; how to run it: [`OPERATIONS.md`](OPERATIONS.md) section 5.

## 15. OddsPapi price paths and recovered closes

Added 2026-11-07 (D-70). OddsPapi's free tier is the only free source of **timestamped** Pinnacle prices found so far. Two uses: recover the Pinnacle close of games the tick missed, and test live, with real prices and timestamps, whether Pinnacle's opener can be beaten by predicting the move (section 14).

| Item | Detail |
|------|--------|
| Data | `GET /v4/historical-odds` per finished fixture (free, 5 s apart): every Pinnacle price change with `createdAt`, pre-match and in-play together, each alternative line as its own market id. Pre-match paths exist from about February 2026 |
| Main line | At each `createdAt`, spreads/totals use the line whose two active sides are closest to even (smallest `|ln(p1/p2)|`, then larger limit, then smaller `|line|`); a pair is stored whenever the main line or one of its prices changes. Moneyline: both sides active |
| Cutoff | `trueStartTime` (the real tip, e.g. 54 s after the listed start) when it lies within -1 h .. +3 h of the start, else the earlier of the listed start and our `commence_time`. Everything after it is in-play and is dropped |
| Storage | Games with a `game` row: `odds_history`, books `op_pinnacle` (and `op_draftkings`/`op_fanduel` if enabled), `captured_at` = `book_last_update` = `createdAt`, American price rounded from the decimal. Older games (no `game` row): `oddspapi_quote`, keyed by the fixture and mapped to a `player_game_log` game id |
| Open / close | Open = first stored pre-match pair; close = last pair at or before the cutoff |
| Recovered close | A tipped-off game without a `closing` marker and with `op_pinnacle` rows gets `closing_oddspapi`. Brier vs the market and Pinnacle CLV show it on a separate "incl. recovered" line; the captured numbers, same-book CLV, the recorder, blend calibration and promotion gates do not use it |

Known biases of the recovered close:

| Bias | Effect |
|------|--------|
| Timestamp granularity | The close is the last `createdAt` before the real tip: usually seconds to a few minutes early (2026-10-20 opener: 3.6 min; a June 2026 game: 27 s). The tick's own capture is 15-30 minutes early, so a recovered close is, if anything, later than a captured one |
| Last quote, not last offer | If Pinnacle suspended a market before the tip, the last active line counts as the close |
| Main-line rule | When two lines are equally balanced, the chosen line can differ from Pinnacle's own main line by half a point |
| One book only | Soft-book bets on those games still have no same-book close (NULL CLV) |
| Rounding | `odds_history` stores integer American prices: a decimal 1.934 becomes -107 (1.9346); de-vigged probabilities move by < 0.001 |

Line-movement test (`scripts/line_movement_report.py`, read-only): movement distribution (n, mean with a seeded bootstrap CI, sd, share unchanged, quantiles, hours from open to close) per market; naive baselines; and the D-68 line-move ridge regression re-run walk-forward with the Pinnacle open/close of path games added to the archive lines, so each game is predicted from earlier seasons only. Bets take Pinnacle's opener on the side the close is predicted to move toward (|move| >= 0.25 / 0.5 / 1); it reports CLV in points and in probability, how often the close moved our way, ROI at Pinnacle's **actual** opening price (not an assumed -110) and, when the line did not move, the price CLV against the de-vigged close. Under 30 games it prints "insufficient data". Caveats: the regression was trained mostly on SBRO opens of an unknown book posted at an unknown time, so a Pinnacle opener is a distribution shift; opening limits are small; at ~8 games a day a 0.5-point effect needs a few hundred games to separate from zero.

## 16. Leak-safe line-move evaluation and the `line_move` live test

Added 2026-11-07 (D-71). The section 15 test bets Pinnacle's **opener**, but the line-move features (Elo, `margin_features`, rolling totals) include each team's **previous** game, and the opener is typically ~22 h before the tip, often while last night's game is still being played (1% of openers come 2.3 h after a previous game's tip). That is a leak: the model knew a result the opening price did not.

| Item | Definition |
|------|-----------|
| Previous game final | Its tip + 3 h (`GAME_DURATION`, overtime included; tips from `game.commence_time` and OddsPapi `start_time` / plausible `true_start_time`, the latest wins), else 07:00 UTC the day after its date (`END_OF_DAY_FINAL`) |
| Bettable instant | `max(opener, latest final of the two teams' previous games + 30 min)` (`SAFETY_MARGIN`) |
| Entry | `first_after` (default): the first stored Pinnacle main-line pair at or after the instant, before the tip; `in_force`: the pair in force at the instant (sensitivity). No pair = no bet |
| Features | `line_movement.features_as_of`: `FeatureState` and `TotalsState` fed only with games final by the instant, in order of final time (each team's own chain stays chronological, so its Elo/form are the date-based ones; the totals league mean is what changes: up to 4.7 points early in a season). They replace the date-based rows in `run_backtest(feature_overrides=...)`, for test and training rows |
| Target | `close - entry` (the line feature is the entry line), for evaluation and for the OddsPapi games of earlier seasons in training |
| Results | CLV points, CLV probability, share moved our way, ROI at Pinnacle's **entry** price; seeded bootstrap (1,000, seed 42); rows under 30 games flagged |

First run (2026-11-07, 770 Pinnacle paths Jan-Nov 2026, `scripts/line_movement_report.py`): readiness came from tip times for all 770 games; 161 entries (21%) are after the opener (95 with a back-to-back team), the rest are the opener itself.

| Market, predicted move | Opener, LEAKY (n, CLV pts, 95% CI) | Leak-safe entry (n, CLV pts, 95% CI) | moved our way | CLV prob | ROI at Pinnacle's entry price (95% CI) |
|------------------------|------------------------------------|--------------------------------------|---------------|----------|-----------------------------------------|
| spreads >= 0.25 | 400, +0.41 (+0.22 .. +0.60) | 400, +0.39 (+0.20 .. +0.57) | 51.5% | +0.012 | -0.000 (-0.095 .. +0.091) |
| spreads >= 0.5 | 180, +0.57 (+0.23 .. +0.92) | 180, +0.51 (+0.18 .. +0.85) | 52.8% | +0.016 | -0.024 (-0.170 .. +0.116) |
| totals >= 0.25 | 318, +0.69 (+0.39 .. +1.02) | 314, +0.71 (+0.42 .. +1.00) | 56.1% | +0.016 | -0.024 (-0.125 .. +0.088) |
| totals >= 0.5 | 83, +1.21 (+0.66 .. +1.83) | 83, +1.07 (+0.49 .. +1.68) | 63.9% | +0.024 | +0.022 (-0.187 .. +0.230) |
| >= 1.0 (both) | 20 / 1 | 19 / 1: insufficient | | | |

Naive baselines at the entry: always home -0.03 points, open favourite +0.01, always over +0.20 (+0.01 .. +0.41). The `in_force` rule gives the same picture (spreads >= 0.25 +0.39, totals >= 0.5 +1.13, n 84).

Back-to-back split (leak-safe, either team played the day before):

| Market, threshold | b2b (n, CLV pts, 95% CI) | no b2b (n, CLV pts, 95% CI) |
|-------------------|--------------------------|-----------------------------|
| spreads >= 0.25 | 171, +0.55 (+0.22 .. +0.85) | 229, +0.27 (+0.04 .. +0.51) |
| spreads >= 0.5 | 120, +0.59 (+0.21 .. +0.94) | 60, +0.36 (-0.24 .. +0.99) |
| totals >= 0.25 | 63, +1.57 (+0.75 .. +2.44) | 251, +0.50 (+0.20 .. +0.81) |
| totals >= 0.5 | 13, +2.50: insufficient | 70, +0.81 (+0.30 .. +1.34) |

Reading:

- **The movement signal survives the leak fix**, at about the same size: the leaky opener numbers were not mostly leak, because when the previous game ends after the opener the line keeps moving afterwards and the model still sees where. The earlier "clean subset" check (490 games, EOD rule) under-counted the signal by throwing away exactly those games instead of betting them later.
- Half of the spread signal and two thirds of the totals signal sit in back-to-back games (fatigue/rest news priced during the day); the non-b2b games still show +0.27 (spreads) and +0.50 / +0.81 (totals) with intervals above zero.
- **It is not profit at Pinnacle's price.** A point of CLV is worth about 1.2-2.4 probability points here, while Pinnacle's two-way margin costs about 2.6% (spreads) and 3.5% (totals) per bet (price CLV when the line does not move: -0.026 / -0.036). Every ROI interval spans zero, with point estimates near 0. Profit would need a better price than Pinnacle's at Pinnacle's line (line shopping), which is what the live test takes.
- By month the spread signal is weakest in January-February and May-June (small n) and strongest in October-November 2026, the only months predicted by a model trained on OddsPapi entries as well as SBRO opens.

### The live test: `line_move` v1 (shadow, paper only)

| Item | Detail |
|------|--------|
| Registration | `scripts/register_line_move.py [--dry-run]`: `run_backtest(config.export_season=<live season>)` exports exactly what the walk-forward evaluation uses to predict the season (margin_features refit on past seasons, both ridges trained through the last completed season with SBRO opens plus the earlier OddsPapi entries, sigmas 12.5 / 17.7). `model_version` `line_move` `1`, role `shadow` (no h2h probability, so never in the league or the promotion gates). Params: ridges (mean, scale, coef, intercept, alpha, n), feature lists, thresholds (spreads 0.25, totals 0.5), margin_features params, default Elo/totals params, entry rule, training summary. Inference is numpy-only (`LineMoveModel`) and refuses a feature list or parameter set this code does not build |
| Decision | `services/line_move_strategy.py`, in the tick's `record` step after the champion, own transaction. A scheduled game within 20 h is decidable when no earlier game of either team within 3 days is still scheduled/live, every earlier final game is in `player_game_log` (the feature history), and the game's newest odds capture is at or after the bettable instant (previous tip + 3 h + 30 min). Then, once per game and market: Pinnacle's current main pair (most balanced sharp pair), the predicted close-minus-current move, a `model_prediction` (side = predicted direction, projection = the move) and, when `|move|` clears the threshold, a flat 1-unit `simulated_bet` at the best fresh quote (<= 6 h) at Pinnacle's line across books, never at or after tip. Later ticks: `already_decided` |
| Attribution | `simulated_bet.predicted_move`, `pinnacle_price_at_bet`, `fair_prob_at_bet` (Pinnacle de-vigged probability of the side), `model_prob` = that + `Phi(|move| / sigma) - 0.5`, `ev_per_unit` = `model_prob * price - 1` |
| Bankroll | 100 units plus its own settled P/L, caps 2% per bet / 10% per day / 4% per game; the champion's strategies never see its bets |
| Evaluation | `paper_report.py` section "LIVE TEST (paper only): line_move" and `/api/v1/paper/summary` `line_move_live_test`: points CLV against Pinnacle's close (captured close, or the OddsPapi-recovered one, counted separately), share moved our way, ROI with a bootstrap CI, and the existing per-game Pinnacle price CLV restricted to `line_move` (captured and incl. recovered; it excludes bets whose line moved, i.e. this strategy's best bets, so read it with the points CLV). Under 30 bets: insufficient. The aggregate market breakdown, CLV coverage and Pinnacle CLV lines exclude `line_move` |

Expected sample: ~8 games a day; offline about half cleared the spread threshold and one in ten the totals threshold, so ~4-5 bets a day, ~120-150 a month; a 0.4-point CLV needs a few hundred bets to separate from zero, ROI thousands.

## 17. Do injury reports predict the line move? (evaluation only, 2026-12-23)

`scripts/injury_move_report.py` (read-only, no network; `services/injury_move.py`) asks whether the official injury report known at the bettable instant (section 16) says where Pinnacle's spread will move. Absences are weighted by the `analytics/availability.py` impact proxy, computed only from earlier games, and by `1 - availability_prob`. 949 leak-safe entries; 314 had a report covering the game at the entry (February-March and November-December 2026; seed 42, 2,000 resamples).

| Report information | Line movement explained | n | Points per impact point (95% CI) |
|---|---|---|---|
| Known at the entry (bettable) | entry to close | 314 | -0.005 (-0.015 .. +0.006) |
| News after the entry (positive control) | entry to close | 314 | +0.034 (+0.020 .. +0.052) |
| The same news | first quote after its report to close | 286 | -0.001 (-0.005 .. +0.003) |

Reading: injury news does move the line, so the method sees the effect, but what is public at the entry is already priced, and once the last report before the tip is published no measurable move is left. Betting the walk-forward prediction gave spreads CLV +0.21 points (-0.07 .. +0.51, n 90), not different from zero. **Nothing was registered.** Reacting faster would need the news before the report, which no free source provides. A market-anchored model is not the next idea either: section 14 already tested it and it does not beat the close.

Limits: the control uses the last report, which is often published hours before the tip; the third row starts at the first stored quote after it, so a jump inside those minutes counts as already priced. The sample can exclude a large effect, not a tiny one.

## Where each constant lives

| Constants | File |
|-----------|------|
| Elo (`K`, home advantage, carryover, margin exponent, Elo per point) | `backend/app/analytics/elo.py` |
| Betting thresholds, stake caps, bankroll, `calibrated` constants and blend fit | `backend/app/analytics/betting_policy.py` |
| Calibration games and `w_used` / `w_hat` / n | `backend/app/services/blend_calibration.py` |
| Horizon 20 h, quote age 6 h, stale-game window | `backend/app/services/prediction_recorder.py` |
| Promotion, retirement, look budget, market guard | `backend/app/services/model_evaluation.py` (overridable via `LEARNING_*` in `backend/app/config.py`) |
| Lab split, search ranges, historical gate, material differences | `backend/app/services/model_lab.py` |
| Features and their shrinkage constants | `backend/app/analytics/features.py` |
| Historical line parsing (total threshold 60, team maps), backtest grids and plausibility bounds | `backend/app/analytics/historical_lines.py`, `backend/app/services/historical_backtest.py` |
| Bettable instant (game duration 3 h, safety margin 30 min, end-of-day 07:00 UTC, entry rules) | `backend/app/services/line_movement.py` |
| `line_move` thresholds, horizon 20 h, quote age 6 h, not-final lookback 3 days | `backend/app/services/line_move_strategy.py` (thresholds also in the model's params) |
| OddsPapi ids (sport 11, tournament 132), match tolerance 6 h, cutoff window, priorities, cooldowns, budget and floor | `backend/app/services/oddspapi.py`, `backend/app/services/oddspapi_client.py`, `ODDSPAPI_*` in `backend/app/config.py` |
| Ridge and logistic grids | `backend/app/services/margin_features_model.py` |
| Credit floor 25, props markets, window 45 min (manual CLI) | `backend/app/services/odds_snapshot.py` |
| Tick window 30 min, props events 1, lock age 20 min, learn budget 240 s | `backend/app/services/tick.py` |
| Result grace 3 h, lookback 14 days | `backend/app/services/results_sync.py` |

## Next step

Operating all of this day to day: [`OPERATIONS.md`](OPERATIONS.md). Why each choice was made: [`DECISIONS.md`](DECISIONS.md).
