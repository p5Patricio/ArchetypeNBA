# Native Windows scheduler

Objective: run the seven scheduled jobs on native Windows so production can leave WSL.
Branch: `feat/windows-scheduler` (worktree `../ArchetypeNBA-worktrees/windows-scheduler`). Delivery: `ask-on-risk`. Runner: `python -m pytest tests -q -p no:cacheprovider` from `backend/`.

## Specs

- **S1** The seven systemd timers get one Windows task each, with the same schedule and time limit. A test compares both definitions.
- **S2** Jobs never show a window (AGENTS.md rule 4), keep their output in `logs/<job>.log`, and are killed with their children when they exceed the time limit.
- **S3** The dashboard shows last run, next run and last result from Task Scheduler. Linux behavior does not change. Missing values stay missing.
- **S4** Telegram status writes are serialized between processes on Windows, as `fcntl` does on Linux.
- **S5** `backup_db.py` does what `backup_db_wsl.sh` does: export, verify, keep the newest `BACKUP_KEEP` (7) automatic dumps, never touch hand-named ones.
- **S6** Registering tasks on the machine is a separate step that needs the owner's approval.

## Tasks

| ID | Specs | Route | Status |
|----|-------|-------|--------|
| T1 | S1 S2 S6 | inline | done |
| T2 | S3 | inline | done |
| T3 | S4 | inline | done |
| T4 | S5 | inline | done |
| T5 | all | docs, inline | done |

## Log

- L1 (2026-12-22, owner): "Pues eliminaremos WSL. Al menos el Ubuntu, porque Docker sí lo utilizó."
- L2 (2026-12-23, owner): "Sí, arrancá" to adapting ArchetypeNBA to Windows in a new branch.
- L3 Baseline on Windows: 1239 passed, 7 failed (1 known on Linux too, 4 timeouts under load that pass alone, 2 POSIX permission assertions).
- L4 (2026-12-23) Full suite on Windows, four shards: 1271 passed, 1 skipped, 1 failed (`test_populated_league_returns_full_structure`, also fails on Linux). The seven definitions pass Task Scheduler validation (validate-only, nothing registered). A real `nba-backup` run through `pythonw.exe` exported and verified 1,803,997 rows and opened no window.
- Next: independent verification, then the cutover in `docs/WINDOWS.md` with the owner's approval.
- L5 (2026-12-23) Independent verification: S1 and S3-S6 pass; S2 had one blocker, a job was skipped when its log needed rotation while another program had it open. Fixed test-first, together with the slow wrapper import, task priority, culture-dependent dates, and backup pruning errors.
- L6 (2026-12-23) Full suite after the fix, six parts, PC under other load: 1275 passed, 1 skipped, 4 failed. One is the known league test. Three are 15 s timeouts of `test_dashboard_scripts_offer_offline_help`; that file alone passes 13 of 13, with calls of up to 14.2 s.
- Follow-up: `app/services/__init__.py` imports sklearn, so every scheduled script spends about 12 s starting on this PC under load. Lazy imports there would fix both the timeouts and that cost.
- Accepted: six tasks wait for the network (Linux only does for two); ending only the wrapper process leaves its job running until it finishes.
- L7 (2026-12-23, owner): "Sí, pasalos". Cutover done: WSL timers and services stopped at 00:58, final dump restored with 31 tables and 1,805,507 rows matching, 1,155 data and backup files identical, seven tasks registered. Six ran through Task Scheduler with result 0 and no window; `nba-maintenance` only had a dry run and is first due at 06:00.
- L8 (2026-12-23) Background processes ran about three times slower on the efficiency cores. `app/windows_power.py` fixes it: dashboard summary from 22.4 s to 8.8 s. Final suite: 1280 passed, 1 skipped, 1 failed (the known league test).
- Pending: first real `nba-maintenance` run, and a Windows restart to confirm the logon launcher.
