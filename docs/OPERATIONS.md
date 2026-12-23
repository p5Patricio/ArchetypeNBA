# Operations runbook

> **Current production setup is native Windows (since 2026-12-23): see [`WINDOWS.md`](WINDOWS.md) for the seven tasks, commands and backups.** The single `NBA-Odds-Tick` task described below is the older setup. Section 7 holds the Linux equivalents, used in WSL until that date.

How to keep the paper-trading system running: the scheduled tick, the credit budget, the daily and weekly checks, schema deploys, manual controls, the web services and a troubleshooting table. Commands are shown for Windows PowerShell (the production setup) with Linux/macOS equivalents where they differ. Run them from the repository root unless a `cd` says otherwise. Facts were verified against the code on 2026-10-26; items that could not be checked from a development machine are marked **unverified**.

## Quick path

Is it healthy? (30 seconds)

1. `Get-ScheduledTaskInfo -TaskName NBA-Odds-Tick | Format-List LastRunTime, LastTaskResult, NextRunTime` -> `LastTaskResult : 0`, `LastRunTime` within the last 15 minutes while the PC is on and you are logged in.
2. `Get-Content logs\tick.log -Tail 40` -> the last summary ends with `exit code: 0`.
3. `cd backend; python scripts/paper_report.py` -> no Python error, "Closing captures missed" is small.

