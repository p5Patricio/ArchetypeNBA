# Running on native Windows

Production setup since 2026-12-23. It replaced the one in [`WSL.md`](WSL.md).

- Database: `nba_platform` on the Windows PostgreSQL 18 service, port 5432.
- Web services: `scripts/start_services.ps1` (API on 38921, page on 38920), started at logon by `NBAAnalyticsStartup.vbs` in the Startup folder. `scripts/stop_services.ps1` stops them.
- After changing the frontend, set `NEXT_PUBLIC_API_BASE=http://127.0.0.1:38921` and run `npm run build` in `frontend/`. The address is fixed at build time.

## Scheduled jobs

`backend/app/windows_tasks.py` holds one table with the seven jobs. Schedules and time limits are the same as in `scripts/systemd/`, and a test fails when the two definitions differ.

| Task (`\ArchetypeNBA\...`) | Schedule | Time limit |
|---|---|---|
| `nba-tick` | every 15 min | 10 min |
| `nba-maintenance` | daily 06:00 | 15 min |
| `nba-injuries` | every 30 min | 2 min |
| `nba-lineups` | every 10 min | 2 min |
| `nba-backup` | daily 03:30 | 15 min |
| `nba-news` | every 2 h | 2 min |
| `nba-rosters` | daily 07:00 | 2 min |

Run these from `backend/` with the project environment, which must be in the repository root (`..\.venv\Scripts\python.exe`; `run_backend.bat` uses it too):

| Goal | Command |
|---|---|
| Print the definitions, change nothing | `python scripts/windows_tasks.py register --dry-run` |
| Create or replace the tasks | `python scripts/windows_tasks.py register` |
| Delete the tasks | `python scripts/windows_tasks.py unregister` |
| Run one job now (PowerShell, after registering) | `Start-ScheduledTask -TaskPath '\ArchetypeNBA\' -TaskName nba-tick` |
| Pause one task (PowerShell) | `Disable-ScheduledTask -TaskPath '\ArchetypeNBA\' -TaskName nba-tick` |

- Tasks run while the user is logged on. A daily run missed while the PC was off starts as soon as possible.
- Task Scheduler calls `pythonw.exe`, and the job runs as a hidden child, so no window appears.
- Prefer `Start-ScheduledTask` over `python scripts/windows_tasks.py run nba-tick` for a manual run: the task never overlaps itself, and two overlapping runs overwrite each other's log lines.
- All jobs except the backup wait for a network connection; in WSL only news and rosters do.
- Output goes to `logs/<job>.log` (rotated once at 2 MB). If another program locks that file, the run writes to `logs/<job>.<pid>.log`. `nba-tick` also keeps `logs/tick.log`.
- Windows may keep processes without a window on the efficiency cores, about three times slower on the production PC. `app/windows_power.py` opts out: `run_job` calls it for each job and `app/main.py` for the API server.
- A job over its time limit is killed together with its children and exits with code 124. The dashboard shows it as `timeout`.
- `scripts/register_tick_task.ps1` is the older single-task setup. Do not register both.

## Backups

`nba-backup` runs `scripts/backup_db.py`: export, verify, then keep the newest 7 automatic dumps in `~/ArchetypeNBA-backups`. `BACKUP_DIR` and `BACKUP_KEEP` override the defaults. Hand-named dumps are never deleted.

## Cutover from WSL (done on 2026-12-23)

Two active schedulers would spend the same API quota twice and split the data, so WSL stops first.

1. In WSL: `systemctl --user disable --now nba-{tick,maintenance,injuries,lineups,backup,news,rosters}.timer`, then `scripts/stop_services_wsl.sh`. Check that no job is still running.
2. In WSL: `python scripts/db_transfer.py export`. Import that dump on Windows with `python scripts/db_transfer.py import --dump FILE` (see [`DB_TRANSFER.md`](DB_TRANSFER.md)); it compares every table.
3. Copy `~/ArchetypeNBA-data` and `~/ArchetypeNBA-backups` to the Windows user folder, and the `logs/*.jsonl` and `logs/telegram_status.json` files to `logs/`.
4. On Windows: `python scripts/run_tick.py --dry-run`, then `python scripts/windows_tasks.py register`.
5. Move `NBAAnalyticsWSL.vbs` out of the Startup folder and run `scripts/setup_windows_autostart.ps1`.

To go back: `python scripts/windows_tasks.py unregister`, move the data back the same way, and enable the timers in WSL.
