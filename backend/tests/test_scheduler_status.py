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