If any of the three fails, go to [section 11](#11-troubleshooting).

## 1. The scheduled task

| Item | Value |
|------|-------|
| Name | `NBA-Odds-Tick` |
| Runs | `pythonw.exe -u backend\scripts\run_tick.py`, working directory `backend\` |
| Triggers | At log on, plus a time trigger starting one minute after registration; both repeat every 15 minutes with no end date |
| Conditions | Only while the user is logged on (`InteractiveToken`); only if a network is available; starts late if a run was missed (`StartWhenAvailable`); never wakes the PC; hidden; runs on battery too |
| Overlap | `IgnoreNew`: a second instance is never started while one runs |
| Limit | Killed after 10 minutes |
| Defined by | `scripts/register_tick_task.ps1` (XML, so the indefinite repetition is exact) |

### Why `pythonw.exe`

Running `python.exe` (or `powershell -WindowStyle Hidden`) creates a console window for a moment, and that instant is enough to pull focus out of a meeting or a game. `pythonw.exe` has no console at all. The register script swaps `python.exe` for `pythonw.exe` when it finds it next to the interpreter. Consequence: `sys.stdout` is `None` under the scheduler, so **the only log is `logs/tick.log`**. Verify any change to the launch method with a process watcher (look for `conhost.exe` or `python.exe` appearing during a tick), not by eye. This was a user-facing incident fixed in PR #16.

### Register, unregister, pause, resume, run now

| Action | Command |
|--------|---------|
| Preview the task XML, change nothing | `powershell -ExecutionPolicy Bypass -File .\scripts\register_tick_task.ps1 -WhatIf` |
| Register (also removes the legacy `NBA-Odds-Opening` and `NBA-Odds-Closing` tasks) | `powershell -ExecutionPolicy Bypass -File .\scripts\register_tick_task.ps1` |
| Register and run one tick now | add `-StartNow` |
| Override the interpreter | add `-PythonExe <path to python.exe>`. Without it the script uses `backend\.venv`, then the path in `scripts/run_pipeline.bat` if it exists, then the first `python.exe` on `PATH` (the Microsoft Store alias is ignored) |
| Change the interval (1 to 59 minutes, default 15) | add `-IntervalMinutes <n>`. The window and the quota arithmetic below assume 15 |
| Unregister | `powershell -ExecutionPolicy Bypass -File .\scripts\register_tick_task.ps1 -Unregister` |
| Pause | `Disable-ScheduledTask -TaskName NBA-Odds-Tick` |
| Resume | `Enable-ScheduledTask -TaskName NBA-Odds-Tick` |
| Run one tick now through the scheduler | `Start-ScheduledTask -TaskName NBA-Odds-Tick` |
| Run one tick in your terminal (prints to the screen and to `logs/tick.log`) | `cd backend; python scripts/run_tick.py` |
| Preview a tick: no network, no writes, no log file | `cd backend; python scripts/run_tick.py --dry-run` |

"Access denied" on registration: open PowerShell as administrator. Pause the task before any manual database work and before a deploy; resume afterwards. Never leave two machines registered: they would spend the same credit quota and fork the data ([`SETUP.md`](SETUP.md), moving machines).

### Reading `logs/tick.log`

The file rotates at 2 MB and keeps 3 backups (`tick.log.1` to `tick.log.3`), about 8 MB at most. Each tick logs one line per step and then a multi-line summary. Illustrative shape (not a real capture):

```
<time> [INFO] app.services.tick: tick: step opening -> skipped: opening already captured for <date>
<time> [INFO] run_tick:
Tick <iso time>: completed
  [skipped] opening: opening already captured for <date>
  [skipped] closing: nothing_due: No event tips off within 30 min without a pending closing capture (no credits spent).
  [ok] results: 3 game(s) finalized, 5 bet(s) settled, CLV filled for 2 bet(s)
  [skipped] learn: ...
  [ok] record: 9 game(s) in horizon, ...
  missed closing lines (last 12 h, PC off or tick missed): 0
  exit code: 0
```

| Look for | Meaning |
|----------|---------|
| `[error]` after a step name, or a `Traceback` | A step failed; the others still ran. Read the first one |
| `credits spent: N` or `quota: A -> B (spent N)` | What a paid step cost; `OddsApiService: Quota Remaining: N requests.` is the live balance |
| `missed closing lines (last 12 h, PC off or tick missed): N` | Games that tipped off with no closing capture; those lines are lost for good |
| `another tick holds logs/tick.lock; nothing done` | Overlap prevented; harmless unless it repeats for more than 20 minutes |
| `aborted_low_credits` | The credit guard refused a paid call |

Search it: `Select-String -Path logs\tick.log -Pattern '\[error\]|Traceback'` (Linux/macOS: `rg "\[error\]|Traceback" logs/tick.log`, or `grep -E`).

### Exit codes

| Code | Meaning |
|------|---------|
| `0` | No step errored. Also returned when another tick holds the lock, and when steps were deliberately skipped (credit guard, nothing due, already captured today) |
| `1` | At least one step errored, or the tick could not start at all (for example the database is unreachable: `tick aborted before any step could run`) |

In Task Scheduler, `LastTaskResult` mirrors the Python exit code. `267009` (0x41301) means the task is running right now; `267011` (0x41303) means it has not run yet.

### Lock file

`logs/tick.lock` holds the pid and start time of the running tick, is created atomically and is removed when the tick ends. A lock older than 20 minutes is considered stale and replaced automatically. To clear it by hand, first confirm no tick is running, then delete the file.

### When a tick fails

| What the summary says | Cause | What to do |
|-----------------------|-------|------------|
| `THE_ODDS_API_KEY is not configured` | Missing key in `backend/.env` | Add the key. Recording and learning still ran |
| `call_failed` | HTTP error or timeout on a paid call, or the quota is exhausted | Nothing: no marker was written, so the next tick retries. If it repeats, check the quota and the key |
| `paid opening call wrote no marker (no game resolved); it will retry` | The call succeeded but no event could be mapped to a game (team names or season) | Check the `team` table abbreviations; this costs 3 credits per retry, so fix it quickly or pause the task |
| `results: ... stage(s) failed` | `nba_api` timeout or block | Nothing: stages are isolated and the next tick retries; settlement of already-final games is unaffected |
| `learn` with `ERROR proposal: ...` | The candidate lab failed | A `proposal` row beginning with `error:` holds the cadence for a day; read the traceback in the log |
| `record` fails with "not registered" | No champion in `model_version` | `cd backend; python scripts/backfill_elo.py --evaluate --register` |
| `tick aborted before any step could run` | PostgreSQL is down or the password changed | Start the service, fix `backend/.env`, run `alembic current` |

## 2. Credit budget

The Odds API plan has **500 credits per month**, reset on the 1st (balance on 2026-11-28: 26 — at the 25 floor, so opening aborts and no new bets have been placed since 2026-11-12). `/events` is free and returns the balance in its response headers.

| Call | Cost |
|------|------|
| Opening, whole slate (`h2h`, `spreads`, `totals`, up to 10 bookmakers) | 3 credits, at most once per local day |
| Closing, game lines for every game inside the window that lacks a marker | 3 credits per cluster of games |
| Closing, player props for one event | 1 credit (one market, `player_points`), one event per run |
| On-demand `POST /props/run-analysis` from the web page | Up to 6 credits (2 events x 3 markets), refused with HTTP 429 below 35 credits or below the openings still due this month (`on_demand_props_floor`) |

Monthly arithmetic (from `odds_snapshot.py`), assuming about 3 tip-off clusters per game day and 28 game days:

| Item | Per game day |
|------|--------------|
| Opening | 3 |
| Closing game lines (3 clusters x 3) | 9 |
| Props (3 clusters x 1 to 2 runs x 1) | 3 to 6 |
| **Total** | **15 to 18** |

15 to 18 credits x 28 days is 420 to 504 per month against 500. The guard is the hard stop: a paid call is refused when `remaining - cost < --min-remaining` (default 25), and an unknown balance also refuses, so the floor protects the last 25 credits. If credits run out, captures stop (`aborted_low_credits`), but predictions, settlement and learning keep running on what is already stored. The plan is free; do not add a paid tier without the maintainer's approval.

The scheduled tick adds a monthly budget on top of that floor (`services/credit_budget.py`):

| Call | Lowest balance it may leave |
|------|------------------------------|
| Opening | the floor (25) |
| Closing game lines | the floor + 3 credits for every opening still due before the reset |
| Closing player props | the closing floor, and never below the linear pace of the month: 25 + 475 x days left / days in the month |

So a short month loses props first, then closings, and keeps one opening per day. Pinnacle's close of a skipped closing is still recovered from OddsPapi; the other books' closes are lost. `run_tick.py --dry-run` prints the floors in force.

Check the balance: `Select-String -Path logs\tick.log -Pattern 'Quota Remaining' | Select-Object -Last 1`. Rule of thumb: credits left divided by game days left in the month should stay above about 16.

Raising the props events per run from 1 to 3 would cost up to 3 + 3 x (3 + 3 x 2) = 30 credits a day and would exhaust the quota before month end. Do not.

## 2.1 Second odds feed: SportsGameOdds (daily capture enabled)

An integrated second odds feed from SportsGameOdds (https://sportsgameodds.com) provides game lines (moneyline, spreads, totals) and player props (points, rebounds, assists, pra) across additional US bookmakers (Caesars, ESPN BET, BetMGM, DraftKings, FanDuel, Bovada, Unibet, PointsBet, William Hill). The client and parser have been validated against official documentation example responses (`tests/test_sgo_docs_validation.py`) and live responses via `scripts/sgo_probe.py`.

The daily capture is wired as step `sgo` in the tick (`app/services/tick.py`). It runs once per machine-local day in the `maintenance` tick (or in `--mode all`, directly after the `opening` capture succeeds), when `SPORTSGAMEODDS_API_KEY` is configured and `SGO_CAPTURE_ENABLED=true`.

### Quota and Budget Math
- **Amateur Quota**: 2,500 objects/month, 10 requests/minute. In SportsGameOdds pricing, 1 "object" is an entire game/event containing its full tree of odds across all bookmakers and markets.
- **Daily Consumption**: The daily capture requests NBA events with `oddsAvailable=true`, `startsAfter=now`, and `startsBefore=now+36h` (typically 5 to 15 games per day).
- **Daily Budget**: Capped by `SGO_DAILY_OBJECT_BUDGET` (default 30 objects). At ~12–15 objects per day over 30 days, monthly consumption is ~360–450 objects, consuming only ~15–18% of the 2,500 monthly quota and preserving >2,000 objects for backfills or high-volume slates.
- **Quota Guard**: Configured via `SPORTSGAMEODDS_MIN_REMAINING_OBJECTS` in `config.py` (default floor 100). If remaining objects drop below this floor, fetches are blocked with `InsufficientQuotaError`. Usage is also checked against `GET /account/usage` (which does not consume quota) and tracked locally in `logs/sportsgameodds_usage.json`.

### How to enable it
1. Register for an API key at https://sportsgameodds.com (the free "Amateur" plan provides 2,500 objects/month, 10 requests/minute, NBA included; **no Pinnacle**).
2. Add your key and optional overrides to `backend/.env`:
   ```env
   SPORTSGAMEODDS_API_KEY=your_actual_key_here
   SGO_CAPTURE_ENABLED=true
   SGO_DAILY_OBJECT_BUDGET=30
   ```
3. Test your key and verify live response structure using the probe CLI:
   ```bash
   cd backend
   python scripts/sgo_probe.py --dry-run          # Preview request without network
   python scripts/sgo_probe.py --capture-dry-run  # Preview daily capture window and budget
   python scripts/sgo_probe.py                    # Send 1 small probe request (2 events) and inspect schema
   ```

### Data Storage & Provenance
- **Dedicated Sportsbooks**: Main-market quotes and player props are stored in `odds_history` under dedicated sportsbooks prefixed with `sgo_` (e.g., `sgo_draftkings`, `sgo_fanduel`) with display name format `<Name> (SportsGameOdds)`. This isolates SGO quotes from The Odds API quotes.
- **Game Mapping**: Events are matched strictly to existing `Game` rows by team names/abbreviations and commence time within a 6-hour tolerance. SGO never creates games.
- **Player Props**: SGO player props (`statEntityID = <playerID>`) resolve the player name via the event's `players` map and match DB players using the same team-scoped, diacritic- and suffix-aware resolver (`resolve_player_id`). Unmatched players are counted, logged, and skipped—never fabricated.
- **Consensus Snapshot Isolation**: SGO full-game consensus quotes (`fairOdds`, `fairSpread`, `fairOverUnder`, and `bookOdds`) are stored in `market_consensus_snapshot` with `source='sgo_fair'`. Consensus lines are **strictly forbidden** from entering `odds_history` so they can never be mistaken for bookable best prices by the paper betting recorder.
- **Capture Idempotency**: Successful captures write an `OddsSnapshotCapture` marker of kind `'sgo_daily'` with `credits_spent = objects_used`, preventing duplicate daily runs.

### Why it never bets alone
- **No Sharp Book**: SportsGameOdds free tier does not include Pinnacle (the sharp benchmark of true market probabilities).
- **No Independent Bets**: The betting policy generates wagers only when model probabilities beat Pinnacle's de-vigged fair price by at least 2 pp. A feed without Pinnacle can never establish a fair market baseline.
- **Best-Price Execution & Cross-Check Only**: SGO quotes act solely as execution candidates when a sharp edge exists and the quote is younger than `max_quote_age_minutes` (360 min). Daily quotes captured in the morning will naturally age out before evening tip-offs unless fresh, ensuring safety.

## 2.2 OddsPapi: Pinnacle price paths of finished games (off by default, D-70)

OddsPapi (https://oddspapi.io, free plan on the owner's account) supplies **timestamped Pinnacle paths** of finished games. The tick step `oddspapi` (in the `maintenance` tick, once per machine-local day) recovers Pinnacle's close of games the tick missed and stores open-to-close paths for the line-movement test ([`QUANT_MODULE.md`](QUANT_MODULE.md) section 15).

### Budget (verified 2026-11-07)

| Call | Billed? | Use |
|------|---------|-----|
| `GET /v4/account` | No (works even after the quota is spent) | Read `request_limit` / `request_count` at the start of every run |
| `GET /v4/fixtures?tournamentId=132&from&to` | Yes, 1 request whatever the range | At most one season listing a day (only when final games are missing from the catalogue), plus one Jan-Jun 2026 listing ever |
| `GET /v4/historical-odds` | No ("always free"; 7 calls left the count unchanged) | One per finished game, 5 s apart (5.5 s enforced) |

The plan allows 250 billed requests a month (resets on the 1st). `ODDSPAPI_MONTHLY_BUDGET` (default 200) counts billed rows of the current UTC month in `oddspapi_request` and refuses the call before it is sent; `ODDSPAPI_MIN_REMAINING` (25) stops billed calls when the vendor's own count gets close to the limit. Expected use: about 30 billed listings a month. If the vendor starts billing historical odds, set `ODDSPAPI_HISTORICAL_BILLABLE=true` and they count too.

### How to enable it

1. Put the key in the repo-root `.env` (or `backend/.env`): `ODDSPAPI_API_KEY=...`. It is sent as the `apiKey` query parameter; httpx INFO logs are silenced and every error text is masked, so it never reaches `logs/tick.log`.
2. See the plan without spending anything: `cd backend; python scripts/oddspapi_backfill.py --dry-run` (zero network, read-only).
3. Catch up once by hand (recommended before enabling the tick): `python scripts/oddspapi_backfill.py --max-requests 60` (repeat; each run stores up to ~57 paths in ~6 minutes). `--no-backfill` skips the Jan-Jun 2026 fixtures; `--report` prints the coverage only.
4. Turn on the daily step: `ODDSPAPI_ENABLED=true` in `.env`. Optional: `ODDSPAPI_MAX_PATHS_PER_RUN` (20), `ODDSPAPI_BOOKMAKERS` (default `pinnacle`; `pinnacle,draftkings,fanduel` multiplies each payload ~10x, 164 MB measured for one game).

What to look for in `logs/tick.log`: `[ok] oddspapi: N listing(s), M path(s) fetched (...), K missed close(s) recovered; requests R (B billable)`. `[skipped] ... already ran on <day>` is normal for every later tick of the day. `budget guard` / `quota guard` mean the run stopped on purpose.

Storage: paths of games with a `game` row go to `odds_history` under `op_pinnacle` (never `is_sharp`); older seasons go to `oddspapi_quote`; the catalogue and mapping live in `oddspapi_fixture` (`unmatched_reason` explains a fixture that could not be mapped: never guessed). Gzipped raw payloads (all alternative lines) are kept in `~/ArchetypeNBA-data/raw/oddspapi/paths`, outside git. Analysis: `python scripts/line_movement_report.py` (read-only; `--no-model` skips the backtest re-run; the leak-safe section at the bettable instant runs by default, `--no-leak-safe` skips it, `--entry-rule in_force` is the sensitivity; about 1 minute).

## 2.3 `line_move` live test (D-71, paper only)

The line-move model bets Pinnacle's line where it predicts the close will move, flat 1 unit under the staking strategy `line_move` (own bankroll of 100 units, the usual caps). It runs inside the `record` step after the champion, in its own transaction, and does nothing until the model is registered.

1. After the lockstep deploy of migration `c7e9a1b3d5f8` (section 4), fit and inspect without writing: `cd backend; python scripts/register_line_move.py --dry-run` (read-only, ~35 s, needs the archive files in `~/ArchetypeNBA-data/raw`). It prints the thresholds, sigmas, both ridges and the training summary.
2. Register: `python scripts/register_line_move.py` (writes `model_version` `line_move` `1`, role `shadow`). An existing version is never overwritten; a new parameter set or threshold is `--version 2` (rule 8). Refit once per season, after the season's first OddsPapi paths of the previous season are stored.
3. What to look for in `logs/tick.log`: the `record` line ends with `line_move (line_move 1, LIVE TEST): N game(s), wrote D decision(s), bets B; skipped: ...`. `previous_game_not_final` / `previous_game_not_ingested` (a team's previous game is not final or its logs are not in yet) and `no_capture_after_bettable_instant` (no odds capture since both previous games became final + 30 min; usually the game is decided at the next day's opening capture) are normal. `already_decided` means the game and market were decided by an earlier tick: one decision per game and market, ever.
4. Judge it in `python scripts/paper_report.py` (section "LIVE TEST (paper only): line_move") or `GET /api/v1/paper/summary` (`line_move_live_test`): points CLV against Pinnacle's close, ROI with a 95% CI, and Pinnacle price CLV at the same line (which excludes bets whose line moved, i.e. the strategy's best bets). Under 30 bets every number is flagged insufficient. The market breakdown, CLV coverage and per-game Pinnacle CLV lines exclude `line_move`, so the v1 numbers keep their meaning.
5. To stop it without a deploy: `UPDATE model_version SET role = 'retired' WHERE name = 'line_move';` (the recorder only reads the newest `shadow` row; bets already placed stay and settle).

## 3. Daily and weekly checks

### Daily

| Check | Command | What good looks like |
|-------|---------|----------------------|
| Task health | `Get-ScheduledTaskInfo -TaskName NBA-Odds-Tick` | `LastTaskResult` 0; `NextRunTime` in the future |
| Last ticks | `Get-Content logs\tick.log -Tail 60` | `exit code: 0`; no `[error]` |
| Report | `cd backend; python scripts/paper_report.py` | Settled bets grow; pending bets belong to games not yet played; "Closing captures missed" is 0 or close to it on days the PC was on |
| Credits | see section 2 | Above the rule of thumb |

### Weekly

| Check | Command | What good looks like |
|-------|---------|----------------------|
| League | `cd backend; python scripts/model_league.py status` | A "last candidate proposal" within the last 7 days; challenger `paired n` growing; no promotion or retirement you did not expect |
| Schema | `cd backend; python -m alembic current` | Equals the head (`f4b8d2e6a1c9`) |
| Backup | `cd backend; python scripts/db_transfer.py export` ([section 9](#9-backups)) | A new `.dump` and `.manifest.json` pair that `verify` accepts, copied off the machine |
| Code | `git status` and `git log -1` in the production checkout | Clean tree, on `main`, no unmerged work |
| Disk | Size of `logs\` | A few MB (rotation caps `tick.log`; `backend.log` and `frontend.log` grow without rotation) |

Treat the P/L and CLV lines as noise until there are hundreds of bets ([`QUANT_MODULE.md`](QUANT_MODULE.md), section 13).

## 4. Lockstep schema deploy

The production PC executes whatever is checked out in its main working tree, so unmerged code never lives there. New code cannot read an un-migrated schema, and old code fails in its Elo write path after a migration; hence the order matters. Develop in a separate worktree:

```
git worktree add ../ArchetypeNBA-worktrees/<name> -b <branch> origin/main
cd ../ArchetypeNBA-worktrees/<name>/backend
python -c "import app; print(app.__file__)"     # must resolve inside the worktree
```

`backend/.env` exists only in the main checkout; reading real data from a worktree needs the database URL passed on purpose. A first equivalence script once ran old code against the real database in a non-dry mode (no rows were written, but it was close): use `--dry-run` and check `app.__file__`.

Deploy a change that includes a migration:

| # | Step | Command |
|---|------|---------|
| 1 | Back up everything and verify the backup | `cd backend; python scripts/db_transfer.py export`, then `python scripts/db_transfer.py verify <dump>` |
| 2 | Pause the tick and wait for any running tick to end | `Disable-ScheduledTask -TaskName NBA-Odds-Tick`; confirm `logs\tick.lock` is gone |
| 3 | Merge to `main` (the maintainer's decision), then pull in the production checkout | `git pull` |
| 4 | Migrate | `cd backend; python -m alembic upgrade head`, then `python -m alembic current` |
| 5 | Dry runs | `python scripts/run_tick.py --dry-run` and `python scripts/paper_report.py` |
| 6 | Resume | `Enable-ScheduledTask -TaskName NBA-Odds-Tick` |
| 7 | Verify one real tick | `Start-ScheduledTask -TaskName NBA-Odds-Tick`, then read `logs\tick.log`: `exit code: 0` |

Migration `c7e9a1b3d5f8` (`line_move`, D-71; down_revision `a4d6f8b0c3e5`, the injury backfill slots) adds the enum value `line_move` and the nullable `simulated_bet.predicted_move` / `pinnacle_price_at_bet`. The new code compares `simulated_bet.strategy` with `'line_move'`, which PostgreSQL rejects before the enum value exists, so `paper_report.py` and `/api/v1/paper/summary` fail on an un-migrated schema (the `record` step only queries it once a `line_move` model is registered, which needs the migration anyway): migrate in step 4 before resuming the tick.

Migration `f3c5e7a9b2d4` (OddsPapi, D-70) adds three tables and the `closing_oddspapi` capture kind. With the step disabled the new code only reads tables that already exist (the paper report finds no `closing_oddspapi` marker), but the `oddspapi` step and `scripts/oddspapi_backfill.py` need the migration: migrate in this order before setting `ODDSPAPI_ENABLED=true`. Its downgrade deletes `closing_oddspapi` markers (the `op_pinnacle` rows stay).

Migration `a8c2e4f6b0d1` (the `calibrated` strategy: enum value plus `simulated_bet.blend_weight`) needs exactly this order: the new recorder writes the column and the enum value, so un-migrated schemas make the `record` step fail. After step 4, `python scripts/blend_weight.py` should print `w_used=0.000` or the fitted weight without error.

Migration `e2a5c9d3f7b1` (`clv_line_adjusted_pct`, Mejora 1; down_revision `c7e9a1b3d5f8`) adds the nullable `simulated_bet.clv_line_adjusted_pct` column. The `settle`/`fill_clv` stages write it for spreads and totals, so an un-migrated schema makes the tick's settle/clv stage fail with `UndefinedColumn` and crashes `paper_report.py`: migrate in step 4 before resuming the tick.

A change without a migration still follows steps 2, 3, 6 and 7. Downgrades exist for every migration (`alembic downgrade -1`), but `d7a2f5b81c39` deletes the rating rows of every model except the legacy one when it is downgraded.

## 5. Manual controls

### `model_league.py`

From `backend/`. Everything that writes needs `--confirm-database nba_platform` (the real database name typed back) on anything but SQLite. Exit codes: 0 ok, 1 error (for example the lab cannot run), 2 refused by a guard or invariant.

| Subcommand | Effect | Writes |
|------------|--------|--------|
| `status [--now ISO]` | Registry table plus the league report | No |
| `evaluate` (or `--dry-run`) | Evaluate every challenger, print the decisions | No (default) |
| `evaluate --apply` | Write audit rows and apply the decisions; respects `LEARNING_AUTOPROMOTE` | Yes |
| `propose --dry-run [--seed N] [--configs N] [--max-seconds S]` | Run the lab, show what would be registered | No |
| `propose [...]` | Run the lab and register gate-passing candidates | Yes |
| `promote <model_id> --reason "..." [--force]` | Make a model the champion (the old one becomes a challenger); skips the statistical gate, keeps the invariants; `--force` also during the 30-day cooldown and for a retired model | Yes |
| `retire <model_id> --reason "..." [--force]` | Retire a challenger; `--force` also the last Elo model (which stalls rating updates and the lab) | Yes |

Every manual change writes an audit row whose reason starts with `manual:`. A reason is mandatory.

### Other switches

| Control | How |
|---------|-----|
| Stop automatic promotion, retirement and registration | Set `LEARNING_AUTOPROMOTE=false` in `backend/.env`. It takes effect on the next tick (each tick is a new process). Evaluations keep being recorded, as `dry_run` for actionable decisions |
| Skip steps in a manual run | `python scripts/run_tick.py --skip learn` (choices: `opening closing results learn record`). The scheduled task passes no arguments, so use the task pause or the setting above instead |
| Spend no credits | `python scripts/run_tick.py --skip opening closing` for a manual run; or pause the task |
| Raise the credit floor | `--min-remaining N` on a manual run |
| One manual capture | `python scripts/capture_odds_snapshot.py --phase opening --dry-run` shows the plan and cost; without `--dry-run` it **spends credits** |
| Re-run the recorder | `python scripts/record_predictions.py --dry-run [--now ISO] [--horizon-hours N]` |
| Rebuild or update Elo | `python scripts/backfill_elo.py --update` (new games only), `--rebuild` (everything), `--model-id N` (one model), `--dry-run`, `--evaluate`, `--register` |
| Run the historical lab | `python scripts/model_lab.py [--seed N] [--configs N] [--max-seconds S] [--json file]`; add `--register --confirm-database nba_platform` to insert challengers |

### Official NBA injury reports and lineups

- **How to enable**: Automated PDF download is enabled by setting `INJURY_PDF_ENABLED=true` in `backend/.env` (default is `false`).
- **Operational limits**:
  - Game days only (0 downloads on days without games).
  - Maximum 3 downloads per day (`INJURY_MAX_DOWNLOADS_PER_DAY=3`): slot 1 after 09:00 local, slot 2 after 14:00 local, slot 3 within 60–120 minutes of first tip-off.
  - Minimum 60-minute cooldown between downloads.
  - Honest User-Agent: `ArchetypeNBA-research/1.0 (personal, low frequency)`.
  - Terms note: Owner authorization (2026-10-31, personal research, low frequency, never redistribute PDFs or raw data; see [`DECISIONS.md`](DECISIONS.md) D-62).
- **Scheduled execution**: In WSL/Linux, `nba-injuries.timer` executes `scripts/fetch_injuries.py` every 30 minutes (the script decides whether a download is due).
- **Testing**:
  ```bash
  python scripts/fetch_injuries.py --dry-run
  ```
- **Read API**: `GET /api/v1/injuries/latest` provides the latest snapshot with player entries grouped by team (`?include_available=true` to include Available players).
- **Props pipeline**: `services/injury_scraper.fetch_injury_report()` automatically uses real database rows if the latest snapshot is less than 36 hours old (otherwise marks `available=False` with reason `'stale'`).
- **Historical backfill (`scripts/backfill_injuries.py`, pending owner go-ahead to run at scale)**:
  Downloads historical official NBA injury report PDFs for the game dates in `player_game_log` or `game` from `--start` (default `2018-12-17`, when the archive begins) to `--end` (default today ET), parses them with the era-aware parser (three main layouts plus three November-December 2019 transition layouts, see D-69) and stores each snapshot with the publication time printed in the PDF title (`Injury Report: 01/15/19 05:30 PM`).
  - **File names (verified 2026-11-06)**: hourly names `Injury-Report_YYYY-MM-DD_05PM.pdf` through 2025-12-21 (an `_05PM` file is the **5:30 PM** report), quarter-hour names `..._05_00PM.pdf` from 2025-12-22. Hourly files are sparse in early seasons (2019-01-15 has `_01PM` and `_05PM` but no `_06PM`/`_07PM`).
  - **URL discovery**: one request per season to `official.nba.com/nba-injury-report-YYYY-YY-season/`; dates listed there use the exact file. In practice past-season URLs serve the current season's page, which lists only the current day's reports, so history falls back to guessing the date era's name (at most 3 guesses per slot, one step back each; both variants only within 2 days of 2025-12-22). `--no-index-pages` skips the index requests.
  - **Slots** (`--per-day 2`): the report labelled 5:00 PM ET, and the latest report *published* at or before the first tip-off minus 60 min. Historical tip times are not in the database, so the second slot is re-planned from the game times printed in the stored 5 PM report; in the hourly era a 7:00 PM first tip resolves to the same `_05PM` file and costs no request.
  - **Polite limits**: default `--delay 4` s between requests (minimum `2` s enforced), hard `--max-requests 300` cap per run (index pages count), honest User-Agent (`settings.INJURY_USER_AGENT`), progress log every 25 requests, graceful stop on `Ctrl-C`. A PDF with an unknown layout is a parse failure and stores nothing.
  - **Slot ledger (`injury_backfill_slot`, migration `a4d6f8b0c3e5`)**: every attempted slot records its latest outcome (`stored`, `missing` = every guessed name returned 403/404, `parse_failed` with the unknown `layout_header`, `http_error`), the URL tried and the attempt time. Later runs skip `missing` and `parse_failed` slots with zero requests; `http_error` slots are retried automatically. `--retry-failed` re-plans parse failures (fresh download and re-parse, the failed file first; use it after a parser fix), `--retry-missing` re-plans missing slots, `--reparse-failed-only` plans nothing but the parse failures. A slot cut short by `--max-requests` records nothing and is re-planned. The summary ends with the cumulative coverage per season (stored / missing / failed / remaining).
  - **First run after deploying the ledger**: the ledger starts empty, so the first run re-attempts the earlier failures once (the 32 November-December 2019 `_05PM` files now parse) and the missing slots once; from then on they are skipped.
  - **Expected cost of the full window** (dry run 2026-11-06 against production, read-only): 1,612 game dates, 3,222 planned slots, **~1,789..3,231 requests** plus 403/404 fallbacks, i.e. **~2.0..3.6 hours** of request spacing at 4 s, in **6..11 chunks** of 300 requests. Pilot one chunk per naming era first and check `Parse failures` and `Unmatched player names` in the summary.
  - **Running in chunks (resumable & idempotent)**:
    ```bash
    cd backend
    # 1. Preview planned dates, URLs and the request/duration estimate (zero network calls, zero DB writes)
    python scripts/backfill_injuries.py --dry-run

    # 2. Run one polite chunk (stops at --max-requests 300; ~20 minutes at 4 s delay)
    python scripts/backfill_injuries.py --max-requests 300 --delay 4

    # 3. Re-run the same command to resume (stored, missing and parse-failed slots are skipped with
    #    zero network calls); repeat until the summary says "completed". A narrower --start/--end works too.
    python scripts/backfill_injuries.py --max-requests 300 --delay 4

    # 4. After a parser fix: re-download and re-parse only the slots that failed to parse
    python scripts/backfill_injuries.py --reparse-failed-only --max-requests 300 --delay 4
    ```
  - **Using the data without leakage**: select reports for a game only with `report_timestamp` strictly before its tip-off: `latest_snapshot_before_tipoff(session, tipoff)` / `snapshot_is_pre_tip(...)`, with the tip-off from `injury_entry_tipoff_utc(entry)` (parses `game_time_et`, e.g. `'01:00  (ET)'` = 1:00 PM). Weekend and holiday matinees tip before the 5 PM report.

### Injury-aware challenger model (`elo_injury`)

- **Historical walk-forward evaluation (read-only)**:
  Runs the walk-forward evaluation on completed seasons from `player_game_log` without modifying the database:
  ```bash
  python scripts/injury_model_eval.py [--seasons 5] [--min-mpg 15.0] [--bootstrap 2000]
  ```
  Prints a per-season and pooled summary table of fitted $\beta$, Elo vs Elo+injury log loss and Brier scores, gains with 95% bootstrap confidence intervals, and the upper-bound caveat.

- **Auditable challenger registration (`scripts/register_injury_challenger.py`)**:
  Registers an `elo_injury` challenger model under Rule 8 (creates a new `model_version` row; champion is untouched):
  ```bash
  # Step 1: dry run (evaluates walk-forward stats and displays proposed parameters without writes)
  python scripts/register_injury_challenger.py --dry-run

  # Step 2: live registration
  python scripts/register_injury_challenger.py
  ```
  - **Guards and Invariants**:
    1. **Idempotency**: If an active `elo_injury` challenger already exists, it reports the existing model and exits 0 without inserting duplicates.
    2. **Challenger limit**: Refuses with exit code 1 if `LEARNING_MAX_CHALLENGERS` (default 3) is already reached.
    3. **Statistical gate**: Refuses with exit code 1 if walk-forward log loss gain $\le 0.0$ or the 95% bootstrap CI lower bound is $\le -0.0005$.
  - **Train/Serve Skew Upper-Bound Caveat**: Historical walk-forward calibration evaluates actual binary absences from `player_game_log` (played vs did not play). Live serving uses expected absences from pre-game injury status probabilities ($\text{impact} \times (1 - p_{\text{avail}})$), which are noisier. The historical evaluation represents an upper bound on what live serving can achieve.
  - **Serving & Fallback**: Reads the latest `injury_report_snapshot` within 36 hours. If missing or stale (> 36 hours), no adjustment is applied and the model equals Elo exactly (noted in prediction logs). Unmatched player names are ignored and counted, never invented (Rule 3).

### League API and promotion notifications

- **Endpoint `GET /api/v1/league`**: A read-only JSON representation of the model league (champion, challengers with live evaluation metrics, paired $n$ vs the 150 target, log-loss gain with CI, margin NLL gain, Brier-vs-market gap, gate status in words, promotion/retirement history, and the last candidate proposal date). Responses are cached in-memory with a 5-minute TTL to avoid repeated bootstrap recomputations. The endpoint never writes to the database. An empty database returns status 200 with a clean empty structure.
- **Promotion notifications (Telegram)**: Whenever a role change commits during the `learn` step (`promote`, `rollback`, `retire`, or a new challenger is registered by the candidate lab), the system dispatches a plain-text Telegram message summarizing what happened, model names, evidence numbers (paired $n$, gain and CI), and the date.
- **How to enable notifications**: Notifications are opt-in. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in `backend/.env` to valid Telegram bot credentials (real values; placeholders containing `your_` are treated as unset). If either is unset, notifications are skipped. A notification failure never causes the tick to fail or roll back: any error is logged as a warning with the token masked, and the tick proceeds normally.

### Historical lines: import and backtest

Free historical lines (SBRO archive 2007-08..2023-01-16 with open and close; Kaggle CC0 compilation 2007-08..2025-26 with one line per game) live outside git in `~/ArchetypeNBA-data/raw/` (override the base with `ARCHETYPE_DATA_DIR`). See [`DECISIONS.md`](DECISIONS.md) D-68 and [`QUANT_MODULE.md`](QUANT_MODULE.md) section 14.

- **Re-download** (only if the files are lost; once, politely): the Kaggle zip is a public anonymous download from `https://www.kaggle.com/api/v1/datasets/download/cviaxmiwnptr/nba-betting-data-october-2007-to-june-2024`; SBRO pages are `https://www.sportsbookreviewsonline.com/scoresoddsarchives/nba-odds-YYYY-YY/`, one at a time, several seconds apart, generic User-Agent. Record URL, date and sha256 in the folder's `manifest.json`. Parse with `python -I` only; never execute downloaded files.
- **Import** (needs migration `e9b1d3f5a7c2`, lockstep deploy in section 4 only if the tick code changes; this table is not read by the tick):
  ```bash
  cd backend
  python scripts/import_historical_lines.py --dry-run   # parse + reconcile, read-only transaction, nothing written
  python scripts/import_historical_lines.py             # idempotent upsert into historical_game_line, then commit
  ```
  The report lists rows per source and season, unmatched teams, lines not matched to a `player_game_log` game, final scores that differ from the box score (counted, never dropped), rows matched one day off their source date (only with an identical score), and SBRO/Kaggle agreement. Re-running is safe: rows upsert on `(source, game_date, home_team_id, away_team_id)`.
- **Backtest** (read-only: sets the PostgreSQL transaction read-only, rolls back, parses the raw files directly, so it works before the import and without the migration):
  ```bash
  python scripts/historical_backtest.py [--availability] [--n-boot 1000] [--seed 42] [--no-save]
  ```
  Takes 2 to 5 minutes (one `margin_features` refit per season). Prints a markdown report and saves a copy to `~/ArchetypeNBA-data/reports/historical_backtest_<timestamp>.md`. `--availability` adds the post-game availability upper bound (loads `player_game_log` box scores). From a worktree, export `DATABASE_URL` deliberately (the worktree has no `.env`).

### Weekly View API and Frontend Page

- **Endpoint `GET /api/v1/week?days=7`**: A pure read-only endpoint (no writes to `model_prediction`, `simulated_bet`, or any table) providing scheduled games tipping off within the local day window (`America/Mexico_City`, query param `days` 1 to 14, default 7).
  - Computes on-demand model predictions for the champion Elo model (win probability, expected margin, sigma) and any active shadow challengers.
  - Matches stored market quotes: Pinnacle's de-vigged sharp probability (fair reference), best available price per side with bookmaker key and quote age in minutes.
  - Line-shopping and edge evaluation: computes model edge against Pinnacle fair close, and a read-only "would qualify" candidate flag per side using `analytics.betting_policy.evaluate_candidate` (flat strategy, edge $\ge$ 2 pp, EV $\ge$ 2%) with plain-language skip reasons when not eligible.
  - Official injury report: attaches non-Available players with status and reasons from the latest `injury_report_snapshot` per team, plus snapshot timestamp and a stale flag (older than 36 h). Empty database returns status 200 with `[]`.
- **Frontend page `/week`**: Next.js responsive page organized by day sections with game cards, team logos, model vs market win probability comparison bars, best available odds, candidate paper bet badges, team injury drawers, quote age warnings, day/team filters, and candidate-only toggle. Never gives betting advice (paper trading only). Accessible down to 360 px width.

### Qualitative Gemini AI Layer

- **Configuration location**: Configured in `backend/.env` via `GEMINI_MODEL` (default: `gemini-3.8-flash`) and `GEMINI_FALLBACK_MODEL` (default: `gemini-3.6-flash`).
- **Primary & Fallback Execution**: The qualitative injury analyzer (`app.services.gemini_analyzer.GeminiAnalyzerService`) queries `GEMINI_MODEL`. If the primary model responds with HTTP 404 (model retired or unknown) or HTTP 429 (quota exhaustion or rate limit), it automatically retries once with `GEMINI_FALLBACK_MODEL`. It never retries more than once.
- **Free-Tier Caveat (No Search Grounding)**: Grounding with Google Search is **not available** on the free tier API for these models. The analyzer must not request search grounding.
- **Thinking Tokens & Token Allocation**: `gemini-3.8-flash` spends thinking tokens during structured reasoning; requests allocate a generous `maxOutputTokens` (8,192) to avoid truncation.
- **No Unversioned Aliases**: Aliases such as `gemini-flash-latest` are prohibited because Google hot-swaps underlying model versions without notice, risking uncalibrated shifts in qualitative modifiers.
- **Heuristic Fallback**: If both Gemini models fail or `GEMINI_API_KEY` is unconfigured/empty, the system falls back seamlessly to deterministic rule-based quantitative heuristics (`engine_source="HEURISTIC"`, `model_used=None`).
- **Credential Hygiene**: API keys are supplied via HTTP headers (`x-goog-api-key`) rather than query parameters, and exception logging redacts the API key to guarantee zero key leakage in logs.

## 6. Web services (backend 38921, frontend 38920)

| Action | Command |
|--------|---------|
| Start both, wait for health, open the browser | `powershell -ExecutionPolicy Bypass -File .\scripts\start_services.ps1` (add `-NoBrowser` to skip the browser, `-RunPipeline` to also run the props pipeline `daily_runner.py`, which spends Odds API credits and Gemini quota) |
| Stop both | `powershell -ExecutionPolicy Bypass -File .\scripts\stop_services.ps1` |
| Start at log on (15 s delay) | `powershell -ExecutionPolicy Bypass -File .\scripts\setup_windows_autostart.ps1` (`-TestNow` to try it, `-Unregister` to remove it) |
| Health check | Open `http://127.0.0.1:38921/api/v1/health`; expect `status: ok` and `db_connected: true` |
| Logs | `logs\backend.log`, `logs\frontend.log` |

Notes:

- The backend runs through `scripts/run_backend.bat`, which uses the virtualenv at `.venv` in the repository root. The backend process must be restarted to pick up code changes.
- The frontend is served with `next start`, so it needs `npm run build` first. The API address (`NEXT_PUBLIC_API_BASE`, default `http://localhost:8000`) is inlined at build time; how the production PC sets it for port 38921 is **unverified** (the repository scripts do not set it).
- In development use `python -m uvicorn app.main:app --reload --port 8000` from `backend/` and `npm run dev` (port 3000) from `frontend/`.
- The "shutdown" button in the UI calls `POST /api/v1/system/shutdown`, which only accepts the dashboard's own origin. Routes that spend quota or write data (`/props/run-analysis`, `/props/today`, `/data/update`, `/cluster/init`) refuse requests from other websites (`reject_foreign_origin`), but local scripts are not authenticated: keep the backend bound to `127.0.0.1`.
- The home page (`/`) is the betting dashboard, backed by `GET /api/v1/dashboard/summary` (read-only, 60 s process-local cache). It needs no extra service: the news and roster cards read `~/ArchetypeNBA-data/cache/`, the Telegram card reads `logs/telegram_status.json`, and the timer card runs `systemctl --user show` on Linux and queries Task Scheduler on Windows ([`WINDOWS.md`](WINDOWS.md)).

## 7. Linux and macOS

The project runs in production on WSL2 Ubuntu with **systemd user units** from `scripts/systemd/` (see [`WSL.md`](WSL.md)). This section documents the generic Linux/macOS alternatives for a plain server. The tick is a plain command, stateless and protected by its own lock file, so any scheduler works.

Requirements for any scheduler: run `python backend/scripts/run_tick.py` every 15 minutes with `backend/` as the working directory, with the virtualenv's interpreter, and with the time zone set explicitly (the tick decides "today" with the machine's local zone; the project assumes `America/Mexico_City`).

