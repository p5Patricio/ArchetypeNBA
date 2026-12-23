import re
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent
UNIT_DIR = REPO_ROOT / "scripts" / "systemd"

SCHEDULED_SCRIPTS = {
    "nba-news": "fetch_news.py",
    "nba-rosters": "snapshot_rosters.py",
    "nba-tick": "run_tick.py",
    "nba-maintenance": "run_tick.py",
    "nba-injuries": "fetch_injuries.py",
    "nba-lineups": "log_lineups.py",
}


def test_all_systemd_python_scripts_are_covered():
    referenced = set()
    for service in UNIT_DIR.glob("*.service"):
        match = re.search(r"scripts/([A-Za-z0-9_]+\.py)", service.read_text(encoding="utf-8"))
        if match:
            referenced.add(match.group(1))

    assert referenced == {Path(script_name).name for script_name in SCHEDULED_SCRIPTS.values()}


@pytest.mark.parametrize("unit_name,script_name", SCHEDULED_SCRIPTS.items())
def test_dashboard_systemd_units_use_the_shared_venv(unit_name, script_name):
    service = UNIT_DIR / f"{unit_name}.service"
    timer = UNIT_DIR / f"{unit_name}.timer"

    assert service.is_file()
    assert timer.is_file()
    service_text = service.read_text(encoding="utf-8")
    timer_text = timer.read_text(encoding="utf-8")

    assert "[Service]" in service_text
    assert "Type=oneshot" in service_text
    assert "WorkingDirectory=%h/proyectos/ArchetypeNBA/backend" in service_text
    assert (
        f"ExecStart=%h/proyectos/ArchetypeNBA/.venv/bin/python scripts/{script_name}" in service_text
    )
    assert "TimeoutStartSec=" in service_text
    assert (BACKEND_DIR / "scripts" / script_name).is_file()

    assert "[Timer]" in timer_text
    assert "OnCalendar=" in timer_text
    assert "Persistent=true" in timer_text
    assert "WantedBy=timers.target" in timer_text


@pytest.mark.parametrize("script_name", SCHEDULED_SCRIPTS.values())
def test_dashboard_scripts_offer_offline_help(script_name):
    completed = subprocess.run(
        [sys.executable, str(BACKEND_DIR / "scripts" / script_name), "--help"],
        cwd=BACKEND_DIR,
        capture_output=True,
        text=True,
        timeout=60,  # start-up only; a busy computer needs more than the usual 2 s
        check=False,
    )

    assert completed.returncode == 0
    assert "usage:" in completed.stdout.lower()
