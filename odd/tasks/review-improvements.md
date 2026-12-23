# Feature: review-improvements

Objective: act on the 2026-12-23 project review: remove the failures that cost data, make measurement and quota honest, and pay down the structural debt.
Branch: `feat/review-improvements` (base `main` at eac1f3e). Delivery: `ask-on-risk`, one work-unit commit per task. Runner: `python -m pytest tests -q` from `backend/`; `npm test`, `npx tsc --noEmit`, `npm run lint` from `frontend/`.

## Specs

- S1 A props shadow row can never overflow `model_prediction.fair_decimal` (`Numeric(8,4)`), and a props shadow failure never discards the champion's predictions or bets.
- S2 `test_league_api` does not depend on the real clock; CI is green.
- S3 Bets placed at or after their game's closing capture ("227 bets") are reported on their own line, separate from CLV. No policy change (rule 8).
- S4 The Odds API credits last until the monthly reset: future daily openings are reserved, closings spend only what is left, props only when the month is on pace.
- S5 New signal, not more Elo tuning. The market-anchored model suggested in the review was already tested and lost (D-68, `mkt_offset*`), so it is NOT repeated. Test instead whether official injury reports known at the bettable instant predict Pinnacle's line move. Evaluation only: nothing is registered or bet.
- S6 Structural debt: both import cycles, both layering leaks, test-only services, unused setting, `frontend/src/lib/api.ts` split, frontend tests, bounded dependencies.
- S7 `AGENTS.md`, `ROADMAP.md`, `OPERATIONS.md`, `DECISIONS.md` and `QUANT_MODULE.md` match the code and the 2026-12-23 numbers.

Constraints: paper trading only, free tiers only, no schema change, no betting-policy change, tests offline, production checkout untouched until the owner approves the merge.

## Tasks

- [x] T1 S1 props shadow overflow and isolation - inline - e2c3211
- [x] T2 S2 clock-independent league test - inline - 926dde5
- [x] T3 S3 late-bet reporting - inline - 04bfeb4
- [x] T4 S4 credit budget (also breaks the `odds_api_service` cycle) - inline - c67ee2e
- [x] T5 S5 injury report vs line move evaluation - inline - 7d4a7a9
- [x] T6 S6 backend structure - inline - 624f4a3, 3004a98
- [x] T7 S6 frontend split and tests - inline - fe0a061
- [x] T8 S6 S7 dependencies and docs - inline - 21244d8 and the docs commit
- [x] T9 full verification, independent check of T1 and T4

## Log

- L1 (2026-12-23) User request, verbatim: "Muy bien quiero que hagas un plan para todo lo que mejorarias y lo ejecutes, hazlo como mejor que parezca". It follows a review whose six recommendations were: the props overflow, the red CI, bets without measurable CLV, the credit budget, more signal instead of Elo tuning, and technical debt.
- L2 (2026-12-23) Root cause of S1: `prob_over/under` are clamped to 0.0001 and `fair_decimal = 1 / model_prob` needs `< 10^4`; 24 consecutive ticks lost their `record` step on 2026-12-16 (12:15 to 18:00).
- L3 (2026-12-23) T1 RED: `NUMERIC(8,4)` test and shadow-failure test failed before the fix. T3 on real data: 227 late bets, +3.56% entry edge over 104 games, CLV numbers unchanged. T4 on real data: closing floor 49, props floor 148 with 72 credits left.
- L4 (2026-12-23) T5: known at the entry -0.005 (CI spans 0, n 314), news after it +0.034 (CI above 0), after its report -0.001 (CI spans 0). Nothing registered.
- L5 (2026-12-23) Added while working, same surfaces: the props page paid for a slate and kept 8 hardcoded stars; cost-bearing routes accepted requests from any website; `check:icons` crashed on Windows; `/week` was not a betting route; 3 npm advisories.
- L6 (2026-12-23) Risk: T1 item 1 (stored predictions), T4 item 5 (scheduled job). Differential check against production: `/teams/LAL/elo` identical, `/league` identical except timestamps.
- L7 (2026-12-23) Independent verifier: S1 and S3 hold. Real gaps, all fixed with tests: on-demand props ignored the opening reserve; props were refused on the local evening before the 1st; a NaN baseline rolled back every props shadow; a page on another local port or a rebound host passed the guard. The dashboard summary no longer runs the shadow audits it never showed (15 s cold in production).