`run_tick.py --mode {fast|maintenance|all}` (default `all`) selects the steps. `fast` = opening, closing, results, record; `maintenance` = the SportsGameOdds daily capture, OddsPapi and learn; `all` = everything. `maintenance` uses its own lock file (`logs/tick-maintenance.lock`), so it can run in parallel with `fast`.

### Production: systemd user units (WSL)

The production PC runs seven `systemctl --user` units, installed from `scripts/systemd/` into `~/.config/systemd/user/` (copy the files, `systemctl --user daemon-reload`, `systemctl --user enable --now <unit>`, and `loginctl enable-linger $USER` — full commands in [`WSL.md`](WSL.md); the unit files use `%h`-relative paths):

| Unit | Timer | Runs |
|------|-------|------|
| `nba-tick` | every 15 min | `run_tick.py --mode fast` |
| `nba-maintenance` | daily 06:00 | `run_tick.py --mode maintenance` |
| `nba-injuries` | every 30 min | `scripts/fetch_injuries.py` |
| `nba-lineups` | every 10 min | `scripts/log_lineups.py` |
| `nba-backup` | daily 03:30 | `scripts/backup_db_wsl.sh` |
| `nba-news` | every 2 h | `scripts/fetch_news.py` |
| `nba-rosters` | daily 07:00 | `scripts/snapshot_rosters.py` |

