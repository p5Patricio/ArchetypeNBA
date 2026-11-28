#!/usr/bin/env python3
"""Capture one daily active-roster snapshot using the free, keyless nba_api."""
import argparse
from datetime import datetime
import json
import logging
from pathlib import Path
import sys
from typing import Optional

backend_dir = Path(__file__).resolve().parents[1]
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from app.config import settings

logger = logging.getLogger("snapshot_rosters")


def fetch_current_roster(endpoint_factory=None) -> list[dict]:
    """Return stable player ids and their current team, without inferring missing teams."""
    if endpoint_factory is None:
        from nba_api.stats.endpoints import CommonAllPlayers

        endpoint_factory = CommonAllPlayers
    endpoint = endpoint_factory(is_only_current_season=1, timeout=40)
    frames = endpoint.get_data_frames()
    if not frames:
        raise ValueError("CommonAllPlayers returned no data frame")
    players = []
    for row in frames[0].to_dict(orient="records"):
        try:
            player_id = int(row["PERSON_ID"])
        except (KeyError, TypeError, ValueError):
            continue
        name = row.get("DISPLAY_FIRST_LAST")
        if not name:
            continue
        raw_team_id = row.get("TEAM_ID")
        try:
            team_id = int(raw_team_id) if raw_team_id is not None else None
        except (TypeError, ValueError):
            team_id = None
        abbreviation = row.get("TEAM_ABBREVIATION")
        players.append(
            {
                "player_id": player_id,
                "player": str(name),
                "team_id": team_id,
                "team": str(abbreviation) if abbreviation else None,
            }
        )
    return players


def snapshot_path(cache_dir: Optional[str | Path] = None, now: Optional[datetime] = None) -> Path:
    directory = Path(cache_dir or settings.ROSTER_CACHE_DIR).expanduser()
    captured_on = (now or datetime.now().astimezone()).date().isoformat()
    return directory / f"{captured_on}.json"


def write_snapshot(path: Path, players: list[dict], now: Optional[datetime] = None) -> dict:
    captured_at = (now or datetime.now().astimezone()).isoformat()
    payload = {
        "captured_on": path.stem,
        "captured_at": captured_at,
        "source": "nba_api.CommonAllPlayers",
        "players": players,
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)
    return payload


def run_snapshot(*, dry_run: bool = False, force: bool = False, endpoint_factory=None) -> int:
    destination = snapshot_path()
    if destination.exists() and not force:
        logger.info("Daily roster snapshot already exists for %s; skipping.", destination.stem)
        return 0
    if dry_run:
        print(f"[dry-run] Would capture active roster into {destination.name}")
        return 0
    try:
        players = fetch_current_roster(endpoint_factory=endpoint_factory)
        write_snapshot(destination, players)
        logger.info("Stored %d active players in daily roster snapshot %s.", len(players), destination.stem)
        return 0
    except Exception as exc:
        logger.error("Roster snapshot failed: %s", type(exc).__name__)
        return 1


def main() -> None:
    parser = argparse.ArgumentParser(description="Capture today's active NBA roster snapshot.")
    parser.add_argument("--dry-run", action="store_true", help="Print the planned action without network or writes.")
    parser.add_argument("--force", action="store_true", help="Replace today's existing snapshot.")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    raise SystemExit(run_snapshot(dry_run=args.dry_run, force=args.force))


if __name__ == "__main__":
    main()
