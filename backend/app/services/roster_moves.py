"""Derived roster-team changes from consecutive daily JSON snapshots."""
from datetime import date
import json
from pathlib import Path
from typing import Optional

from app.config import settings
from app.services.news import read_news_cache


class RosterDataUnavailable(Exception):
    """The dashboard cannot derive a diff until two valid snapshots exist."""


def _players_by_id(snapshot: dict) -> dict[int, dict]:
    result = {}
    for player in snapshot.get("players", []):
        if not isinstance(player, dict):
            continue
        try:
            player_id = int(player["player_id"])
        except (KeyError, TypeError, ValueError):
            continue
        result[player_id] = player
    return result


def diff_roster_snapshots(previous: dict, current: dict, detected_on: str = "") -> list[dict]:
    """Return only actual team changes; new/removed player ids are not trade evidence."""
    old_players = _players_by_id(previous)
    new_players = _players_by_id(current)
    events = []
    for player_id, new in new_players.items():
        old = old_players.get(player_id)
        if old is None:
            continue
        from_team = old.get("team")
        to_team = new.get("team")
        old_team_id = old.get("team_id")
        new_team_id = new.get("team_id")
        if from_team == to_team and old_team_id == new_team_id:
            continue
        if from_team is None and to_team is None and old_team_id == new_team_id:
            continue
        events.append(
            {
                "player_id": player_id,
                "player": str(new.get("player") or old.get("player") or player_id),
                "from_team": from_team,
                "to_team": to_team,
                "detected_on": detected_on or str(current.get("captured_on") or ""),
                "label": "derived",
            }
        )
    return sorted(events, key=lambda event: event["player"].casefold())


def _load_snapshots(cache_dir: Path) -> list[tuple[date, Path, dict]]:
    snapshots = []
    if not cache_dir.exists():
        return snapshots
    for path in cache_dir.glob("*.json"):
        try:
            captured_on = date.fromisoformat(path.stem)
            payload = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(payload.get("players"), list):
                continue
        except (ValueError, OSError, json.JSONDecodeError):
            continue
        snapshots.append((captured_on, path, payload))
    return sorted(snapshots, key=lambda item: (item[0], item[1].name))


def _trade_news(path: Optional[str | Path] = None) -> list[dict]:
    try:
        cache = read_news_cache(path)
    except (OSError, ValueError, json.JSONDecodeError):
        return []
    return [item for item in cache["items"] if "trade" in item.get("tags", [])][:20]


def get_roster_moves(
    cache_dir: Optional[str | Path] = None,
    *,
    news_cache_path: Optional[str | Path] = None,
) -> dict:
    directory = Path(cache_dir or settings.ROSTER_CACHE_DIR).expanduser()
    snapshots = _load_snapshots(directory)
    if len(snapshots) < 2:
        raise RosterDataUnavailable("two daily roster snapshots are required")
    (previous_date, _, previous), (current_date, _, current) = snapshots[-2:]
    events = diff_roster_snapshots(previous, current, current_date.isoformat())
    return {
        "derived": True,
        "previous_snapshot": previous_date.isoformat(),
        "latest_snapshot": current_date.isoformat(),
        "events": events,
        "related_news": _trade_news(news_cache_path),
    }