### News cache and roster snapshots (dashboard data)

The dashboard reads two files outside git and never fetches from the request path:

| File | Written by | Contents |
|------|-----------|----------|
| `~/ArchetypeNBA-data/cache/news.json` | `nba-news.timer` -> `scripts/fetch_news.py` | Deduplicated headlines (title, link, source, date) plus a per-provider status; RSS and GNews run, NewsAPI stays `disabled` (terms) |
| `~/ArchetypeNBA-data/cache/rosters/YYYY-MM-DD.json` | `nba-rosters.timer` -> `scripts/snapshot_rosters.py` | One `nba_api` `CommonAllPlayers` snapshot per local day; the detector needs two consecutive files before it can report anything |

Manual runs (both accept `--dry-run`, which contacts nothing and writes nothing):

```bash
cd backend && ../.venv/bin/python scripts/fetch_news.py --dry-run
cd backend && ../.venv/bin/python scripts/snapshot_rosters.py --dry-run
cd backend && ../.venv/bin/python scripts/snapshot_rosters.py --force   # replace today's snapshot
```

A missing cache is reported by the dashboard as `unavailable`, never as empty content; the tick does not depend on either file. `systemctl --user list-timers nba-news.timer nba-rosters.timer` shows the next runs, and the dashboard "Scheduled tasks" card shows the same countdowns.

