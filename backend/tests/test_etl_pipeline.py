import logging

import numpy as np
import pandas as pd
from sqlmodel import Session, select

from app.etl.pipeline import ETLPipeline
from app.models import Player, PlayerSeasonStats, Team


def _run_pipeline(monkeypatch, tmp_path, db_session: Session, rows):
    filepath = tmp_path / "player_stats.xlsx"
    filepath.touch()
    monkeypatch.setattr(pd, "read_excel", lambda _: pd.DataFrame(rows))
    return ETLPipeline(db_session).run(str(filepath), "2025-26")


def test_pipeline_skips_unresolved_identities_and_preserves_tot(
    monkeypatch,
    tmp_path,
    db_session: Session,
    caplog,
):
    rows = [
        {
            "PLAYER_ID": 101,
            "PLAYER_NAME": "Known Player",
            "TEAM_ID": 1001,
            "TEAM_ABBREVIATION": "ATL",
            "GP": 1,
            "PTS": 10,
            "FG_PCT": np.nan,
        },
        {
            "PLAYER_ID": np.nan,
            "PLAYER_NAME": "Missing Player Id",
            "TEAM_ID": 1001,
            "TEAM_ABBREVIATION": "ATL",
        },
        {
            "PLAYER_ID": 102,
            "PLAYER_NAME": "Missing New Team Id",
            "TEAM_ID": np.nan,
            "TEAM_ABBREVIATION": "BOS",
        },
        {
            "PLAYER_ID": 103,
            "PLAYER_NAME": "Missing Team Abbreviation",
            "TEAM_ID": 1002,
            "TEAM_ABBREVIATION": np.nan,
        },
        {
            "PLAYER_ID": 104,
            "PLAYER_NAME": "Traded Player",
            "TEAM_ID": 0,
            "TEAM_ABBREVIATION": "TOT",
            "GP": 2,
            "PTS": 20,
        },
    ]

    with caplog.at_level(logging.WARNING, logger="app.etl.pipeline"):
        summary = _run_pipeline(monkeypatch, tmp_path, db_session, rows)

    assert summary["rows_processed"] == 5
    assert summary["inserted"] == 2
    assert summary["updated"] == 0
    assert summary["failed"] == 0
    assert summary["skipped"] == 3
    assert sum("Skipping row" in record.message for record in caplog.records) == 3

    players = db_session.exec(select(Player)).all()
    teams = db_session.exec(select(Team)).all()
    stats = db_session.exec(select(PlayerSeasonStats)).all()
    assert {player.id for player in players} == {101, 104}
    assert {team.id for team in teams} == {0, 1001}
    assert {team.abbreviation for team in teams} == {"ATL", "TOT"}
    assert len(stats) == 2
    known_stats = next(stat for stat in stats if stat.player_id == 101)
    assert known_stats.fg_pct == 0.0  # Required by the current non-nullable schema.
    assert next(stat for stat in stats if stat.player_id == 104).team_id == 0

    second_summary = _run_pipeline(monkeypatch, tmp_path, db_session, rows)
    assert second_summary["inserted"] == 0
    assert second_summary["updated"] == 2
    assert second_summary["skipped"] == 3
    assert len(db_session.exec(select(Player)).all()) == 2
    assert len(db_session.exec(select(Team)).all()) == 2


def test_pipeline_resolves_existing_team_by_abbreviation(
    monkeypatch,
    tmp_path,
    db_session: Session,
):
    db_session.add(
        Team(
            id=2002,
            abbreviation="BOS",
            full_name="Boston Celtics",
            city="Boston",
            conference="East",
            division="Atlantic",
        )
    )
    db_session.commit()
    rows = [
        {
            "PLAYER_ID": 102,
            "PLAYER_NAME": "Known Existing Team",
            "TEAM_ID": np.nan,
            "TEAM_ABBREVIATION": "BOS",
            "GP": 3,
        }
    ]

    summary = _run_pipeline(monkeypatch, tmp_path, db_session, rows)

    assert summary["inserted"] == 1
    assert summary["skipped"] == 0
    stat = db_session.exec(select(PlayerSeasonStats)).one()
    assert stat.team_id == 2002
