"""Read-only scheduled job status (systemd user timers or Windows Task Scheduler) and the latest locally recorded odds quota."""
from collections import deque
from datetime import datetime, timezone
import json
import os
import re
import subprocess
from pathlib import Path
from typing import Callable, Optional

from sqlmodel import Session, select

from app.models import OddsSnapshotCapture

TIMER_NAMES = (
    "nba-tick",
    "nba-maintenance",
    "nba-injuries",
    "nba-lineups",
    "nba-backup",
    "nba-news",
    "nba-rosters",
)
PROPERTIES = "NextElapseUSecRealtime,LastTriggerUSec,Result,ActiveState,LoadState"
WINDOWS_QUERY = r"""
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function Iso($d) { if ($d -and $d.Year -gt 2000) { $d.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ', [cultureinfo]::InvariantCulture) } }
Get-ScheduledTask | Where-Object TaskPath -eq '\ArchetypeNBA\' | ForEach-Object {
  $i = $_ | Get-ScheduledTaskInfo
  [pscustomobject]@{ name = $_.TaskName; state = $_.State.ToString(); last_run = Iso $i.LastRunTime
    next_run = Iso $i.NextRunTime; result = [int64]$i.LastTaskResult }
} | ConvertTo-Json -Compress
"""
# LastTaskResult: 0x41301 while the task runs, 0x41303 before its first run. Neither is a result.
WINDOWS_NO_RESULT = {267009, 267011}
WINDOWS_RESULTS = {0: "success", 124: "timeout"}  # 124: windows_tasks.TIMEOUT_EXIT_CODE


class SchedulerUnavailable(Exception):
    """The host cannot provide the state of its scheduler."""


def _is_windows() -> bool:
    return os.name == "nt"


def _unit_present(properties: Optional[dict[str, str]]) -> bool:
    """A unit exists when any property was returned and systemd did not report not-found."""
    if not properties:
        return False
    return properties.get("LoadState") != "not-found"


def _properties(output: str) -> dict[str, str]:
    result = {}
    for line in output.splitlines():
        if "=" in line:
            key, value = line.split("=", 1)
            result[key] = value.strip()
    return result


def _show_systemd(unit: str, runner: Optional[Callable] = None) -> Optional[dict[str, str]]:
    command = ["systemctl", "--user", "show", unit, "-p", PROPERTIES]
    runner = runner or subprocess.run
    try:
        completed = runner(
            command,
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
            shell=False,
        )
    except (FileNotFoundError, PermissionError) as exc:
        raise SchedulerUnavailable("systemctl unavailable") from exc
    except subprocess.TimeoutExpired as exc:
        raise SchedulerUnavailable("systemctl timed out") from exc
    if completed.returncode != 0:
        return None
    return _properties(completed.stdout or "")


def parse_systemd_timestamp(value: Optional[str]) -> Optional[str]:
    """Convert systemd's display timestamp to ISO without guessing a named local zone."""
    if not value or value.strip().casefold() in {"n/a", "none", "0"}:
        return None
    text = value.strip()
    text = re.sub(r"^[A-Za-z]{3,9}\s+(?=\d{4}-\d{2}-\d{2})", "", text)
    try:
        parsed = datetime.strptime(text, "%Y-%m-%d %H:%M:%S %Z")
    except ValueError:
        try:
            parsed = datetime.fromisoformat(text)
        except ValueError:
            return None
    if text.endswith((" UTC", " GMT")):
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.isoformat()


def latest_odds_credits(log_path: Optional[str | Path] = None) -> Optional[int]:
    """Read the latest persisted Odds API quota log line; never call the paid API."""
    path = Path(log_path) if log_path is not None else Path(__file__).resolve().parents[3] / "logs" / "tick.log"
    try:
        with path.open("r", encoding="utf-8", errors="replace") as handle:
            lines = deque(handle, maxlen=250)
    except OSError:
        return None
    pattern = re.compile(r"OddsApiService:\s+Quota Remaining:\s*(\d+)\s+requests")
    for line in reversed(lines):
        match = pattern.search(line)
        if match:
            return int(match.group(1))
    return None