### cron (generic Linux server)

```
TZ=America/Mexico_City
*/15 * * * * cd /opt/ArchetypeNBA/backend && ./.venv/bin/python -u scripts/run_tick.py >/dev/null 2>>../logs/tick.stderr.log
```

The tick writes `logs/tick.log` itself; stderr is kept only for crashes before logging starts. Some cron implementations ignore a `TZ=` line; if so, prefix the command with `TZ=America/Mexico_City` or set the system zone.

### systemd timer (system-wide, generic Linux server)

> This `/etc/systemd/system` + `sudo` form is the generic Linux-server variant. The production PC does **not** use it: it runs the `scripts/systemd/` **user** units above (no `sudo`, `%h` paths). The cron example above runs `run_tick.py` with no `--mode`, so it defaults to `all` (every step, every 15 minutes); the production WSL setup instead splits fast vs maintenance across two timers — a generic server that wants the same split needs a second timer for `--mode maintenance`.

`/etc/systemd/system/nba-tick.service`:

```
[Unit]
Description=ArchetypeNBA tick
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=oneshot
User=nba
WorkingDirectory=/opt/ArchetypeNBA/backend
Environment=TZ=America/Mexico_City
ExecStart=/opt/ArchetypeNBA/backend/.venv/bin/python -u scripts/run_tick.py
TimeoutStartSec=600
```

