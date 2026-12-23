import json
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

from app import windows_tasks
from app.services import scheduler_status
from app.windows_tasks import ScheduledJob

UNIT_DIR = Path(__file__).resolve().parents[2] / "scripts" / "systemd"
NS = {"t": "http://schemas.microsoft.com/windows/2004/02/mit/task"}


def _on_calendar(job):
    if job.daily_at:
        return f"*-*-* {job.daily_at}:00"
    if job.every_minutes % 60 == 0:
        return f"*-*-* 00/{job.every_minutes // 60}:00:00"
    return f"*:0/{job.every_minutes}"


def _xml(name):
    text = windows_tasks.build_task_xml(
        windows_tasks.get_job(name), user="PC\\Ana & Co", pythonw=Path("C:/p y/pythonw.exe"), backend_dir=Path("C:/repo/backend")
    )
    return ET.fromstring(text.split("?>", 1)[1])


def test_jobs_cover_every_timer_shown_on_the_dashboard():
    assert [job.name for job in windows_tasks.JOBS] == list(scheduler_status.TIMER_NAMES)


@pytest.mark.parametrize("job", windows_tasks.JOBS, ids=lambda job: job.name)
def test_job_matches_its_systemd_unit(job):
    timer = (UNIT_DIR / f"{job.name}.timer").read_text(encoding="utf-8")
    service = (UNIT_DIR / f"{job.name}.service").read_text(encoding="utf-8")

    assert f"OnCalendar={_on_calendar(job)}\n" in timer
    assert f"TimeoutStartSec={job.timeout_seconds}\n" in service
    if job.name != "nba-backup":  # Linux runs a shell script for this one
        assert re.search(rf"scripts/{re.escape(' '.join((job.script, *job.args)))}$", service, re.MULTILINE)
    assert (windows_tasks.BACKEND_DIR / "scripts" / job.script).is_file()


def test_repeating_task_is_aligned_to_the_clock_and_never_ends():
    root = _xml("nba-tick")
    trigger = root.find("t:Triggers/t:TimeTrigger", NS)

    assert trigger.findtext("t:StartBoundary", namespaces=NS).endswith("T00:00:00")
    assert trigger.findtext("t:Repetition/t:Interval", namespaces=NS) == "PT15M"
    assert trigger.find("t:Repetition/t:Duration", NS) is None


def test_daily_task_runs_at_its_hour_and_catches_up_when_missed():
    root = _xml("nba-backup")
    trigger = root.find("t:Triggers/t:CalendarTrigger", NS)

    assert trigger.findtext("t:StartBoundary", namespaces=NS).endswith("T03:30:00")
    assert trigger.findtext("t:ScheduleByDay/t:DaysInterval", namespaces=NS) == "1"
    assert root.findtext("t:Settings/t:StartWhenAvailable", namespaces=NS) == "true"


def test_task_action_uses_pythonw_and_never_overlaps():
    root = _xml("nba-tick")

    assert root.findtext("t:Actions/t:Exec/t:Command", namespaces=NS) == str(Path("C:/p y/pythonw.exe"))
    assert root.findtext("t:Actions/t:Exec/t:Arguments", namespaces=NS) == (
        f'"{Path("C:/repo/backend/scripts/windows_tasks.py")}" run nba-tick'
    )
    assert root.findtext("t:Principals/t:Principal/t:UserId", namespaces=NS) == "PC\\Ana & Co"
    assert root.findtext("t:Settings/t:MultipleInstancesPolicy", namespaces=NS) == "IgnoreNew"
    # The default (7) also lowers disk and memory priority, too slow for the two-minute jobs.
    assert root.findtext("t:Settings/t:Priority", namespaces=NS) == "5"


def test_only_the_local_backup_runs_without_network():
    offline = [
        job.name
        for job in windows_tasks.JOBS
        if _xml(job.name).findtext("t:Settings/t:RunOnlyIfNetworkAvailable", namespaces=NS) == "false"
    ]
    assert offline == ["nba-backup"]


def _job(tmp_path, body, timeout=30):
    scripts = tmp_path / "scripts"
    scripts.mkdir()
    (scripts / "job.py").write_text(body, encoding="utf-8")
    return ScheduledJob("nba-test", "job.py", timeout_seconds=timeout, every_minutes=15)


def test_run_job_keeps_output_and_exit_code(tmp_path):
    job = _job(tmp_path, "import sys\nprint('señal', sys.argv[1:])\nprint('bad', file=sys.stderr)\nsys.exit(3)\n")

    code = windows_tasks.run_job(job, backend_dir=tmp_path, logs_dir=tmp_path / "logs")

    log = (tmp_path / "logs" / "nba-test.log").read_text(encoding="utf-8")
    assert code == 3
    assert "señal []" in log
    assert "bad" in log


PROBE = """
import ctypes, json, sys
from ctypes import wintypes

class State(ctypes.Structure):
    _fields_ = [("Version", wintypes.ULONG), ("ControlMask", wintypes.ULONG), ("StateMask", wintypes.ULONG)]

state = State(1, 0, 0)
get = ctypes.WinDLL("kernel32").GetProcessInformation
get.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
assert get(wintypes.HANDLE(-1), 4, ctypes.byref(state), ctypes.sizeof(state))
print("PROBE" + json.dumps([sys.prefix, state.ControlMask, state.StateMask]))
"""


