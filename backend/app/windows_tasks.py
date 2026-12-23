"""Scheduled jobs on native Windows: the Task Scheduler counterpart of ``scripts/systemd/``.

Task Scheduler starts ``pythonw.exe scripts/windows_tasks.py run <job>``. pythonw has no console, so nothing
flashes on screen; the job itself runs as a hidden child whose output goes to ``logs/<job>.log``.

This module stays outside ``app.services`` on purpose: importing that package loads pandas and sklearn, several
seconds that every scheduled run would pay twice.
"""
from dataclasses import dataclass
from datetime import datetime
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from typing import Callable, Dict, List, Optional, TextIO, Tuple
from xml.sax.saxutils import escape

BACKEND_DIR = Path(__file__).resolve().parents[1]
LOGS_DIR = BACKEND_DIR.parent / "logs"
TASK_FOLDER = "\\ArchetypeNBA\\"
TIMEOUT_EXIT_CODE = 124
MAX_LOG_BYTES = 2 * 1024 * 1024
# Any past midnight works: it only anchors repetitions to the clock (:00, :15, ...), as OnCalendar does.
_ANCHOR_DATE = "2026-01-01"


@dataclass(frozen=True)
class ScheduledJob:
    name: str
    script: str
    args: Tuple[str, ...] = ()
    timeout_seconds: int = 120
    every_minutes: Optional[int] = None
    daily_at: Optional[str] = None  # "HH:MM", local time
    needs_network: bool = True


# Same order as scheduler_status.TIMER_NAMES; tests compare each entry with its systemd unit.
JOBS: Tuple[ScheduledJob, ...] = (
    ScheduledJob("nba-tick", "run_tick.py", ("--mode", "fast"), 600, every_minutes=15),
    ScheduledJob("nba-maintenance", "run_tick.py", ("--mode", "maintenance"), 900, daily_at="06:00"),
    ScheduledJob("nba-injuries", "fetch_injuries.py", every_minutes=30),
    ScheduledJob("nba-lineups", "log_lineups.py", every_minutes=10),
    ScheduledJob("nba-backup", "backup_db.py", timeout_seconds=900, daily_at="03:30", needs_network=False),
    ScheduledJob("nba-news", "fetch_news.py", every_minutes=120),
    ScheduledJob("nba-rosters", "snapshot_rosters.py", daily_at="07:00"),
)


def get_job(name: str) -> ScheduledJob:
    for job in JOBS:
        if job.name == name:
            return job
    raise KeyError(name)


def _trigger_xml(job: ScheduledJob) -> str:
    if job.daily_at:
        return (
            f"<CalendarTrigger><StartBoundary>{_ANCHOR_DATE}T{job.daily_at}:00</StartBoundary><Enabled>true</Enabled>"
            "<ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay></CalendarTrigger>"
        )
    return (
        f"<TimeTrigger><Repetition><Interval>PT{job.every_minutes}M</Interval>"
        "<StopAtDurationEnd>false</StopAtDurationEnd></Repetition>"
        f"<StartBoundary>{_ANCHOR_DATE}T00:00:00</StartBoundary><Enabled>true</Enabled></TimeTrigger>"
    )


def build_task_xml(job: ScheduledJob, *, user: str, pythonw: Path, backend_dir: Path = BACKEND_DIR) -> str:
    arguments = f'"{backend_dir / "scripts" / "windows_tasks.py"}" run {job.name}'
    # run_job enforces the time limit and kills the children; this one is only a safety net above it.
    limit_minutes = job.timeout_seconds // 60 + 5
    return f"""<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>ArchetypeNBA scheduled job {job.name}</Description></RegistrationInfo>
  <Triggers>{_trigger_xml(job)}</Triggers>
  <Principals>
    <Principal id="Author">
      <UserId>{escape(user)}</UserId>
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <RunOnlyIfNetworkAvailable>{str(job.needs_network).lower()}</RunOnlyIfNetworkAvailable>
    <Hidden>true</Hidden>
    <Priority>5</Priority>
    <ExecutionTimeLimit>PT{limit_minutes}M</ExecutionTimeLimit>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>{escape(str(pythonw))}</Command>
      <Arguments>{escape(arguments)}</Arguments>
      <WorkingDirectory>{escape(str(backend_dir))}</WorkingDirectory>
    </Exec>
  </Actions>
</Task>
"""


def _schtasks(command: List[str], runner: Callable) -> None:
    completed = runner(["schtasks", *command], capture_output=True, text=True, errors="replace", check=False)
    if completed.returncode != 0:
        name = command[command.index("/TN") + 1]
        raise RuntimeError(f"{name}: {(completed.stderr or completed.stdout or 'schtasks failed').strip()}")


