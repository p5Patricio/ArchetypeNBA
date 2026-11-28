# Mejora 3: Tick Segregation + Bayesian Shrinkage

**Branch**: `feat/tick-segregation-shrinkage`
**Worktree**: `../ArchetypeNBA-worktrees/feat-tick-and-shrinkage`
**Origin**: Dictamen Argon #82 (`archetype-nba/argon-roadmap` en Engram)
**Delivery**: single-pr | **Test runner**: `cd backend && python -m pytest tests -q`

## Objective

Resolve two high-impact risks identified in the architectural audit:
1. **Tick starvation**: 6 sequential steps in `tick.py` (opening, closing, results, oddspapi, learn, record) can exceed the 15-minute interval when heavy steps (oddspapi 2.5-8 MB downloads, learn 4-min bootstrap) hold `tick.lock`, causing loss of the critical 30-minute pre-tipoff `closing` window.
2. **Blend calibration overfitting**: `fit_blend_weight` estimates the logit blend weight `w` by MLE at n=100 games, but with small samples the standard error of log-loss difference (~0.015-0.025) exceeds the expected edge over Pinnacle, producing unstable weights.

## Specs

**S1**: `run_tick.py` accepts `--mode` with choices `fast | maintenance | all` (default `all` for backwards compatibility).
**S2**: `--mode fast` runs only `opening`, `closing`, `results`, `record` (target <45s execution).
**S3**: `--mode maintenance` runs only `sgo`, `oddspapi`, `learn` (daily at 06:00 local, can take 5-10 min).
**S4**: `--mode all` preserves current behavior (all steps in sequence).
**S5**: `--skip` flag remains orthogonal to `--mode` (both can combine).
**S6**: `nba-tick.service` ExecStart uses `--mode fast`.
**S7**: New `nba-maintenance.service` + `nba-maintenance.timer` (OnCalendar `*-*-* 06:00:00`).
**S8**: `fit_blend_weight` applies shrinkage: `w_used = max(0, (n / (n + κ)) * w_hat_MLE)` with κ=300.
**S9**: `w_hat` (raw MLE) remains available for diagnostics; `w_used` is the shrunken value used in `logit_blend`.
**S10**: `fit_blend_weight` signature unchanged: `(p_models, p_fairs, outcomes) -> (w_used, w_hat, n)`.
**S11**: Existing tests continue to pass; new tests cover shrinkage formula and mode segregation.

## Tasks

| ID | Spec | Route | Status | Commit |
|----|------|-------|--------|--------|
| T1 | S1-S7 | delegated (Agent 1 + orchestrator) | done | `62ce6bc` |
| T2 | S8-S10 | already implemented (κ=200) | done | `62ce6bc` (tests added) |
| T3 | S11 | delegated (Agent 3) | done | `62ce6bc` |

## Log

**L1** (2026-11-12): User requested implementation of Mejora 3 from Argon roadmap (#82) using isolated worktree + agent team.
**L2** (2026-11-12): Worktree created at `../ArchetypeNBA-worktrees/feat-tick-and-shrinkage`, branch `feat/tick-segregation-shrinkage` from `origin/main` at commit `9512ed7`.
**L3** (2026-11-12): Agent 1 (CLI segregation) and Agent 2 (Bayesian shrinkage) launched in background with disjoint edit surfaces.
**L4** (2026-11-12): Both agents reported read-only (`@agy-argon-architect` restricted to `steps: 1`). Agent 1 had actually written changes to worktree before reporting; Agent 2 reported blueprint only.
**L5** (2026-11-12): Orchestrator applied shrinkage changes manually. User decided to keep κ=200 (status quo) instead of changing to κ=300 as Argon proposed.
**L6** (2026-11-12): Orchestrator added separate maintenance lock path (`tick-maintenance.lock`) and wired `mode=args.mode` through `run_tick.py` → `run_tick()`.
**L7** (2026-11-12): Agent 3 (`qa-tester`) created 27 new tests in `test_tick_modes.py`. All 1157 tests pass.
**L8** (2026-11-12): Committed as `62ce6bc` on `feat/tick-segregation-shrinkage`. 6 files changed, 485 insertions, 14 deletions.