`/etc/systemd/system/nba-tick.timer`:

```
[Unit]
Description=Run the ArchetypeNBA tick every 15 minutes

[Timer]
OnCalendar=*:0/15
AccuracySec=30s

[Install]
WantedBy=timers.target
```

Enable and inspect:

```
sudo systemctl daemon-reload
sudo systemctl enable --now nba-tick.timer
systemctl list-timers nba-tick.timer
journalctl -u nba-tick.service -n 50
```

Pause with `sudo systemctl stop nba-tick.timer`, resume with `sudo systemctl start nba-tick.timer`. The `oneshot` service cannot overlap itself, and the lock file covers manual runs. The mirror of "only while logged on" does not exist here: a server ticks around the clock, which only helps capture. Do not register the tick on two machines.

## 8. Moving to another machine

Short form: pause and unregister on the old machine, export the database and `.env` through a secure channel (never git or chat), restore on the new machine, then register the tick there. The full procedure, with the cutover order, rollback and troubleshooting, is in [`DB_TRANSFER.md`](DB_TRANSFER.md); installation on the new machine is in [`SETUP.md`](SETUP.md). The scheduler examples in section 7 are system-wide; `DB_TRANSFER.md` (step 8) shows user-level variants (a systemd user timer with linger, a macOS launchd agent).