def _latest_capture(session: Optional[Session]) -> Optional[dict]:
    if session is None:
        return None
    capture = session.execute(
        select(OddsSnapshotCapture).order_by(
            OddsSnapshotCapture.captured_at.desc(), OddsSnapshotCapture.id.desc()
        )
    ).scalars().first()
    if capture is None:
        return None
    return {
        "kind": capture.kind,
        "captured_at": capture.captured_at.isoformat() if capture.captured_at else None,
        "credits_spent": capture.credits_spent,
        "quotes_seen": capture.quotes_seen,
        "quotes_inserted": capture.quotes_inserted,
    }


def _windows_timers(runner: Callable) -> list[dict]:
    """Task Scheduler state in the same shape and vocabulary as the systemd timers."""
    try:
        completed = runner(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", WINDOWS_QUERY],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
            shell=False,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    except OSError as exc:
        raise SchedulerUnavailable("Task Scheduler unavailable") from exc
    except subprocess.TimeoutExpired as exc:
        raise SchedulerUnavailable("Task Scheduler timed out") from exc
    if completed.returncode != 0:
        raise SchedulerUnavailable("Task Scheduler query failed")
    try:
        tasks = json.loads(completed.stdout or "[]")
    except ValueError as exc:
        raise SchedulerUnavailable("Task Scheduler answer is not valid") from exc
    by_name = {task["name"]: task for task in (tasks if isinstance(tasks, list) else [tasks])}

    timers = []
    for name in TIMER_NAMES:
        task = by_name.get(name)
        result = task["result"] if task else None
        timers.append(
            {
                "name": name,
                "status": "ok" if task else "unavailable",
                "reason": None if task else "unit_not_found",
                "last_run": parse_systemd_timestamp(task["last_run"]) if task else None,
                "next_run": parse_systemd_timestamp(task["next_run"]) if task else None,
                "last_result": (
                    None if task is None or result in WINDOWS_NO_RESULT else WINDOWS_RESULTS.get(result, "exit-code")
                ),
                "timer_active_state": ("inactive" if task["state"] == "Disabled" else "active") if task else None,
                "service_active_state": ("activating" if task["state"] == "Running" else "inactive") if task else None,
            }
        )
    return timers


def get_scheduler_status(
    *,
    session: Optional[Session] = None,
    runner: Optional[Callable] = None,
) -> dict:
    """Read every scheduled job with short subprocess timeouts."""
    runner = runner or subprocess.run
    if _is_windows():
        return {"timers": _windows_timers(runner), "last_capture": _latest_capture(session)}
    timers = []
    for name in TIMER_NAMES:
        timer = _show_systemd(f"{name}.timer", runner)
        service = _show_systemd(f"{name}.service", runner)
        # systemctl show returns rc=0 plus LoadState=not-found for a missing unit; older
        # systemd versions may omit LoadState entirely while still returning valid properties.
        timer_present = _unit_present(timer)
        service_present = _unit_present(service)
        available = timer_present and service_present
        missing_unit = (
            (timer is not None and timer.get("LoadState") == "not-found")
            or (service is not None and service.get("LoadState") == "not-found")
        )
        timers.append(
            {
                "name": name,
                "status": "ok" if available else "unavailable",
                "reason": "unit_not_found" if missing_unit else (None if available else "systemctl_error"),
                "last_run": parse_systemd_timestamp(timer.get("LastTriggerUSec")) if timer_present else None,
                "next_run": parse_systemd_timestamp(timer.get("NextElapseUSecRealtime")) if timer_present else None,
                "last_result": service.get("Result") if service_present else None,
                "timer_active_state": timer.get("ActiveState") if timer_present else None,
                "service_active_state": service.get("ActiveState") if service_present else None,
            }
        )
    return {"timers": timers, "last_capture": _latest_capture(session)}
