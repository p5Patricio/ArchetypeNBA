from sqlmodel import Session

from app.models import Player
from app.services.player_lookup import resolve_player_id


def test_resolve_player_id_uses_normalized_names_and_returns_none_for_unknown(
    db_session: Session,
):
    player = Player(full_name="Luka Dončić")
    db_session.add(player)
    db_session.commit()
    db_session.refresh(player)

    assert resolve_player_id(db_session, "luka doncic") == player.id
    assert resolve_player_id(db_session, "Unknown Player") is None
    assert resolve_player_id(db_session, "") is None