## 9. Backups

In WSL a systemd timer does this daily (`nba-backup.timer` -> `scripts/backup_db_wsl.sh`: export, verify, keep the newest 7 in `~/ArchetypeNBA-backups`); copy that folder to an external drive now and then. The manual procedure below still applies.

The database is the system's memory: odds that were not captured cannot be recovered on a free plan. Take an export every week; it is safe while the tick runs (a consistent snapshot):

```
cd backend
python scripts/db_transfer.py export
python scripts/db_transfer.py verify <path printed by export>.dump
```

`export` writes `<name>.dump` and `<name>.manifest.json` (exact row count of every table, sha256, Alembic revision) to `ArchetypeNBA-backups/`, a sibling folder of the repository; it refuses to write inside the repository, and `*.dump`, `*.manifest.json` and `backups/` are git-ignored. Copy both files to another disk or to private cloud storage. Old exports are never pruned automatically. Measured on 2026-10-26: the 229 MB database exported to a 17.3 MB dump (21 tables, 831,058 rows). Dumps and `.env` files never go in git or in chat. To restore, schedule the export or move machines, see [`DB_TRANSFER.md`](DB_TRANSFER.md) (sections 4 and 7).

## 10. Secrets and logs

| Item | Rule |
|------|------|
| `backend/.env` | Never committed; holds the database URL and API keys |
| Odds API key | The `apiKey` query parameter shows up in HTTP client INFO logs, so the `httpx` logger is set to WARNING; if you add logging, keep it that way and search a log for `apiKey` after any change |
| Database dumps | Never committed |