def register_tasks(*, user: str, pythonw: Path, runner: Callable = subprocess.run) -> None:
    """Create or replace every task. Stops at the first error."""
    with tempfile.TemporaryDirectory() as folder:
        for job in JOBS:
            path = Path(folder) / f"{job.name}.xml"
            path.write_text(build_task_xml(job, user=user, pythonw=pythonw), encoding="utf-16")
            _schtasks(["/Create", "/TN", TASK_FOLDER + job.name, "/XML", str(path), "/F"], runner)


def unregister_tasks(*, runner: Callable = subprocess.run) -> None:
    for job in JOBS:
        _schtasks(["/Delete", "/TN", TASK_FOLDER + job.name, "/F"], runner)


def _python_command() -> Tuple[str, Dict[str, str]]:
    """Interpreter for a job (python.exe, because scripts that print need a real stdout) and its extra environment.

    On Windows a virtualenv python.exe only launches the base interpreter as a second process. Start the base one
    directly, as multiprocessing does, so that its handle is the job itself.
    """
    if os.name != "nt":
        return sys.executable, {}
    base = Path(getattr(sys, "_base_executable", sys.executable)).with_name("python.exe")
    return str(base), {"__PYVENV_LAUNCHER__": str(Path(sys.executable).with_name("python.exe"))}


def _use_full_speed(process: subprocess.Popen) -> None:
    """Opt out of power throttling.

    Windows treats what Task Scheduler starts as background work and keeps it on the efficiency cores, about three
    times slower on the production PC. Children do not inherit the setting. Failing to set it only costs speed.
    """
    if os.name != "nt":
        return
    import ctypes
    from ctypes import wintypes

    class PowerThrottlingState(ctypes.Structure):
        _fields_ = [("Version", wintypes.ULONG), ("ControlMask", wintypes.ULONG), ("StateMask", wintypes.ULONG)]

    process_power_throttling, execution_speed = 4, 1
    state = PowerThrottlingState(1, execution_speed, 0)
    set_information = ctypes.WinDLL("kernel32").SetProcessInformation
    set_information.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    set_information(int(process._handle), process_power_throttling, ctypes.byref(state), ctypes.sizeof(state))


def _kill_tree(process: subprocess.Popen) -> None:
    if os.name == "nt":  # killing only the direct child would leave its own children alive
        subprocess.run(
            ["taskkill", "/PID", str(process.pid), "/T", "/F"],
            capture_output=True,
            check=False,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
    else:
        os.killpg(process.pid, 9)
    process.wait()


def _open_log(logs_dir: Path, name: str) -> TextIO:
    """Open the job log. A log held by another program must never stop the job."""
    logs_dir.mkdir(parents=True, exist_ok=True)
    path = logs_dir / f"{name}.log"
    try:
        if path.exists() and path.stat().st_size > MAX_LOG_BYTES:
            os.replace(path, path.with_name(path.name + ".1"))
    except OSError:
        pass  # someone is reading it: keep appending and rotate on a later run
    try:
        return path.open("a", encoding="utf-8")
    except OSError:
        return (logs_dir / f"{name}.{os.getpid()}.log").open("a", encoding="utf-8")


def run_job(job: ScheduledJob, *, backend_dir: Path = BACKEND_DIR, logs_dir: Path = LOGS_DIR) -> int:
    """Run one job hidden, append its output to ``<logs_dir>/<job>.log`` and return its exit code."""
    with _open_log(logs_dir, job.name) as log:
        def note(message: str) -> None:
            log.write(f"{datetime.now():%Y-%m-%d %H:%M:%S} [{job.name}] {message}\n")
            log.flush()

        note("start")
        python, extra_env = _python_command()
        process = subprocess.Popen(
            [python, "-u", str(backend_dir / "scripts" / job.script), *job.args],
            cwd=backend_dir,
            env={**os.environ, **extra_env, "PYTHONUTF8": "1"},
            stdin=subprocess.DEVNULL,
            stdout=log,
            stderr=subprocess.STDOUT,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            start_new_session=os.name != "nt",
        )
        _use_full_speed(process)
        try:
            code = process.wait(timeout=job.timeout_seconds)
        except subprocess.TimeoutExpired:
            _kill_tree(process)
            code = TIMEOUT_EXIT_CODE
            note(f"killed after the {job.timeout_seconds} s time limit")
        note(f"exit {code}")
    return code
