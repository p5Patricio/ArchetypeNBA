# AGENTS.md — ArchetypeNBA

Context for any AI coding agent (or human) picking this project up. **Snapshot date: 2026-11-28.** Numbers marked "as of" decay; re-measure before relying on them. Deep dives live in [`docs/`](docs/README.md); this file is the map and the rulebook.

## 1. TL;DR

| Item | Value |
|------|-------|
| What | Two products in one repo: (a) **ArchetypeNBA analytics platform** (FastAPI + Next.js: archetypes, shot zones, matchups, props, etc.); (b) a **quantitative betting research system** that predicts NBA games, *paper-trades* them (no real money, ever) and is built to **improve itself with evidence**. |
| Goal of (b) | A closed loop: capture odds → predict → paper-bet → settle → measure (CLV = price taken vs the **same book's** closing quote; model skill = Brier vs **Pinnacle's de-vigged close**) → compare candidate models in shadow → promote only when statistics say so. |
| Stack | Python 3.12, FastAPI, SQLModel/SQLAlchemy 2, Alembic, PostgreSQL 18 (tests: in-memory SQLite), NumPy/pandas/scikit-learn, `nba_api`; odds from The Odds API (live), SportsGameOdds (US books, daily) and OddsPapi (timestamped Pinnacle paths of finished games, D-70); Next.js 16 / React 19 / Tailwind 4 frontend. |
| Repo | `github.com/p5Patricio/ArchetypeNBA` (`main` is the only long-lived branch; PRs #1–#19 merged as of this snapshot). |
| Production | Since 2026-12-23 everything runs on **native Windows** on the owner's PC: PostgreSQL 18 on port 5432, the web services on 38920/38921 and seven Task Scheduler tasks in `\ArchetypeNBA\`. See [`docs/WINDOWS.md`](docs/WINDOWS.md). **Never start the WSL copy at the same time**: both would spend the same API quota. The previous setup (2026-10-27 to 2026-12-23) was **WSL2 Ubuntu**: PostgreSQL 18 on port 5433, the web services on 38920/38921 and seven systemd user timers (`nba-tick`, `nba-maintenance`, `nba-injuries`, `nba-lineups`, `nba-backup`, `nba-news`, `nba-rosters`; see §5). **That checkout executes `main`**, so unmerged code must never live there. See [`docs/WSL.md`](docs/WSL.md). |
| State | Pipeline live since the 2026-10-20 opener. As of 2026-11-28 there is still no evidence of edge and the system does not generate profit (see §9). |
| Next task | More *signal*: the ideas still open in [`docs/ROADMAP.md`](docs/ROADMAP.md). A market-anchored model (D-68) and injury reports as a line-move signal (D-74) are tested and rejected: do not repeat them. |

First five commands on a fresh machine (details in [`docs/SETUP.md`](docs/SETUP.md)):

```bash
cd backend && python -m pytest tests -q                   # 1,321 collected, all offline, ~7 min in one process on Windows; split the files over parallel processes for ~2 min
python scripts/run_tick.py --dry-run                      # what the scheduled tick would do (no network, no writes)
python scripts/paper_report.py                            # performance, CLV, model skill, model league
python scripts/model_league.py status                     # champion/challenger table
python -m alembic current                                 # must equal the head (f4b8d2e6a1c9)
```

## 2. Non-negotiable rules

1. **Paper trading only.** Never add code that places real bets, handles money or sportsbook accounts.
2. **Free tiers only.** No paid APIs/services without the user's explicit approval. The Odds API Starter gives 500 credits/month; guard it (`--min-remaining 25`). SportsGameOdds Amateur: 2,500 objects/month (D-63). OddsPapi free: 250 requests/month, only listings billed, budget `ODDSPAPI_MONTHLY_BUDGET=200` counted in `oddspapi_request` (D-70).
3. **Never fabricate data.** Hardcoded "consensus" odds, default `-110` prices, sample injury reports etc. were all removed or must be removed; a missing value stays missing. A fallback that invents data is a bug.
4. **No visible windows from background jobs.** (This applies to production; in WSL systemd runs everything headless.) Scheduled/background Python must run with **`pythonw.exe`** directly. `powershell -WindowStyle Hidden` or `python.exe` flash a console and steal focus (it interrupted the user's meetings and games). Verify with a process watch, not by eye.
5. **Secrets and data stay out of git.** `backend/.env`, database dumps, `logs/`, the Odds API key (httpx INFO logs print it; they are silenced), Telegram/Gemini tokens. Dumps are `*.dump` + `*.manifest.json` and git-ignored.
6. **Tests are offline and deterministic.** No network, no real database, seeded randomness. SQLite in-memory for unit tests.
7. **Production checkout discipline.** The machine that runs the tick executes whatever is checked out in its main working tree. Develop in a separate `git worktree`, merge to `main`, then pull. Schema changes follow the lockstep deploy in §7.
8. **No silent policy/model changes.** Betting policy and model parameter changes are registered as a **new `model_version` row** so every bet stays attributable.
9. **Do not scrape sites whose terms forbid it.** Rejected: ESPN hidden API (Disney ToU), OddsPortal (ToS + Cloudflare). For anything new, read the terms first and ask the user when the terms are ambiguous (see the NBA injury report note in §10).
10. **Ask before irreversible or outward-facing actions** (merge, push, delete, register machine-level tasks, spend API credits beyond the routine tick). The user has given a *standing* authorization to open PRs and merge to `main` for this project's work (2026-10-17, earlier agent session). **Re-confirm it once at the start of your session**: permission is per session and Claude Code's auto-mode classifier blocks "merge without review" otherwise.

## 3. Working agreements with the user

- The user writes Spanish (Mexico, timezone `America/Mexico_City`). **Reply in the user's language; write all artifacts (code, comments, docs, commits, PRs) in English.**
- Short answers by default; one question at a time, then wait; verify technical claims before stating them; disagree with evidence when the user is wrong.
- **Conventional Commits, no AI attribution trailers** (no `Co-Authored-By`, no "generated with" in commits). The user's global config forbids it. PR bodies carry a short "Generated with Claude Code" footer by convention.
- Prefers modern CLI tools (`rg`, `fd`, `bat`, `sd`, `eza`) over `grep/find/cat/sed/ls`; they were not installed on the original PC (Windows), so use the dedicated file tools of your agent environment plus `rg` where available.
- The user does not want to be interrupted by background activity (see rule 4).
- They approve outcomes, not process: report verified results, failures and skipped checks plainly.

## 4. Repository map

```
backend/
  app/
    main.py, config.py, deps.py, models.py, schemas.py      # FastAPI app, Settings, DB session, all SQLModel tables
    api/v1/            # routers (players, props, system, seasons, ...)
    analytics/         # pure math: elo.py, features.py, betting_policy.py, props_engine.py
    services/          # business logic (see §5); tick.py orchestrates the pipeline, dashboard.py builds the read-only summary
    repositories/, etl/
  alembic/versions/    # 001 → ad04e02dc85c → 4125a71b06bf → 9c3e5a7d1f42 → b7d41e9a2c85 → c4e8a1d63f27 → d7a2f5b81c39 → e3f8b1a4c9d2 → f1a9c3d7e5b2 → a2c4e6f8b1d3 → b3d5f7a9c1e4 → c5e7a9b1d3f6 → d6f8b0c2e4a7 → a8c2e4f6b0d1 → e9b1d3f5a7c2 → f3c5e7a9b2d4 (oddspapi tables) → a4d6f8b0c3e5 (injury backfill slots) → c7e9a1b3d5f8 (line_move strategy) → e2a5c9d3f7b1 (clv_line_adjusted_pct) → f4b8d2e6a1c9 (head: clv_line_adjusted_pct stored as a fraction)
  scripts/             # CLIs: run_tick, paper_report, model_league, model_lab, backfill_elo, record_predictions, capture_odds_snapshot, bulk_ingest_nba, fetch_news, snapshot_rosters, ...
  tests/               # pytest suite (offline); tests/synthetic_league.py generates fake leagues
frontend/              # Next.js app: `/` betting dashboard, `/analytics` the old home, AppShell + BranchedMenu shell, Tabler icon registry, D3 chart primitives; npm run dev | build | start | lint | check:icons
scripts/               # WSL ops: start_services_wsl.sh, stop_services_wsl.sh, backup_db_wsl.sh, systemd/ (tick, maintenance, injuries, lineups, backup, news, rosters units), windows/NBAAnalyticsWSL.vbs (logon launcher)
                       # Windows-only (previous setup): register_tick_task.ps1, start_services.ps1, stop_services.ps1, setup_windows_autostart.ps1
odd/tasks/             # one markdown plan per feature (ODD workflow, see §7) — the best history of WHY things are as they are
docs/                  # architecture, quant methodology, operations, setup, DB transfer, decisions, roadmap
logs/                  # git-ignored runtime logs (tick.log rotating 2 MB x3, tick.lock, telegram_status.json)
~/ArchetypeNBA-data/   # OUTSIDE git: raw/<source>/ (historical odds downloads + manifest.json with URL, date, sha256), cache/ (news.json, rosters/YYYY-MM-DD.json), reports/ (backtest outputs)
```

Legacy prototype cleanup (ROADMAP item 10) was executed safely: `api.py`, `nba_data_processor.py`, `nba_player_analyzer.py`, `nba_player_data.py`, `cluster_means_report.xlsx`, root `app/`, and tracked bytecode files were removed from the root and `backend/`. The PDF scouting report logic needed by `report.py` was moved into `backend/app/services/scouting_report/` and verified with offline tests. The three tracked `nba_active_player_stats_*.xlsx` files and `backend/app/etl/pipeline.py` are deliberately retained because `backend/scripts/seed_database.py` and `backend/app/services/data_update.py` actively read them.

## 5. How the quant system works

```
every 15 min (systemd user timer nba-tick.timer, `--mode fast`; runs while the distro is alive, i.e. while the PC is on)
  .venv/bin/python backend/scripts/run_tick.py --mode fast   # on native Windows: Task Scheduler + pythonw.exe
    1 opening   once per LOCAL day: GET /odds (h2h, spreads, totals; 7 books incl. Pinnacle) → odds_history        3 credits
    2 closing   games tipping off within 30 min: GET /odds (+1 props event) → odds_history + closing marker       3–4 credits
    3 results   games started >3 h ago: nba_api PlayerGameLogs → player_game_log → game final → Elo update → settle bets → CLV
    3b oddspapi once per LOCAL day, only with ODDSPAPI_ENABLED=true: list new fixtures (billed) → free Pinnacle paths of
                final games → odds_history (op_pinnacle) + closing_oddspapi for missed closes                         (D-70)
    4 learn     evaluate challengers; weekly candidate proposal (4-minute budget)
    5 record    predictions for the champion AND shadow challengers; paper bets only from the champion; then the
                `line_move` live test (D-71), own transaction and bankroll, once registered
```

`run_tick.py --mode {fast|maintenance|all}` (default `all`) selects the steps. `fast` = opening, closing, results, record (steps 1–3 and 5); `maintenance` = the SportsGameOdds daily capture, OddsPapi and learn (steps 3b, 4 and SGO); `all` = everything. In production `nba-tick.timer` runs `--mode fast` every 15 minutes and `nba-maintenance.timer` runs `--mode maintenance` daily at 06:00 (its own lock file, so the two never block each other). Five more units run alongside it: `nba-injuries.timer` (30 min), `nba-lineups.timer` (10 min), `nba-backup.timer` (daily 03:30), `nba-news.timer` (every 2 h, `scripts/fetch_news.py`) and `nba-rosters.timer` (daily 07:00, `scripts/snapshot_rosters.py`) — see `docs/WSL.md` for the install commands.

Each step is isolated (a failure never blocks `record`); a lock file prevents overlap; the tick is stateless and decides from DB markers (`odds_snapshot_capture`).

| Concern | Where | Key facts |
|---------|-------|-----------|
| Odds capture | `odds_api_service.py`, `odds_ingestion.py`, `odds_snapshot.py` | Per-bookmaker quotes (`odds_history`), `bookmakers=pinnacle,draftkings,fanduel,betmgm,williamhill_us,betrivers,bovada`; rows inserted only when `book_last_update` changes; markers `opening`/`closing`/`closing_props` per game. |
| Champion model | `analytics/elo.py`, `services/elo_service.py` (`EloRatingService`) | 538-style Elo: K=20, home advantage **60** (not 100: walk-forward bias), carryover 0.75 to 1505, MOV exponent 0.8, 28 Elo points per point, margin sigma 14.14. Registered as `model_version` `elo_538` 1.1 (id 1). The unrelated legacy `app.services.elo.EloService` is a different class. |
| Challenger | `analytics/features.py`, `services/margin_features_model.py` | `margin_features`: ridge (margin) + logistic (win) on 12 leak-free features; params are JSON in `model_version.params`; inference is numpy-only. Registered as `lab-20260613-51ff86` (id 2), shadow only. |
| Betting policy | `analytics/betting_policy.py`, `services/prediction_recorder.py`, `services/blend_calibration.py` | Bet only if (p_model − p_fair_Pinnacle) ≥ 2 pp AND EV with blended p′ = 0.5·p_model + 0.5·p_fair ≥ 2% at the best price quoted at Pinnacle's line. Flat 1 u and ¼ Kelly (caps 2%/bet, 10%/day, 4%/game), one bet per strategy/game/market/side, horizon 20 h, quotes ≤ 6 h old, never at/after tip-off. Push is a refund on integer lines. A fifth strategy, `calibrated` (D-67), bets flat 1 u only when the model is within 6 pp of Pinnacle and the EV with a logit blend at a **fitted** model weight `w` (`services/blend_calibration.py`; `w = 0`, i.e. no bets, below 100 calibration games) clears 2%; the four above are the v1 control and must not change. `python scripts/blend_weight.py` prints `w_used`, `w_hat`, n. |
| OddsPapi paths | `services/oddspapi_client.py`, `services/oddspapi.py`, `services/line_movement.py`, `scripts/oddspapi_backfill.py`, `scripts/line_movement_report.py` | Main-line Pinnacle path per finished game, cut at the real tip; `op_pinnacle` is **not** sharp; recovered closes (`closing_oddspapi`) appear only on labelled "incl. recovered" lines of Pinnacle CLV and Brier vs market. Older seasons go to `oddspapi_quote` (no `game` rows). |
| Line-move live test | `services/line_movement.py`, `services/line_move_strategy.py`, `services/line_move_report.py`, `scripts/register_line_move.py` | D-71. The D-68 move ridge bets only at the **bettable instant** (both teams' previous games final + 30 min, a capture at or after it), features as of that instant; offline leak-safe CLV: spreads >= 0.25 +0.39 pts (n 400), totals >= 0.5 +1.07 (n 83), ROI at Pinnacle's price spans zero. Live: `model_version` `line_move` (role `shadow`), strategy `line_move`, one decision per game/market, flat 1 u at the best price at Pinnacle's line; excluded from the aggregate report lines, shown as LIVE TEST. |
| Settlement and CLV | `services/settlement.py`, `results_sync.py` | h2h, spreads and totals. CLV only for games with a `closing` marker, same book/market/side/line; otherwise NULL. |
| Line-adjusted CLV | `services/settlement.py` (`_maybe_fill_line_adjusted_clv`) | `clv_line_adjusted_pct` (migration `e2a5c9d3f7b1`; stored as a decimal fraction like `clv_pct` since `f4b8d2e6a1c9`, which converted the legacy x100 rows on 2026-12-22), spreads/totals only: Pinnacle's de-vigged close translated to the bet line with a Gaussian margin shift (`σ = 14.14`); NULL for h2h and non-Pinnacle books. |
| Evaluation | `services/model_evaluation.py`, `league_report.py`, `paper_report.py` | Paired per-game log loss (primary), Brier, margin NLL, Brier vs Pinnacle's de-vigged close; seeded paired bootstrap. |
| Promotion | `services/model_promotion.py`, `scripts/model_league.py` | Gates in §6. Audit trail in `model_evaluation`. Kill switch `LEARNING_AUTOPROMOTE`. |
| Candidate lab | `services/model_lab.py`, `scripts/model_lab.py` | Time-split: select on seasons [T-9, T-2], hold-out [T-1, T]; Elo random search (40 configs, seed) + `margin_features`; historical gate: hold-out log-loss gain ≥ 0.0005 and materially different. |
| Dashboard summary | `api/v1/dashboard.py`, `services/dashboard.py`, `services/league_cache.py` | Read-only `GET /api/v1/dashboard/summary` with a 60 s process-local cache. Nine sections built independently (`games`, `betting`, `predictions`, `models`, `injuries`, `roster_moves`, `news`, `telegram`, `schedules`); one failing section reports `unavailable`/`error` with a reason and never invents data, and the endpoint never writes. |
| News cache | `services/news.py`, `services/news_providers/{rss,gnews,newsapi}.py`, `scripts/fetch_news.py` | Headline only (title, link, source, date), deduplicated by normalized title/URL into `~/ArchetypeNBA-data/cache/news.json` with per-provider status. RSS and GNews are enabled by configuration; NewsAPI ships disabled (`NEWSAPI_ENABLED=false`). A missing key or feed reports `unavailable`, never invented items. |
| Roster moves | `services/roster_moves.py`, `scripts/snapshot_rosters.py` | Daily `nba_api` `CommonAllPlayers` snapshot into `~/ArchetypeNBA-data/cache/rosters/YYYY-MM-DD.json` (free, keyless, skipped when today's file exists). Diffs of consecutive snapshots yield **derived** team changes; news items matching trade keywords are shown alongside, labelled as derived. |
| Timer and Telegram status | `services/scheduler_status.py`, `services/telegram_service.py` | `systemctl --user show` over the seven units (Task Scheduler on native Windows, `app/windows_tasks.py`) supplies countdowns and last result. Telegram status comes from a shared `logs/telegram_status.json` (owner-only, atomic writes, 10-minute `getMe` cache); the token and chat id are never returned or logged. |

Database (21 model tables + `alembic_version`; PostgreSQL): platform tables (`season`, `team`, `player`, `player_season_stats`, `team_season_stats`, `player_game_log`, `player_shot`, `player_advanced_stats`, `player_similarity`, `player_contract`, `player_matchup_stats`) and quant tables (`sportsbook`, `game`, `odds_history`, `odds_snapshot_capture`, `odds_capture_presence`, `team_elo_rating` (per model), `model_version`, `model_prediction`, `simulated_bet`, `model_evaluation`) plus views `v_closing_odds`, `v_paper_performance`.

## 6. Decisions that shaped the system (why, not just what)

| Decision | Why | Where to read more |
|----------|-----|--------------------|
| Game lines first (h2h/spreads), props later | Cheapest data under a 500-credit quota: one call covers every game | `odd/tasks/season-readiness.md` |
| Pinnacle as the sharp reference, de-vigged | Its close is the best free estimate of the true probability | `docs/QUANT_MODULE.md` |
| Judge by CLV and Brier vs the close, not ROI | ROI needs thousands of bets; CLV/Brier converge faster | `docs/QUANT_MODULE.md` |
| Elo home advantage 60, not 100 | At 100 the home side was overrated 1.2–1.9 points over the last 5 seasons (tuned in-sample on 2021-22..2025-26: reported Brier slightly optimistic) | `odd/tasks/elo-prediction-recorder.md` |
| Policy deliberately "aggressive" on opening week | Elo cannot see offseason moves; more bets = faster verdict on whether the baseline has any edge. Judged by CLV | same |
| Challengers record predictions only | No shadow bets, so bankrolls are never mixed; compare by proper scoring rules | `odd/tasks/model-learning-loop.md` |
| Look budget for promotions | Re-testing a challenger daily promoted equal models ~20% of the time; weekly decision-grade looks at confidence 1 − 0.05/(k·12) gave ~1% (simulated) | same |
| Promotion gates | n ≥ 150 paired games, ≥ 14 days live, 30-day cooldown, one-sided bound > 0 on log-loss gain, margin NLL not worse, market-Brier gap within 0.005; retire if significantly worse (n ≥ 100) or 150 days with n ≥ 300; the last Elo model is protected; the previous champion is judged only on games since its demotion | same |
| Dedicated DB marker table for captures | Inferring "already captured" from `odds_history` re-spent credits when prices did not move | `odd/tasks/season-readiness.md` |
| `pythonw.exe` for scheduled work | Console flash stole focus (rule 4) | PR #16 |
| Worktrees for development | The tick runs the main checkout | §7 |
| nba_api for results (free, keyless) | One call per tick only when games are unresolved | `odd/tasks/elo-prediction-recorder.md` |

Rejected/not done: paid odds feeds (OpticOdds ~$5k/mo), scraping ESPN/OddsPortal, Docker Postgres (port 5432 conflicts with the native instance), shadow bets for challengers, totals/props settlement (not implemented), Excel cleanup.

## 7. Workflow conventions

- **Branches and PRs.** Branch from `origin/main`; Conventional Commits; one PR per cohesive work unit with a *Chain Context* section (position, base, depends on, follow-up, review budget). PRs over 400 changed lines are marked `size:exception` with the reason (tests count). Merge with merge commits (not squash) so stacked history stays clean; each PR is merged to `main` before the next one starts. CI (`.github/workflows/tests.yml`) runs the backend suite and the frontend typecheck, lint, icon check and tests on every PR and push to `main`; run them locally first and say so in the PR.
- **ODD (organic driven development).** For substantial work create `odd/tasks/<feature>.md` *before the first source write* (objective, problem, decisions, constraints, tasks with ids, acceptance criteria, checks, progress, follow-ups, next step) and update it as tasks complete. These files are the project's decision log.
- **Delegation.** Work was done by bounded "writer" agents with a precise brief and verified by a separate read-only "verifier" agent that tried to break the claims (it found real bugs several times: a season-selection regression, challenger failures aborting the champion, repeated-looks inflation, last-Elo-model stall). Keep doing independent verification for anything that touches money-like logic, promotion, or production scheduling.
- **RDD review ritual (`gentle-ai review ...`).** On the original PC the CLI asks for consent per candidate; the user has declined every time. If it appears, relay the consent envelope to the user verbatim and never answer for them.
- **Worktree development.** `git worktree add ../ArchetypeNBA-worktrees/<name> -b <branch> origin/main`. Run Python from the worktree's `backend/`; check `python -c "import app; print(app.__file__)"` resolves inside it. `backend/.env` is only in the main checkout; reading real data from a worktree needs the URL passed deliberately.
- **Lockstep schema deploy** (production PC): `pg_dump` the affected tables (or use `scripts/db_transfer.py export`) → pause the tick (`systemctl --user stop nba-tick.timer`; native Windows: `Disable-ScheduledTask NBA-Odds-Tick`) → merge → `git pull` → `alembic upgrade head` → confirm `alembic current` prints the head → reinstall any changed `scripts/systemd/` units (`cp` into `~/.config/systemd/user/`, `daemon-reload`, `enable --now`) → `git push` → dry runs (`run_tick.py --dry-run`, `paper_report.py`) → resume the tick (`systemctl --user start nba-tick.timer`) → one real tick. New code cannot read an un-migrated schema and old code fails in its Elo write path after the migration.
- **Memory.** The original agent used Engram (local SQLite memory). It does **not** travel with the repo. Everything essential is in this file, `docs/` and `odd/tasks/`. A JSON export of the original memories may be handed over separately (`engram import <file>`).

## 8. Gotchas (each one cost time)

- `backend/app/config.py` loads `backend/.env` with `override=True`: exporting `DATABASE_URL` in the shell does **not** redirect Alembic or the app. Tests/experiments that must not hit the real DB need an explicit guard.
- The real DB is the **Windows PostgreSQL 18 server on port 5432** since 2026-12-23: confirm that `select version()` says `windows` before any write or `--replace`. The WSL cluster on port 5433 is a frozen copy from the cutover. Previous setup, for reference: a native PostgreSQL 18 cluster inside WSL on port 5433 (role `nba`, DB `nba_platform`, URL in the repo-root `.env`). WSL uses mirrored networking, so `localhost:5432` would reach a Windows server if one exists: always confirm `select version()` says `linux` before any write or `--replace`. Daily backups: `nba-backup.timer` -> `~/ArchetypeNBA-backups`. On the original Windows PC it was a native 18.4 on 5432 (user `postgres`). `backend/docker-compose.yml` exists but is unused; its container conflicts with the native port.
- `Season.id` is not chronological (2023-24 is id 1). Order by `season_label`. A 2026-27 season row exists (inactive) so upcoming games resolve a season; `/api/v1/seasons` hides non-active seasons without player stats; never flip `is_active` casually (it drives the frontend default).
- The `team` table has junk non-NBA rows (EST, WST, MAC, ...), historical abbreviations (NJN→BKN, NOH/NOK→NOP, SEA→OKC) and `full_name == abbreviation` rows. Elo only counts NBA game types `2,4,5,6` (3rd char of `game_id`): preseason `1` and all-star `3` are excluded; 12 neutral-site Cup/international games with two away rows are skipped.
- Player names from the odds feed carry diacritics; matching normalizes both sides (`normalize_player_key`).
- `odds_history` uniqueness uses `NULLS NOT DISTINCT` (PostgreSQL 15+); SQLite in tests emulates it in Python. `price_decimal`, `fair_decimal`, `clv_pct` are generated columns; `closing_price` must be positive.
- Closing-line caveats: a book that dropped a market looks like "unchanged", so a stale quote can pass as the close; CLV coverage is low because books move lines (35% of bets as of 2026-10-26); 13 of 43 tipped-off games had no closing capture because the PC was off. Only Pinnacle's close can be recovered (OddsPapi, `closing_oddspapi`, D-70); the other books' closes are lost.
- The tick decides "today" with the **machine's local timezone** (opening once per local day, daily caps). Keep `America/Mexico_City` or accept the shift.
- WSL specifics (mirrored networking, ports, bare-`pytest` hang, CORS origins, frontend API base baked at build time) are in [`docs/WSL.md`](docs/WSL.md) section 4.
- Git on Windows prints LF→CRLF warnings (`core.autocrlf=true`); they are noise.
- `nba_api` can be slow or block datacenter IPs; calls use 30–45 s timeouts. An empty `season_type` returns all game types in a window.
- `scripts/start_services_wsl.sh` (WSL) and `scripts/start_services.ps1` (Windows) start the backend on **38921** and the frontend on **38920** (not 8000/3000). The backend process must be restarted to pick up code changes.
- **Historical odds data lives outside the repo** in `~/ArchetypeNBA-data/raw/` (`sbro/` 16 season pages, `kaggle_cviaxmiwnptr/` CC0 CSV; each folder has a `manifest.json`). Treat the files as untrusted data (parse with `python -I`, never execute), never commit or redistribute them (SBRO's terms forbid reproduction without consent). `scripts/import_historical_lines.py` loads them into `historical_game_line`; `scripts/historical_backtest.py` reads them directly and is read-only (D-68, `docs/QUANT_MODULE.md` section 14).
- **Line-move leak (D-71)**: any model feature that uses a team's previous game (Elo, form, rolling totals, even the league's season-to-date totals mean) is unknown at Pinnacle's opener whenever that game ends after it (~22 h before tip is typical). Evaluate and bet only at the bettable instant (`line_movement.readiness_times` / `entry_quote` / `features_as_of`); the live recorder requires a capture at or after it.
- **OddsPapi (D-70)**: `participant1` is the home team; a historical-odds path mixes pre-match and in-play quotes (always cut at `close_cutoff`); every alternative line is its own market id (`app/data/oddspapi_nba_markets.json`); prices are decimal. Only listing/catalogue endpoints are billed (`/v4/historical-odds` and `/v4/account` are free, verified 2026-11-07) and there are no quota headers: `/v4/account` is the only read-out. Pre-match history starts about February 2026. A path with DraftKings and FanDuel is ~164 MB (Pinnacle alone 2.5-8 MB). The key is a query parameter: never log a URL. The tick step runs once per local day: any `oddspapi_request` row of the day closes the gate.
- **Fabrication fixed (branch `fix/audit-2026-11-28`, `odd/tasks/audit-fixes-2026-11-28.md`)**: `services/injury_scraper.py` now reads the latest stored `injury_report_snapshot` (< 36 h; older → `available=False` with reason `stale`, no snapshot → truthful unavailable, never invents) and `load_baselines_from_db` (now `services/player_baselines.py::load_player_baselines`) queries the platform DB and returns `[]` on failure (no static star baselines). The same branch removes the lineup LeBron preset fallback (`services/lineup.py`), the randomized `hash()` ETL ids (`etl/pipeline.py`), frontend placeholder data (`frontend/src/lib/api/`) and the hardcoded star baselines.
- **Props quota guard (fixed 2026-11-12, Mejora 1)**: `POST /api/v1/props/run-analysis` and `GET /api/v1/props/today?refresh=true` now use `PROPS_MIN_REMAINING = 35` (a floor more conservative than the tick's `--min-remaining 25`; props cost 2 events × 3 markets) and return HTTP 429 on `InsufficientQuotaError`; the cached slate reports its freshness (`stale`, `age_seconds`). **Remaining**: these routes still have no auth or throttling, so any caller can spend the quota down to the floor.
- **Dashboard caches live outside git (2026-11-28)**: `/` is the betting dashboard backed by the read-only `GET /api/v1/dashboard/summary` (60 s process-local cache, nine independent sections). News and roster data come from `~/ArchetypeNBA-data/cache/news.json` (headline-only items plus per-provider status) and `cache/rosters/YYYY-MM-DD.json` (one `nba_api` `CommonAllPlayers` snapshot per local day). A missing cache is reported as `unavailable`, never as empty or invented content; recreate it with `python backend/scripts/fetch_news.py` or `python backend/scripts/snapshot_rosters.py` (`--dry-run` previews without network or writes).
- **News sources and their terms (2026-11-28, S9)**: RSS/Atom feeds are publisher-approved headline-only sources (`NEWS_RSS_FEEDS`, comma-separated; defaults: The Guardian NBA, Yahoo Sports NBA and RotoWire NBA, whose terms allow personal non-commercial RSS readers with attribution and a link back (checked 2026-11-28; rejected: NBC Sports and Sporting News forbid automated access, CBS and RealGM ambiguous, ESPN and NBA.com per rule 9); no article bodies are fetched or stored; responses are capped at 2 MB, 10 s timeout, HTTP(S)-only redirects, HTML stripped from untrusted titles). The GNews free plan is **non-commercial** (100 requests/day, 12 h delay; two queries per refresh). NewsAPI's Developer plan says it is "for development and testing in a development environment only" and "cannot be used in a staging or production environment (including internally)", so `NEWSAPI_ENABLED=false` and the provider reports `disabled` — do not flip it without new terms. Adding a feed means reading the publisher's terms first (rule 9).
- **Roster moves are derived, not official**: there is no free transactions feed (research 2026-11-28). `services/roster_moves.py` diffs two consecutive daily snapshots and reports team changes plus news headlines matching `trade`, `traded`, `waived`, `signs`; the dashboard labels them as detected/derived. A player who appears or disappears between snapshots is not evidence of a trade, and fewer than two snapshots yields `unavailable`.
- **Telegram status never exposes secrets**: `services/telegram_service.py` keeps send history and a `getMe` reachability result in `logs/telegram_status.json` (mode 0600, `fcntl` lock or `msvcrt` on Windows, atomic replace, credential **fingerprint** hash only). `getMe` runs at most once per 10 minutes across processes, errors are logged by class name only, and `httpx` INFO logging is silenced because the bot token travels in the URL. An unconfigured service returns a blank status instead of stale history.
- **Frontend icon policy**: every icon comes from `frontend/src/components/icons/registry.ts` (107 semantic names, Tabler only; the Telegram mark is the svgl SVG in `TelegramIcon.tsx`). `npm run check:icons` fails on any `lucide-react`/`@radix-ui/react-icons` import, any direct `@tabler/icons-react` import outside the registry, or two names mapping to the same component. Add a new icon by name there, never inline.
- **UI/UX review skill (`.claude/skills/ui-ux-pro-max`, upstream `nextlevelbuilder/ui-ux-pro-max-skill` pinned at `8dcc92c`, MIT, added 2026-11-30)**: use it as a **quality reviewer** for every visual change before deploying: `references/pro-rules.md` (pre-delivery checklist) and `references/quick-reference.md` (141 UX rules: accessibility, touch targets, CLS, motion, forms, navigation, charts). Its **design suggestions never override project decisions**: icons stay Tabler through `frontend/src/components/icons/registry.ts` (ignore its Phosphor `icons` domain), charts stay the Rosen/D3 primitives in `components/charts`, components stay reactbits + `components/ui`, and the established visual direction (dark-first tokens in `globals.css`, Antigravity background, MagicBento "quiet") is not replaced by its style/palette/font recommendations (e.g. glassmorphism). Its `scripts/search.py` is stdlib-only and offline, but running it needs the owner to allow it in the agent permissions; the markdown references and `data/*.csv` can be read without running anything. Only this one skill from the repo is installed; `.gitignore` tracks `.claude/skills/` while the rest of `.claude/` stays ignored.
- **Hardcoded interpreter paths**: `scripts/run_backend.bat` and `scripts/run_pipeline.bat` contain this PC's Python path. `scripts/register_tick_task.ps1` now discovers Python (`-PythonExe`, `backend/.venv`, `run_pipeline.bat` if the path exists, then PATH), but the `.bat` files still need editing on a new machine.
- **Dependencies**: the code uses psycopg 3 (`postgresql+psycopg://`); `requirements.txt`/`pyproject.toml` were fixed to list `psycopg[binary]` (earlier they listed only `psycopg2-binary`, which would break a clean install). Every dependency is capped below its next major version; raise a cap only after the suite passes with it.
- **Layering is tested**: `tests/test_architecture.py` fails on any import cycle (lazy imports included), on `analytics/` importing services, models or the database, and on repositories importing services.
- **Credit budget (D-72)**: scheduled closings keep 3 credits for every opening left in the month and props also need the month to be on pace (`services/credit_budget.py`), so a skipped closing late in the month is the budget working, not a failure.
- **Stored probabilities**: `model_prediction.fair_decimal` is generated as `1 / model_prob` in `NUMERIC(8,4)`; a probability of 0.0001 overflows it and aborts the transaction (24 ticks lost on 2026-12-16). Always store through `analytics/stored_probability.py`.
- **Known model quirk, left alone on purpose (rule 8)**: `EloInjuryFamily.get_player_impact` picks the previous season by `season_id`, which is not chronological. Fixing it changes the model, so it needs a new `model_version`.
- **Feature sets are frozen per model**: `MarginFeaturesModel` raises if the stored `feature_names` differ from the code's `FEATURE_NAMES`, so adding features in place would make challenger id 2 unloadable. Version the feature set in code (keep the old list loadable) before adding any.
- **NBA injury report PDFs changed format twice** (D-69): a 2018-19 nine-column layout, a 2019-20..2022-23 seven-column layout and, from the 2023 playoffs, the same columns emitted bottom-up by `pypdf`. Three transition layouts (2019-11-15..12-17, with Previous Status / Previous Reason columns) sit between the first two and are parsed by column position. `parse_injury_report` detects the layout from the header and raises `InjuryReportLayoutError` (with `.header`) on anything else; check `Parse failures` after any backfill chunk. Backfill outcomes per slot live in `injury_backfill_slot`: missing and parse-failed slots are skipped on resume unless `--retry-missing` / `--retry-failed` / `--reparse-failed-only`. Hourly file names (`_05PM.pdf`, through 2025-12-21) are the **5:30 PM** report: trust the PDF title time, not the file name. Past-season index pages on official.nba.com redirect to the current one. For model features use only reports strictly before the game's tip (`latest_snapshot_before_tipoff`, `injury_entry_tipoff_utc`); report game times have no AM/PM (`01:00 (ET)` is a 1 PM matinee).
- **Retained legacy data and ETL**: The three tracked `nba_active_player_stats_*.xlsx` files and `backend/app/etl/pipeline.py` are deliberately retained because `backend/scripts/seed_database.py` and `backend/app/services/data_update.py` actively read them. Dead prototype files (`api.py`, `nba_data_processor.py`, `nba_player_analyzer.py`, `nba_player_data.py`, `cluster_means_report.xlsx`) were removed under ROADMAP item 10, and report generation logic was moved to `backend/app/services/scouting_report/`.
- **Deploy discipline incident (2026-11-12 → 11-28)**: Mejora 1 (`feat/clv-line-adjusted-api-guard`) and Mejora 3 (`feat/tick-segregation-shrinkage`) were merged into the local `main` checkout but (a) `alembic upgrade head` was never run, so the tick's `settle` and `clv` stages failed with `UndefinedColumn` for 16 days and `paper_report.py` crashed; (b) the new systemd units were never installed; (c) the merges were never pushed to `origin`. Rule: after merging anything to `main` on the production PC, run the full lockstep deploy of §7 — `alembic current` must equal the head, reinstall any changed `scripts/systemd/` units, and `git push` — not just `git pull`.

- **Results finalization stall (2026-11-28 → 12-22)**: `log_lineups.py` pre-sets `game.nba_game_id`, and `results_sync.py` treated those ids as already `taken`, so games whose player logs were stored never finalized (137 games, ~440 bets unsettled, Elo frozen). Fixed in `fix/results-finalization-stall`: games finalize from stored `player_game_log` rows, linked matches keep the date tolerance (a postponed game replayed weeks later never inherits the replay score), only game types 2/4/5/6 finalize, and the Elo catch-up count matches `EloRatingService.load_games`. The first tick after deploy finalized 136 games and settled 442 bets. Watch `results: 0 game(s) finalized` for days while games are being played: it is a stall, not a quiet day.

## 9. State of the system (as of 2026-12-23)

| Metric | Value |
|--------|-------|
| Tests | 1,321 collected in `backend/tests`, all offline and deterministic; 11 vitest tests, typecheck, lint and icon check in `frontend/` |
| Database | PostgreSQL 18, 412 MB, Alembic head `f4b8d2e6a1c9` (upgraded 2026-12-22); 23 seasons of game logs (2003-04..2025-26) |
| Capture | 72 Odds API credits left on 2026-12-23 (about 20 a day before the monthly budget, D-72); the quota resets on the 1st |
| Paper trading (2026-10-20 → 12-23) | flat 312 bets, P/L −20.66 u, ROI −7.2%; `kelly_fractional` 270 bets −37.10 u (−13.3%); `kelly_shrunk` 257 bets −7.69 u (−3.0%); `market_edge` 112 bets +1.19 u; `line_move` LIVE TEST 58 bets +9.34 u, points CLV +0.10 (CI spans zero); `calibrated` 0 bets (`w = 0`) |
| CLV | Pinnacle-referenced per-game CLV: 140 games mean −0.53%, SE 0.81% (not significant); 227 bets placed in the closing tick have no CLV and are reported apart (D-73) |
| Skill vs market | champion `elo_538` 1.1 Brier 0.2266 vs Pinnacle close 0.2042 over 317 games: the market is better |
| League | no promotion; the best challenger is `elo_injury`, gain +0.0121, CI [−0.0022, +0.0272] |
| Open edges | props bets are not settled; `GET /paper/summary` takes several seconds (it audits every stored prop quote) |

Honest expectation, now with data: no evidence of edge, and the system does not generate profit. The same-book CLV and the Pinnacle-referenced CLV both say the baseline does not beat the market; real progress needs new *signal* (injuries/lineups already added, totals/props models, better priors), not more hyperparameter search.

**Audit backlog**: done in `odd/tasks/review-improvements.md` (cycles, layer leaks, dead code, `api.ts`). Left whole on purpose: `backend/app/models.py` (one file keeps the relationships and Alembic metadata together) and `backend/app/services/injury_report_service.py` (one cohesive pipeline; split it when it next needs a real change).

## 10. Injuries and lineups as a model signal (shipped)

The signal shipped (WP-M): `elo_injury` runs as a shadow challenger, and the fabricated scraper is gone (see §8). This section keeps the historical evidence the original work relied on.

Verified 2026-10-26:

- The fabricated injury scraper was removed in branch `fix/audit-2026-11-28`: `services/injury_scraper.py` no longer targets the stale `2024-25-season` HTML page or returns invented injuries — it reads the latest stored `injury_report_snapshot` (< 36 h, else `available=False` with reason `stale`) and `analytics/props_engine.py::load_baselines_from_db` queries the platform DB and returns `[]` on failure.
- The official report exists as PDFs at `https://ak-static.cms.nba.com/referee/injury/Injury-Report_YYYY-MM-DD_HH_MMAM|PM.pdf` (Eastern time), published roughly every 15 minutes (page: `https://official.nba.com/nba-injury-report-2026-27-season/`), with an hourly naming variant (`Injury-Report_YYYY-MM-DD_HHAM|PM.pdf`, holding the HH:30 report) from `2018-12-17` through `2025-12-21`. Teams must submit statuses by 5 pm local the day before and update on game day. Live fetching runs via `scripts/fetch_injuries.py` (D-62), and chunked historical backfill is implemented in `scripts/backfill_injuries.py` (D-69, `--max-requests 300`, `--delay 4`, pending owner go-ahead to run at scale).
- **Terms**: the page footer states NBA.com content may not be duplicated, redistributed or manipulated. Low-frequency personal use for research is a gray area: **ask the user before adding automated downloads**, keep requests rare (a few per day, honest User-Agent), do not redistribute the PDFs or the derived raw data.
- Lineups/starters: unverified. Candidates to evaluate: `nba_api` live/box score endpoints (starting five appear shortly before tip-off). Expect a short window before the tick's 30-minute closing window.

Modelling caveats the next agent must handle:

1. **Train/serve skew.** History can be reconstructed from `player_game_log` (who actually played/DNP, minutes), which is *post-game* knowledge; at serving time only the pre-game *status* (Out/Doubtful/Questionable/Probable) exists. Train on features that exist at prediction time, e.g. availability probability by status, or the star-minutes-lost proxy, and verify historical PDFs if obtainable.
2. **Leakage.** Every feature must be computable strictly before tip-off; use the same builder for training and prediction (`FeatureState` pattern in `analytics/features.py`).
3. **Evaluation.** First make the feature set versionable in code (see §8, "Feature sets are frozen per model"), then register the new set as a *new `margin_features` version*, run `scripts/model_lab.py` for the historical gate, and let it run in shadow; promotion is decided by `learn`, not by hand. Expect the historical gain to be small: a +0.0026 gain needs thousands of paired games to be detectable.
4. Keep tests offline: store a few real PDFs/text fixtures, never fetch in tests.

Other backlog (see [`docs/ROADMAP.md`](docs/ROADMAP.md)): totals and props models through the same registry and settling props bets.

## 11. Moving to a new PC (checklist)

1. Old PC: pause the tick (`systemctl --user stop nba-tick.timer` in WSL, `Disable-ScheduledTask NBA-Odds-Tick` on Windows), run `python backend/scripts/db_transfer.py export`, verify, copy the `.dump` + `.manifest.json` and `backend/.env` through a secure channel (never git/chat).
2. New PC: install the same PostgreSQL major (18), clone the repo, create the venv, `pip install -r backend/requirements.txt`, `python backend/scripts/db_transfer.py import ...`, set `backend/.env`, run tests, `paper_report.py`.
3. Register the tick on the new PC (WSL/Linux: `scripts/systemd/` units, see `docs/WSL.md`; Windows: `scripts/register_tick_task.ps1`; macOS: launchd in `docs/DB_TRANSFER.md`) and **unregister it on the old PC** (`scripts/register_tick_task.ps1 -Unregister`): two machines capturing would double-spend the same API quota and fork the data.

Full runbook: [`docs/DB_TRANSFER.md`](docs/DB_TRANSFER.md), [`docs/SETUP.md`](docs/SETUP.md).

## 12. Index

[`docs/README.md`](docs/README.md) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/QUANT_MODULE.md`](docs/QUANT_MODULE.md) · [`docs/OPERATIONS.md`](docs/OPERATIONS.md) · [`docs/SETUP.md`](docs/SETUP.md) · [`docs/DB_TRANSFER.md`](docs/DB_TRANSFER.md) · [`docs/DECISIONS.md`](docs/DECISIONS.md) · [`docs/ROADMAP.md`](docs/ROADMAP.md) · [`odd/tasks/`](odd/tasks/) (feature plans, newest = `dashboard-redesign.md`).
