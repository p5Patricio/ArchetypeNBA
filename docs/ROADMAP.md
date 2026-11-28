# Roadmap

What to build next and why, in priority order. Each item states the reason, how to know it is done, what can go wrong and the first concrete step. Item 1 is the next task for any agent picking the project up. Sizes (S, M, L) are rough judgments, not estimates from the plans. State as of 2026-10-26; the rules in [`AGENTS.md`](../AGENTS.md) (paper trading only, free tiers only, no fabricated data, ask before outward-facing actions) apply to every item.

## Quick path

1. Take item 1 unless the user says otherwise.
2. Items 5, 7 and 9 are small and independent; they are good warm-ups or parallel work.
3. Before starting anything, create `odd/tasks/<feature>.md` ([`odd/README.md`](../odd/README.md)) and work in a worktree ([`OPERATIONS.md`](OPERATIONS.md), section 4).

## Backlog at a glance

| # | Item | Size | Why now |
|---|------|------|---------|
| 1 | Injuries and lineups as a model signal (done: schema c5e7a9b1d3f6, layout-mode PDF parser, idempotent storage, lineup snapshots, props integration, fetch script and timer; WP-M: elo_injury challenger model with availability adjustment, walk-forward evaluation, and auditable registration) | L | The one thing the baseline cannot see and the market can |
| 2 | Totals (done: grading, CLV and market-edge paper bets; props models deferred) | L | The data is already captured and paid for |
| 3 | Frontend model-league page (done: `GET /api/v1/league` with a 5-minute cache and the `/league` page; the dashboard home summarizes it) | M | The league is invisible outside a terminal |
| 4 | Promotion notifications (done) | S | A champion change should not go unnoticed |
| 5 | Shutdown endpoint CSRF and origin hardening (done) | S | An unauthenticated endpoint can stop the services |
| 6 | Closing-quote presence record (done) | M | Stale closes bias CLV |
| 7 | Postponed-game polling (done) | S | Wasted calls and noise for up to 14 days |
| 8 | Second odds feed (built, disabled until key exists, parser validated against documentation examples; still not against a live response) | M | Redundancy and more props; no sharp book |
| 9 | CI that runs the test suite (done) | S | No automated check exists |
| 10 | Legacy cleanup (done) | M | Dead code and confusing duplicates |
| 11 | Fix `props_engine.load_baselines_from_db` (done) | S | It reads a SQLite file that does not exist |
| 12 | Weekly view: predictions, injuries and candidate paper bets for next 7-14 days (done) | M | Visibility over upcoming week games, model edges and injury context |
| 13 | Architectural audit backlog (lazy-import cycles, layering leaks, god files, unused/dead code — branch `fix/audit-2026-11-28`) | M | Structural debt found by the 2026-11-28 audit; no behaviour change |
| 14 | Betting dashboard home and premium UI (done 2026-11-28, branch `feat/dashboard-redesign`) | L | The quant system was invisible in the browser; `/` now summarizes it |

