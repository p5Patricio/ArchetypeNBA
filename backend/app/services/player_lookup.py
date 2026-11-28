import unicodedata
from typing import Optional

from sqlmodel import Session, select

from app.models import Player, PlayerSeasonStats


def _normalize_str(value: str) -> str:
    if not value:
        return ""
    nfkd = unicodedata.normalize("NFKD", value)
    return (
        "".join(char for char in nfkd if not unicodedata.combining(char))
        .lower()
        .replace("'", "")
        .replace("’", "")
        .replace("-", "")
        .replace(".", "")
        .replace(" ", "")
        .strip()
    )


def resolve_player_id(session: Session, name: str) -> Optional[int]:
    if not name:
        return None

    clean_target = _normalize_str(name)
    all_players = session.exec(select(Player)).all()
    candidates = []

    for player in all_players:
        clean_player = _normalize_str(player.full_name)
        if clean_player == clean_target:
            candidates.append((player, 2))  # Exact normalized match
        elif clean_target in clean_player or clean_player in clean_target:
            candidates.append((player, 1))  # Partial match

    if not candidates:
        return None

    # Prefer candidates with recorded stats over empty duplicate stub records.
    stats_map = {}
    for player, _ in candidates:
        stats = session.exec(
            select(PlayerSeasonStats).where(PlayerSeasonStats.player_id == player.id)
        ).all()
        stats_map[player.id] = len(stats)

    candidates.sort(
        key=lambda candidate: (
            candidate[1],
            stats_map.get(candidate[0].id, 0),
        ),
        reverse=True,
    )
    return candidates[0][0].id