@pytest.mark.skipif(os.name != "nt", reason="Windows power throttling")
def test_job_runs_at_full_speed_inside_the_same_environment(tmp_path):
    windows_tasks.run_job(_job(tmp_path, PROBE), backend_dir=tmp_path, logs_dir=tmp_path / "logs")

    log = (tmp_path / "logs" / "nba-test.log").read_text(encoding="utf-8")
    prefix, control, state = json.loads(log.split("PROBE")[1].splitlines()[0])
    assert Path(prefix) == Path(sys.prefix)
    assert (control, state) == (1, 0)  # throttling is controlled by us, and off


@pytest.mark.skipif(os.name != "nt", reason="Windows power throttling")
def test_api_server_runs_at_full_speed():
    result = subprocess.run(
        [sys.executable, "-c", "import app.main\n" + PROBE], cwd=windows_tasks.BACKEND_DIR, capture_output=True, text=True
    )
    assert json.loads(result.stdout.split("PROBE")[1])[1:] == [1, 0], result.stderr


def test_run_job_kills_the_whole_tree_on_timeout(tmp_path):
    beat = tmp_path / "beat.txt"
    grandchild = f"import time\nwhile True:\n    open({str(beat)!r}, 'a').write('x')\n    time.sleep(0.1)\n"
    job = _job(
        tmp_path,
        f"import subprocess, sys\nsubprocess.run([sys.executable, '-c', {grandchild!r}])\n",
        timeout=4,
    )

    code = windows_tasks.run_job(job, backend_dir=tmp_path, logs_dir=tmp_path / "logs")

    assert code == windows_tasks.TIMEOUT_EXIT_CODE
    assert beat.exists()
    size = beat.stat().st_size
    time.sleep(1)
    assert beat.stat().st_size == size
    assert "time limit" in (tmp_path / "logs" / "nba-test.log").read_text(encoding="utf-8")


def test_run_job_rotates_a_large_log(tmp_path):
    logs = tmp_path / "logs"
    logs.mkdir()
    (logs / "nba-test.log").write_text("o" * (windows_tasks.MAX_LOG_BYTES + 1), encoding="utf-8")

    windows_tasks.run_job(_job(tmp_path, "print('new')\n"), backend_dir=tmp_path, logs_dir=logs)

    assert (logs / "nba-test.log.1").stat().st_size == windows_tasks.MAX_LOG_BYTES + 1
    assert "new" in (logs / "nba-test.log").read_text(encoding="utf-8")


def test_run_job_still_runs_when_a_reader_blocks_the_rotation(tmp_path):
    logs = tmp_path / "logs"
    logs.mkdir()
    log = logs / "nba-test.log"
    log.write_text("o" * (windows_tasks.MAX_LOG_BYTES + 1), encoding="utf-8")

    with log.open(encoding="utf-8"):
        code = windows_tasks.run_job(_job(tmp_path, "print('ran')\n"), backend_dir=tmp_path, logs_dir=logs)

    assert code == 0
    assert log.read_text(encoding="utf-8").count("ran") == 1


def test_run_job_uses_another_file_when_the_log_cannot_be_opened(tmp_path):
    logs = tmp_path / "logs"
    (logs / "nba-test.log").mkdir(parents=True)

    code = windows_tasks.run_job(_job(tmp_path, "print('ran')\n"), backend_dir=tmp_path, logs_dir=logs)

    assert code == 0
    fallback = [p for p in logs.iterdir() if p.is_file()]
    assert len(fallback) == 1
    assert "ran" in fallback[0].read_text(encoding="utf-8")


def test_wrapper_does_not_load_the_analytics_stack():
    code = "import sys; import app.windows_tasks; print([m for m in ('sklearn', 'pandas', 'sqlmodel') if m in sys.modules])"
    result = subprocess.run([sys.executable, "-c", code], cwd=windows_tasks.BACKEND_DIR, capture_output=True, text=True)
    assert result.stdout.strip() == "[]", result.stderr


def test_register_creates_every_task_and_stops_at_the_first_error():
    calls = []

    def runner(command, **kwargs):
        calls.append(command)
        name = command[command.index("/TN") + 1]
        xml = Path(command[command.index("/XML") + 1]).read_text(encoding="utf-16")
        assert "<Task " in xml
        return subprocess.CompletedProcess(command, 1 if name.endswith("nba-injuries") else 0, "", "Access is denied.")

    with pytest.raises(RuntimeError, match="nba-injuries.*Access is denied"):
        windows_tasks.register_tasks(user="PC\\ana", pythonw=Path(sys.executable), runner=runner)

    assert [c[c.index("/TN") + 1] for c in calls] == [
        "\\ArchetypeNBA\\nba-tick",
        "\\ArchetypeNBA\\nba-maintenance",
        "\\ArchetypeNBA\\nba-injuries",
    ]


def test_cli_dry_run_registers_nothing(monkeypatch, capsys):
    from scripts import windows_tasks as cli

    monkeypatch.setattr(cli, "register_tasks", lambda **kwargs: pytest.fail("must not register"))

    assert cli.main(["register", "--dry-run"]) == 0
    assert capsys.readouterr().out.count("<Task ") == len(windows_tasks.JOBS)