Small fixes found while writing these docs are listed at the end ([hygiene](#hygiene-fixes)).

## 1. Injuries and lineups as a model signal

**Why.** Elo does not know who is playing. Injury status is the most important public information the market prices and the model ignores, and the likeliest source of real skill gains: the model-league arithmetic ([`QUANT_MODULE.md`](QUANT_MODULE.md), section 13) says more hyperparameter search cannot be detected in months. It also fixes a rule violation: today the injury code invents data.

**What was verified (2026-10-26).**

| Fact | Status |
|------|--------|
| `backend/app/services/injury_scraper.py` targets `https://official.nba.com/nba-injury-report-2024-25-season/` (a stale season URL) and parses a 6-column HTML table with a regex | Confirmed in the code on 2026-10-26 |
| The real page is a list of links to PDFs, so the regex never matches and `fetch_injury_report()` always returns `_get_fallback_sample_report()`: **invented injuries** (named players with invented statuses) that feed the Gemini layer in `props.py` and `daily_runner.py` | Fallback and call sites confirmed in the code; the page layout is the previous agent's finding |
| The official report is published as PDFs at `https://ak-static.cms.nba.com/referee/injury/Injury-Report_YYYY-MM-DD_HH_MMAM\|PM.pdf` (Eastern time), roughly every 15 minutes; the page is `https://official.nba.com/nba-injury-report-2026-27-season/`. Teams must submit statuses by 5 pm local the day before and update on game day. 2025-26 PDFs are reachable at the same path; how far back it goes is unknown | Previous agent's finding; **not re-verified here** (no network access in this task) |
| The page footer says NBA.com content may not be duplicated, redistributed or manipulated | Previous agent's finding. Low-frequency personal research use is a gray area |
| The scraper sends a browser-like `User-Agent`, not an honest one | Confirmed in the code |
| Lineups and starters | Unverified. Candidate: `nba_api` live or box-score endpoints (starting five appear shortly before tip-off); expect a short window before the tick's 30-minute closing window |

**Cautions the implementer must handle.**

1. **Train/serve skew.** History can be rebuilt from `player_game_log` (who played, minutes), which is post-game knowledge; at serving time only the pre-game status (Out, Doubtful, Questionable, Probable) exists. Train on features that exist at prediction time, such as an availability probability by status or a star-minutes-lost proxy, and verify with historical PDFs if obtainable.
2. **Leakage.** Every feature must be computable strictly before tip-off; use the same builder for training and prediction (the `FeatureState` pattern in `analytics/features.py`).
3. **Evaluation.** Run `scripts/model_lab.py` for the historical gate, then let the model run in shadow; promotion is decided by the `learn` step, not by hand.
4. **Tests stay offline.** Store a few real PDFs or text fixtures; never fetch in tests.
5. **Feature names are checked at load time.** `MarginFeaturesModel` raises if a stored model's `feature_names` differ from the code's `FEATURE_NAMES`. Adding features in place would make the existing challenger unloadable (`challenger_unusable`). The request to "register the new feature set as a new `margin_features` version" needs a code change first: version the feature set (for example a new family name or a feature-set registry) so the 12-feature model keeps loading. Found while documenting; confirm the design before coding.

**Acceptance criteria.**

- [x] The user has answered the terms question in writing (owner authorization 2026-10-31: personal research on game days up to 3 times/day; D-62).
- [x] `injury_scraper` never returns invented data; an unavailable report is reported as unavailable, and tests prove no fallback sample exists.
- [x] A parser turns real layout reports into structured rows, tested on offline synthetic layout fixtures reproducing all quirks.
- [x] Tables `injury_report_snapshot`, `injury_entry`, and `lineup_snapshot` created (migration `c5e7a9b1d3f6`).
- [x] Automated download scheduler `fetch_injuries.py` and systemd units `nba-injuries.timer` / `.service`.
- [x] Props pipeline and API `GET /api/v1/injuries/latest` expose real stored injuries.
- [x] One feature builder serves training and serving; the leak test (perturbing the future leaves earlier features bit-identical) covers the new features (WP-M: `analytics/availability.py`, `services/elo_injury_model.py`).
- [x] The new model family `elo_injury` is registered as a challenger without breaking existing models, evaluated walk-forward via `scripts/injury_model_eval.py`, registered strictly through `scripts/register_injury_challenger.py`, and runs in shadow. Promotion is left to the learning loop (WP-M).
- [x] [`QUANT_MODULE.md`](QUANT_MODULE.md) lists the formula and upper-bound caveat; decision entry D-64 is added to [`DECISIONS.md`](DECISIONS.md).

**Risks.** Terms of use; the PDF layout may change; historical PDFs may not exist far back; the mapping from status to availability has to be estimated, not assumed; timing against the 30-minute closing window; added requests must stay rare.

**First step.** Ask the user, one question: may the project download the NBA injury report PDFs automatically (a few requests a day, honest User-Agent, no redistribution of the PDFs or of derived raw data)? While waiting, do the part that needs no network: delete the fabricated fallback and make the props pipeline cope with "no report".

## 2. Totals and props models, with settlement

**Status**: Totals implemented (WP-T: settlement, same-book and Pinnacle CLV, reporting, and model-free `market_edge` paper bets; WP-S1: shadow totals forecasting model `totals_pace` with leak-free pace/efficiency estimation and closed-loop evaluation against Pinnacle's close); player props quotes persisted and shadow-evaluated (WP-S2: negative-binomial shadow model `props_nb` with settlement-free evaluation against same-book close; props BETS deliberately not built).

**Why.** The 3-credit game-lines call already captures totals for every game, and one player-props event per closing run is stored. Research on closing totals lines revealed a forecast error standard deviation of ~17.7 points over 39 games (`scripts/market_audit.py`) with no verified evidence of an edge for statistical scoring models. Consequently, totals are handled through:
- Complete settlement in `settlement.grade_bet` (over wins when total > line, under when total < line, push on equal).
- Same-book and Pinnacle-referenced CLV at the exact matching total line.
- Paper betting strictly via the model-free `market_edge` arm against Pinnacle de-vigged over/under lines (champion models and model-driven strategies never bet totals).
- A pure statistical shadow totals forecasting model (`totals_pace` v1, role `'shadow'`, `analytics/totals_model.py`) recording leak-free pace/efficiency predictions at Pinnacle's lines without betting.
- Closed-loop evaluation against Pinnacle's de-vigged closing line in `market_audit.py` and `paper_report.py` (Brier, log loss, paired bootstrap intervals, error mean and sd; "insufficient data" under n < 30).
- Reporting in `paper_report` with per-market breakdowns (`h2h`, `spreads`, `totals`) and `/paper` bets table display in Spanish and English.

Props quotes and shadow evaluation are completed under WP-S2:
- Closing player props quotes are persisted in `odds_history` across requested markets (`player_points`, `player_rebounds`, `player_assists`, `player_pra`) with truthful capture counts (`quotes_seen` and `quotes_inserted`). Player names are matched using diacritic and suffix normalization restricted to candidate players from the two game teams.
- Shadow props model `props_nb` (v1, role `'shadow'`, negative-binomial engine) computes leak-free probabilities and stores predictions for quoted lines without betting.
- Settlement-free evaluation derives actual outcomes from `player_game_log`, marks non-participants or 0-minute players as `VOID` (never guessed), excludes pushes, and measures calibration (Brier score, log loss, paired bootstrap 95% CIs) against the same book's closing de-vigged line (`devig_two_way`) with an $n < 30$ "insufficient data" guard.
- Props paper BETS are deliberately not built: there is no sharp closing benchmark for player props and the sample is tiny. Revisit when shadow evaluation reaches $n \ge 200$.

**Acceptance criteria.**

- [x] `settlement.grade_bet` handles `totals` (over and under, with pushes on integer lines); CLV works for it; the paper report shows it.
- [x] Pinnacle-referenced CLV supports totals (`_devig_totals` at matching line).
- [x] Totals considered and paper-bet exclusively by the `market_edge` benchmark arm against Pinnacle de-vigged quotes, attached to benchmark model `market_pinnacle` (role `benchmark`); zero pollution of the model league or champion attribution.
- [x] Pure shadow totals model (`totals_pace` v1, role `shadow`) records predictions at Pinnacle lines with zero betting and zero league pollution (WP-S1).
- [x] Closed-loop evaluation of shadow totals against Pinnacle close in `market_audit.py` and `paper_report.py` with bootstrap 95% intervals and n < 30 guard.
- [x] Per-market breakdown in `paper_report` and `/paper` bets table UI localized.
- [x] Props quotes persisted in `odds_history` and shadow-evaluated via `props_nb` (WP-S2); props paper bets deliberately deferred until evaluation reaches $n \ge 200$.

## 3. Frontend model-league page

**Status: done (2026-11-28).** `GET /api/v1/league` wraps `league_report.build_league` behind a 5-minute process-local cache (`services/league_cache.py`), the `/league` page renders champion, challengers, gate progress and promotion history, the types live in `frontend/src/lib/api.ts` (`getLeague`), and the betting dashboard home repeats the summary in its "Model league" card with a link to the page. Tests: `backend/tests/test_league_api.py`.

**Why.** The champion, challengers and gate progress were only readable through `scripts/model_league.py status`.

**Acceptance criteria.**

- [x] A read-only endpoint over `league_report.build_league` (no write endpoint, no promote button).
- [x] A page showing champion, challengers, paired `n` against 150, the gains with intervals, the gate in words and the promotion history.
- [x] Types in `frontend/src/lib/api.ts`; `npx tsc --noEmit` clean; an endpoint test.

**Risks.** `build_league` runs a bootstrap per challenger, so the endpoint caches the result for five minutes; the page never triggers writes. The endpoint is unauthenticated like the rest of the API (see item 5, done).

## 4. Promotion notifications

**Why.** A promotion, rollback or retirement changes which model bets. The user should hear about it without opening a terminal.

**Acceptance criteria.**

- [ ] A message on promote, rollback, retire and on a registered challenger, sent once per audit row.
- [ ] A failure to notify never fails the tick.
- [ ] Opt-in: it only runs when `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are set.
- [ ] Offline tests with a fake sender.

**Risks.** Duplicate messages across ticks (key them by the audit row id); leaking numbers to a chat; the existing `TelegramService` is shaped for props.

**First step.** In `learn_step`, after a committed role change, call a notifier with the `PassEntry` returned by the evaluation pass.

## 5. Shutdown endpoint CSRF and origin hardening (done)

**Why.** `POST /api/v1/system/shutdown` stops both services and takes no parameters and no credentials. A request needs no CORS permission to be sent, only to be read (derived from the handler's signature), so another page open in the browser could stop the platform. It also relies on Windows-only `subprocess.CREATE_NO_WINDOW` and PowerShell.

**Acceptance criteria.**

- [x] The handler rejects requests whose `Origin` or `Referer` is not in `CORS_ORIGINS`, and checks the `Host` header (DNS rebinding).
- [x] The UI button keeps working; tests cover allowed and blocked origins.
- [x] The backend stays bound to `127.0.0.1`.

**Risks.** Breaking the production port setup (38920 and 38921); some browsers omit `Origin` on same-origin GET but not on POST.

**First step.** Add an origin and host dependency to the router and its tests.

## 6. Closing-quote presence record (done)

**Why.** The feed stores a row only when a book's own update stamp changes. A book that dropped a market looks "unchanged", so a stale quote can pass as the close and produce a false 0 CLV.

**Acceptance criteria.**

- [x] Each capture records which (game, book, market, side) were present in the payload.
- [x] CLV ignores or flags a closing quote that was absent at the closing capture; the report shows how many.
- [x] A migration deployed in lockstep ([`OPERATIONS.md`](OPERATIONS.md), section 4); tests.

**Risks.** Table growth (small: tens of rows per game per capture); touching the capture path that spends credits.

**First step.** Design the presence table keyed by the capture marker and write it inside `_store_game_lines`.

## 7. Postponed-game polling

**Why.** A postponed game stays `scheduled` and costs one free `nba_api` call per tick for up to 14 days; it also muddies the stale-ratings guard.

**Acceptance criteria.**

- [ ] After the grace window and a bounded number of empty lookups, the game becomes `postponed` (the schema already allows it) and is no longer chased.
- [ ] A rescheduled game is picked up again by odds ingestion; `count_missed_closing` already excludes postponed games.
- [ ] Tests for the transition and for a game that is merely late.

**Risks.** Marking a late game as postponed.

**First step.** Add an attempt counter or an age rule in `results_sync` and test it.

## 8. Second odds feed (built, probed live 2026-10-31, daily tick capture & props wired 2026-10-31 WP-K1)

**Why.** Redundancy if The Odds API fails or the quota runs out, and more props/bookmaker coverage. Integrated SportsGameOdds (free "Amateur" tier, 2,500 objects a month, 10 req/min, 9 US books: FanDuel, DraftKings, BetMGM, Caesars, ESPN BET, Bovada, Unibet, PointsBet, William Hill; **no Pinnacle**).

**Acceptance criteria.**

- [x] A provider interface (`services/odds_providers/base.py`) with SportsGameOdds client (`services/odds_providers/sportsgameodds.py`); writes its own `sportsbook` rows and has its own quota guard.
- [x] The sharp reference stays Pinnacle: a feed without a sharp book never creates bets alone.
- [x] Idempotent ingestion into existing `Game` rows; never creates games; offline tests from documented fixtures (`tests/test_sportsgameodds.py`) and validated against official documentation example responses (`tests/test_sgo_docs_validation.py`).
- [x] Terms and free-tier limits read and recorded from primary documentation (`docs/DECISIONS.md` D-58, `docs/OPERATIONS.md`).
- [x] Exercised against live API response on 2026-10-31 via `scripts/sgo_probe.py`: confirmed 9 US books (no Pinnacle) and plan-limited `notice` field (logged at INFO); identified and fixed filter bug where team totals and player props leaked into `totals` (restricted `ou` to `statEntityID == 'all'` and `ml`/`sp` to `home`/`away`).
- [x] Ingestion into scheduled tick wired as daily step `sgo` after opening capture, guarded by `SGO_DAILY_OBJECT_BUDGET` (default 30) and `SPORTSGAMEODDS_MIN_REMAINING_OBJECTS` (floor 100) (WP-K1).
- [x] Stores main market quotes under dedicated `sgo_<book>` sportsbooks in `odds_history`.
- [x] Stores player props (`player_points`, `player_rebounds`, `player_assists`, `player_pra`) in `odds_history` resolving players via team-scoped suffix-aware resolver; unmatched counted and never invented.
- [x] Stores main market consensus snapshots in `market_consensus_snapshot` table (`sgo_fair`), completely isolated from `odds_history`.
- [x] Added `--capture-dry-run` to `scripts/sgo_probe.py`.

**Risks.** Live payload density (846–1056 odds per event); plan-limited book coverage; feed lacks Pinnacle.

**First step.** Done. Feed operates automatically in the daily tick once the owner configures `SPORTSGAMEODDS_API_KEY`.

## 9. CI that runs the test suite (done)

**Why.** There is no CI; every pull request relies on someone running `pytest` by hand and saying so. The suite is offline and deterministic (~1,090 tests, about 2 minutes), so it fits a hosted runner.

**Acceptance criteria.**

- [x] A GitHub Actions workflow on pull requests and pushes to `main`: Python 3.12, install `backend/requirements.txt`, `cd backend && python -m pytest -q`.
- [x] Optionally `npx tsc --noEmit` in `frontend/`.
- [x] Decide the runner: on Linux the four PowerShell tests skip; on `windows-latest` all ~1,090 run.

**Risks.** Dependency drift (the requirements pin only lower bounds); minutes.

**First step.** Add `.github/workflows/tests.yml` on a branch and open a pull request.

## 10. Legacy cleanup (done)

**Why.** The repository carried pre-PostgreSQL prototype files from early development. Safely cleaned up under WP-L without breaking live report generation or data updates.

**Completed 2026-10-28:**
- Moved report generation logic (`generate_player_report_pdf`, `create_radar_chart_to_file`, `STAT_NAMES_MAP`, `radar_stats_categories`, `assign_cluster_roles`) into `backend/app/services/scouting_report/` and verified with offline tests (`backend/tests/test_report.py`).
- Deleted dead root files and backend copies with zero live callers: `api.py`, `nba_player_analyzer.py`, `nba_data_processor.py`, `nba_player_data.py`, `cluster_means_report.xlsx`, root `app/`, and tracked bytecode files (`*.pyc`).
- **Deliberately kept**: `backend/app/etl/pipeline.py` and the three `nba_active_player_stats_*.xlsx` data files because `backend/scripts/seed_database.py`, `backend/app/services/data_update.py`, and `backend/tests/test_data_update_api.py` actively read them.

**Acceptance criteria.**

- [x] An inventory of importers (`odd/tasks/legacy-cleanup.md`).
- [x] `report.py` no longer imports a root-level module (moved to `app/services/scouting_report/`).
- [x] Removal verified with offline tests and full suite green; `README.md`, `AGENTS.md`, and docs updated.

## 11. Fix `props_engine.load_baselines_from_db`

**Why.** It opens a SQLite file named `nba_platform.db` that does not exist (the platform database is PostgreSQL), logs a warning and falls back to **hardcoded star baselines**: static numbers standing in for data, against rule 3. Its season weights are keyed by `season.id` (3, 2, 1), but ids are not chronological.

**Acceptance criteria.**

- [ ] Baselines come from the application database through the existing repositories, weighted by season label recency.
- [ ] No static fallback: with no data, the endpoint says so.
- [ ] A test on in-memory SQLite.

**Risks.** The props UI changes behavior (fewer players) once the fabricated baselines go.

**First step.** Write the failing test against an in-memory database, then replace the SQLite access.

## 13. Architectural audit backlog (branch `fix/audit-2026-11-28`)

**Why.** The 2026-11-28 audit (`odd/tasks/audit-fixes-2026-11-28.md`) found structural debt while the fabrication and quota-guard fixes in the same branch were applied. These are layering/import problems, not behaviour bugs.

- Two lazy-import cycles: `model_registry` ↔ `elo_service`, and `odds_api_service` ↔ `odds_snapshot` (each imports the other only inside a function to avoid a hard cycle at module load).
- Layering leaks: a repository importing a service, and `analytics` (meant to be pure, no I/O) importing the database.
- God files: `frontend/src/lib/api.ts` (1,643 lines), `backend/app/services/injury_report_service.py` (1456), `backend/app/models.py` (1252).
- Unused `frontend/src/components/reactbits/*` (6 files: `BorderBeam`, `CountUp`, `DecryptedText`, `GridPattern`, `ShinyText`, `SpotlightCard`) and test-only `backend/app/services/elo.py` + `services/similarity.py` (imported only by `tests/`).

**Acceptance criteria.**

- [ ] Each import cycle broken by moving the shared code to a lower-level module.
- [ ] `analytics/` is pure again (no DB import); repositories no longer import services.
- [ ] The god files split along feature boundaries.
- [ ] Unused and test-only files deleted (after confirming no non-test importer).

**First step.** Break the two cycles first (they are the riskiest), then delete the dead files with an importer check.

## 14. Betting dashboard home and premium UI (done 2026-11-28)

**Why.** The quant system was only readable from a terminal while the scouting suite (recreational) owned the home page. The redesign puts the betting research first and demotes NBA analytics to a branched menu.

**What shipped** (`odd/tasks/dashboard-redesign.md`):

- `/` is a betting dashboard backed by the read-only `GET /api/v1/dashboard/summary` (60 s cache, nine independent sections); the previous home page moved to `/analytics`.
- An `AppShell` with dark and light themes, one design-token system in `frontend/src/app/globals.css`, WCAG AA contrast targets, visible focus and `prefers-reduced-motion` rules.
- A single semantic icon registry (107 names, Tabler only, svgl Telegram mark) enforced by `npm run check:icons`; ReactBits `SplitText`, `BranchedMenu` and `Counter`; copy-paste D3 chart primitives in `components/charts`.
- Backend support: news cache (RSS + GNews, NewsAPI disabled by terms), derived roster moves from daily `nba_api` snapshots, systemd timer status, and a Telegram status card that never exposes the token or chat id. Two new units: `nba-news` (every 2 h) and `nba-rosters` (daily 07:00).

**Follow-ups.** The god-file list in item 13 was re-measured (`frontend/src/lib/api.ts` is now 1,643 lines). Browser verification of the dashboard (desktop and mobile, dark and light) is task T7 in `odd/tasks/dashboard-redesign.md`.

## Hygiene fixes

Small items found while documenting (2026-10-26). Each is a few lines.

| Item | Detail | Where |
|------|--------|-------|
| On-demand props spend credits outside the guard | `POST /props/run-analysis` and `GET /props/today?refresh=true` call The Odds API for up to 2 events x 3 markets (6 credits) plus Gemini | `backend/app/api/v1/props.py`, `backend/app/services/odds_api_service.py` |
| Props cache has no freshness check | The on-disk slate cache is served whatever its date | `backend/app/api/v1/props.py` |
| Hardcoded interpreter path | `run_backend.bat` and `run_pipeline.bat` embed the old PC's Windows Python path (the tick registration no longer depends on it, see below) | `scripts/` |
| Unused setting | `ETL_BATCH_SIZE` is defined and never read | `backend/app/config.py` |
| Production API address | The frontend inlines `NEXT_PUBLIC_API_BASE` at build time (default port 8000), the scripts use 38921, and no repository file sets it | `frontend/src/lib/api.ts` |
| README test count | It said 61 tests; now updated, but any number goes stale, so prefer a command over a count | `README.md` |

### Done since this list was written

| Item | Outcome |
|------|---------|
| Missing driver in the dependency list | PR #18: `backend/requirements.txt` and `backend/pyproject.toml` declare `psycopg[binary]>=3.1`; a clean virtualenv installs and passes the suite |
| Tick registration needed a hardcoded interpreter | PR #18: `register_tick_task.ps1` discovers Python (`-PythonExe`, `backend/.venv`, the `run_pipeline.bat` path only if it exists, then `PATH` ignoring the WindowsApps stub) and stops with a clear error otherwise |
| Dumps were not git-ignored and there was no backup tool | PR #19: `scripts/db_transfer.py` (export, verify, import with exact row-count checks), `docs/DB_TRANSFER.md`, `.gitignore` entries for `*.dump`, `*.manifest.json` and `backups/` |
| Shutdown endpoint CSRF and origin hardening (item 5) | `verify_shutdown_safety` guard on `POST /system/shutdown` rejecting missing/unlisted Origin/Referer and foreign Host (403); covered by offline tests |
| CI that runs the test suite (item 9) | `.github/workflows/tests.yml` runs backend pytest on Python 3.12 and frontend typecheck (`tsc --noEmit`) on Node 22 for PRs and push to `main` |
| Pinnacle-referenced CLV (research item 1) | `services/clv_report.py` + `analytics/clv_stats.py`: log-odds CLV against Pinnacle's de-vigged close, one observation per game, with standard error, t and the sample needed; shown in `paper_report.py` and `GET /api/v1/paper/summary`. First reading on real data (2026-10-28): +0.34% (SE 1.27%, t 0.27, 23 games) against +3.7% same-book |
| Staking arms (research items 2 and 3) | `kelly_shrunk` (Baker-McHale-style shrinkage) and `market_edge` (no model, best price vs Pinnacle's fair probability) as new strategies; migration `e3f8b1a4c9d2` adds the enum values. Hypotheses to judge by CLV, not ROI |
| Model league page and promotion notifications (items 3 and 4) | `GET /api/v1/league` (5-minute cache), the `/league` and `/paper` pages, Telegram messages on promote, rollback, retire and new challenger (opt-in, at most once per change, failures never fail the tick) |
| Postponed games and props baselines (items 7 and 11) | Games 48 h past tip-off with no result become `postponed` and are no longer polled; a new commence time returns them to `scheduled`. Props baselines come from the database ordered by season label; no static fallback. Props refresh respects the credit floor (HTTP 429) and the cached slate reports its age |
| Fabricated injuries removed (part of item 1) | `fetch_injury_report()` returns `available=false` with a reason; the NBA PDF download is behind `INJURY_PDF_ENABLED` (default off), the parser works on text and is tested offline; `scripts/log_lineups.py` measures how early `nba_api` publishes starters |
| Multiple-comparison control in the lab (research item 4) | Reality Check, SPA and DM-HLN p-values recorded for every lab run; `LAB_MULTITEST_GATE` (default off) makes SPA p < 0.2 a registration condition |
| Closing-quote presence record (item 6) | `odds_capture_presence` table (migration `f1a9c3d7e5b2`) records quotes seen in closing capture payloads; `fill_clv` and Pinnacle CLV report require presence when presence rows exist, counting absent quotes as `absent_at_close`; `v_closing_odds` updated |
| Weekly view (WP-W, item 12) | Pure read-only service `week_view.py` + endpoint `GET /api/v1/week?days=7` and responsive Next.js `/week` page; provides upcoming games, on-demand Elo champion and challenger probabilities, Pinnacle sharp devig, line shopping, candidate paper bet flags, and official injury report entries |

### Found while doing this work (2026-10-28)

| Item | Detail |
|------|--------|
| Hardcoded player filter in props | `_compute_today_props` analyses only 8 named star players; it limits credit use but is static data standing in for a rule |
| Backend strings in English on Spanish pages | The league gate sentence and audit reason come from the backend untranslated |
| `balldontlie` is not a free source of injuries | Injuries need the ALL-STAR tier ($9.99/month), lineups the GOAT tier; free tier is 5 requests/minute with basic data |
| Items still open | 2 (shadow totals model built; props handled in a separate package), 8 (second odds feed, terms), 10 (legacy cleanup) |

## Next step

Start item 13 (the architectural audit backlog) in branch `fix/audit-2026-11-28`: break the two import cycles first, then delete the unused/dead files with an importer check.
