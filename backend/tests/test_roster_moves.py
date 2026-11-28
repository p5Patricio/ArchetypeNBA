import json

from app.services import roster_moves
from scripts import snapshot_rosters


def _snapshot(players):
    return {"players": players}


def test_roster_diff_marks_only_real_team_changes_as_derived(tmp_path):
    older = _snapshot(
        [
            {"player_id": 1, "player": "Player One", "team": "BOS"},
            {"player_id": 2, "player": "Player Two", "team": "NYK"},
        ]
    )
    newer = _snapshot(
        [
            {"player_id": 1, "player": "Player One", "team": "LAL"},
            {"player_id": 2, "player": "Player Two", "team": "NYK"},
            {"player_id": 3, "player": "New Signing", "team": "BOS"},
        ]
    )
    (tmp_path / "2026-11-27.json").write_text(json.dumps(older), encoding="utf-8")
    (tmp_path / "2026-11-28.json").write_text(json.dumps(newer), encoding="utf-8")

    result = roster_moves.get_roster_moves(tmp_path)

    assert result["derived"] is True
    assert result["events"] == [
        {
            "player_id": 1,
            "player": "Player One",
            "from_team": "BOS",
            "to_team": "LAL",
            "detected_on": "2026-11-28",
            "label": "derived",
        }
    ]


def test_roster_moves_require_two_valid_snapshots(tmp_path):
    (tmp_path / "2026-11-28.json").write_text(json.dumps(_snapshot([])), encoding="utf-8")

    try:
        roster_moves.get_roster_moves(tmp_path)
    except roster_moves.RosterDataUnavailable as exc:
        assert str(exc) == "two daily roster snapshots are required"
    else:
        raise AssertionError("expected RosterDataUnavailable")


def test_snapshot_parser_uses_current_player_team(monkeypatch):
    import pandas as pd

    frame = pd.DataFrame(
        [
            {"PERSON_ID": 7, "DISPLAY_FIRST_LAST": "Test Player", "TEAM_ID": 99, "TEAM_ABBREVIATION": "BOS"}
        ]
    )

    class FakeEndpoint:
        def __init__(self, **kwargs):
            assert kwargs["is_only_current_season"] == 1
            assert 30 <= kwargs["timeout"] <= 45

        def get_data_frames(self):
            return [frame]

    players = snapshot_rosters.fetch_current_roster(endpoint_factory=FakeEndpoint)

    assert players == [{"player_id": 7, "player": "Test Player", "team_id": 99, "team": "BOS"}]
