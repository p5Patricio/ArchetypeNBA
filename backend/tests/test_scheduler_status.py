import json
import os
import subprocess

import pytest

from app.services import scheduler_status


TIMER_OUTPUT = """ActiveState=active
NextElapseUSecRealtime=Sat 2026-11-28 12:15:00 UTC
LastTriggerUSec=Sat 2026-11-28 12:00:00 UTC
"""
SERVICE_OUTPUT = """ActiveState=inactive
Result=success
"""


@pytest.fixture(autouse=True)
def linux_host(monkeypatch):
    monkeypatch.setattr(scheduler_status, "_is_windows", lambda: False)


def test_scheduler_parses_systemctl_timer_and_service_output(monkeypatch):
    calls = []

    def fake_run(command, **kwargs):
        calls.append((command, kwargs))
        unit = command[3]
        output = TIMER_OUTPUT if unit.endswith(".timer") else SERVICE_OUTPUT
        return subprocess.CompletedProcess(command, 0, stdout=output, stderr="")

    monkeypatch.setattr(scheduler_status.subprocess, "run", fake_run)

    result = scheduler_status.get_scheduler_status()
    tick = next(item for item in result["timers"] if item["name"] == "nba-tick")

    assert tick["last_run"] == "2026-11-28T12:00:00+00:00"
    assert tick["next_run"] == "2026-11-28T12:15:00+00:00"
    assert tick["last_result"] == "success"
    assert {item["name"] for item in result["timers"]} == set(scheduler_status.TIMER_NAMES)
    assert len(calls) == len(scheduler_status.TIMER_NAMES) * 2
    for command, kwargs in calls:
        assert command[:2] == ["systemctl", "--user"]
        assert kwargs["shell"] is False
        assert kwargs["timeout"] <= 3


def test_scheduler_is_unavailable_when_systemctl_is_missing(monkeypatch):
    def missing(*args, **kwargs):
        raise FileNotFoundError("systemctl")

    monkeypatch.setattr(scheduler_status.subprocess, "run", missing)

    with pytest.raises(scheduler_status.SchedulerUnavailable, match="systemctl unavailable"):
        scheduler_status.get_scheduler_status()


def test_scheduler_still_marks_explicitly_missing_units_unavailable(monkeypatch):
    def fake_run(command, **kwargs):
        return subprocess.CompletedProcess(command, 0, stdout="LoadState=not-found\n", stderr="")

    monkeypatch.setattr(scheduler_status.subprocess, "run", fake_run)

    result = scheduler_status.get_scheduler_status()

    assert all(item["status"] == "unavailable" for item in result["timers"])
    assert all(item["reason"] == "unit_not_found" for item in result["timers"])


def test_last_odds_quota_comes_from_log_not_api(tmp_path):
    log = tmp_path / "tick.log"
    log.write_text(
        "2026-11-28 10:00:00 [INFO] OddsApiService: Quota Remaining: 42 requests.\n"
        "2026-11-28 10:15:00 [INFO] OddsApiService: Quota Remaining: 39 requests.\n",
        encoding="utf-8",
    )

    assert scheduler_status.latest_odds_credits(log) == 39


def _windows_status(monkeypatch, stdout, returncode=0):
    calls = []

    def fake_run(command, **kwargs):
        calls.append((command, kwargs))
        return subprocess.CompletedProcess(command, returncode, stdout=stdout, stderr="")

    monkeypatch.setattr(scheduler_status, "_is_windows", lambda: True)
    monkeypatch.setattr(scheduler_status.subprocess, "run", fake_run)
    result = scheduler_status.get_scheduler_status()
    return {item["name"]: item for item in result["timers"]}, calls


def _task(name, **values):
    return {
        "name": name,
        "state": "Ready",
        "last_run": "2026-12-23T06:00:00Z",
        "next_run": "2026-12-23T06:15:00Z",
        "result": 0,
        **values,
    }


def test_windows_tasks_use_the_same_shape_as_systemd(monkeypatch):
    timers, calls = _windows_status(
        monkeypatch,
        json.dumps(
            [
                _task("nba-tick"),
                _task("nba-news", state="Running", result=267009),
                _task("nba-rosters", state="Disabled", last_run=None, next_run=None, result=267011),
                _task("nba-backup", result=1),
                _task("nba-lineups", result=124),
            ]
        ),
    )

    assert timers["nba-tick"] == {
        "name": "nba-tick",
        "status": "ok",
        "reason": None,
        "last_run": "2026-12-23T06:00:00+00:00",
        "next_run": "2026-12-23T06:15:00+00:00",
        "last_result": "success",
        "timer_active_state": "active",
        "service_active_state": "inactive",
    }
    assert timers["nba-news"]["last_result"] is None
    assert timers["nba-news"]["service_active_state"] == "activating"
    assert timers["nba-rosters"]["last_result"] is None
    assert timers["nba-rosters"]["last_run"] is None
    assert timers["nba-rosters"]["timer_active_state"] == "inactive"
    assert timers["nba-backup"]["last_result"] == "exit-code"
    assert timers["nba-lineups"]["last_result"] == "timeout"
    assert timers["nba-injuries"]["status"] == "unavailable"
    assert timers["nba-injuries"]["reason"] == "unit_not_found"
    assert set(timers) == set(scheduler_status.TIMER_NAMES)
    assert len(calls) == 1
    assert calls[0][1]["shell"] is False


def test_windows_single_task_is_not_a_json_list(monkeypatch):
    timers, _ = _windows_status(monkeypatch, json.dumps(_task("nba-tick")))
    assert timers["nba-tick"]["status"] == "ok"


def test_windows_without_registered_tasks_reports_them_missing(monkeypatch):
    timers, _ = _windows_status(monkeypatch, "")
    assert {item["reason"] for item in timers.values()} == {"unit_not_found"}


@pytest.mark.parametrize("stdout,returncode", [("", 1), ("not json", 0)])
def test_windows_query_failure_makes_the_section_unavailable(monkeypatch, stdout, returncode):
    with pytest.raises(scheduler_status.SchedulerUnavailable, match="Task Scheduler"):
        _windows_status(monkeypatch, stdout, returncode)


@pytest.mark.skipif(os.name != "nt", reason="needs Windows PowerShell")
@pytest.mark.parametrize("culture", ["th-TH", "fi-FI"])
def test_windows_dates_do_not_depend_on_the_regional_settings(culture):
    iso = next(line for line in scheduler_status.WINDOWS_QUERY.splitlines() if line.startswith("function Iso"))
    script = (
        f"[Threading.Thread]::CurrentThread.CurrentCulture = '{culture}'; {iso}; "
        "Iso ([datetime]::new(2026, 12, 23, 6, 15, 0, [DateTimeKind]::Utc))"
    )
    result = subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script], capture_output=True, text=True, timeout=60
    )
    assert result.stdout.strip() == "2026-12-23T06:15:00Z"