## 11. Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| A console window flashes and steals focus | The tick is launched with `python.exe` or a hidden PowerShell | Re-register with `register_tick_task.ps1` (it picks `pythonw.exe`); verify with a process watcher |
| `LastTaskResult` is `1` | A step errored | Read the first `[error]` line in `logs\tick.log` ([section 1](#when-a-tick-fails)) |
| No ticks in the log for hours | PC off or asleep; user logged off; task disabled; no network | `Get-ScheduledTask -TaskName NBA-Odds-Tick` (state `Ready`); log in; the task never wakes the PC |
| `missed closing lines: N` | The PC was off or no tick ran near tip-off | Nothing can recover them; keep the PC on at game time |
| Exporting `DATABASE_URL` in the shell has no effect | `config.py` loads `backend/.env` with `override=True`; the file wins | Edit the file, or run from a checkout that has no `.env`; tests and experiments that must not touch the real database need an explicit guard |
| `ModuleNotFoundError: No module named 'psycopg'` (or another missing package) | An old checkout or a stale virtualenv: the code uses the psycopg 3 driver (`postgresql+psycopg://`), which `backend/requirements.txt` has declared since PR #18 | Re-run `pip install -r backend/requirements.txt` in the virtualenv that runs the tick and the scripts |
| `password authentication failed for user "postgres"` | The default URL in `config.py` is used because `backend/.env` is missing or wrong (for example in a worktree) | Create or fix `backend/.env` |
| `no champion registered` or "model_version elo_538 1.1 is not registered" | Fresh database without the Elo champion | `cd backend; python scripts/backfill_elo.py --evaluate --register` |
| `alembic current` is not the head, or new code errors on a missing column | A migration was not applied | Follow [section 4](#4-lockstep-schema-deploy) |
| The season selector shows an empty 2026-27 | A season row for upcoming games exists with no player stats | `/api/v1/seasons` hides it unless it is active; never flip `is_active` casually: it drives the frontend default |
| `Season.id` order looks wrong | `season.id` is not chronological (2023-24 is id 1) | Order by `season_label` |
| Junk teams (`EST`, `WST`, `MAC`) or old abbreviations (`NJN`, `NOH`, `NOK`, `SEA`) | Historical data | Elo folds the old abbreviations onto the current franchise and counts only NBA game types 2, 4, 5, 6 |
| A postponed game costs one `nba_api` call every tick | Unresolved games are retried for up to 14 days | Known ([`ROADMAP.md`](ROADMAP.md)); free, but noisy |
| CLV coverage is low | Books move lines; the PC missed closings (35% of bets had a CLV on 2026-10-26) | Expected; read [`QUANT_MODULE.md`](QUANT_MODULE.md), section 7 |
| `nba_api` is slow or returns nothing | It can be slow or block datacenter IPs; calls use 30 to 45 second timeouts | Run from a residential connection; the next tick retries |
| `model_lab.py --register` or `propose` refuses | Missing `--confirm-database`, or 3 challengers are already active | Pass the database name; retire one first |
| Challenger rows show `challenger_error` or `challenger_unusable` in the record step | A challenger failed to load or predict | The champion is unaffected (it is committed first); read the traceback, then `model_league.py retire <id> --reason "..."` if it is broken |
| Backend serves old code after a pull | The process was not restarted | `stop_services.ps1` then `start_services.ps1` |
| Pages cannot reach the API | Ports differ: scripts use 38921 and 38920; the dev defaults are 8000 and 3000 | Match `NEXT_PUBLIC_API_BASE` to the backend you started |
| A scheduled run wrote UTF-16 logs or exit code 1 despite success | Wrapping Python in PowerShell mangles stderr (seen during the first registration) | The task runs Python directly; do not add a PowerShell wrapper |
| `git` prints LF to CRLF warnings on Windows | `core.autocrlf=true` | Noise |
| Code merged but a tick used old behavior | The tick runs the main checkout, which was not updated | `git pull` in the production checkout (between ticks) |

## Next step

New to the project? [`SETUP.md`](SETUP.md). Understanding what the numbers mean: [`QUANT_MODULE.md`](QUANT_MODULE.md).
