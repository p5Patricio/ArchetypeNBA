from datetime import datetime, timedelta, timezone

import pytest

from app.api.v1 import dashboard as dashboard_api
from app.models import (
    BetSide,
    Game,
    MarketType,
    ModelPrediction,
    ModelVersion,
    OddsHistory,
    Season,
    Sportsbook,
    Team,
)
from app.schemas import DashboardSection
from app.services import dashboard as dashboard_service


NOW = datetime(2026, 11, 28, 12, 0, tzinfo=timezone.utc)


def _builders():
    names = (
        "games",
        "betting",
        "predictions",
        "models",
        "injuries",
        "roster_moves",
        "news",
        "telegram",
        "schedules",
    )
    return {name: (lambda name=name: {"section": name}) for name in names}


def test_summary_sections_are_independently_isolated(db_session):
    builders = _builders()
    builders["betting"] = lambda: (_ for _ in ()).throw(RuntimeError("database detail must not escape"))
    builders["news"] = lambda: (_ for _ in ()).throw(dashboard_service.SectionUnavailable("cache missing"))

    summary = dashboard_service.build_dashboard_summary(db_session, now=NOW, builders=builders)

    assert summary.games.status == "ok"
    assert summary.games.data == {"section": "games"}
    assert summary.betting.status == "error"
    assert summary.betting.reason == "RuntimeError"
    assert "database detail" not in summary.betting.model_dump_json()
    assert summary.news.status == "unavailable"
    assert summary.news.reason == "cache missing"
    assert summary.telegram.status == "ok"


def test_dashboard_endpoint_shape_and_cache(client, monkeypatch):
    calls = []
    summary = dashboard_service.DashboardSummaryResponse(
        generated_at=NOW,
        **{name: DashboardSection(data={"section": name}) for name in _builders()},
    )

    def fake_summary(session, now=None):
        calls.append(session)
        return summary

    monkeypatch.setattr(dashboard_api, "build_dashboard_summary", fake_summary)
    dashboard_api.summary_cache.clear()

    first = client.get("/api/v1/dashboard/summary")
    second = client.get("/api/v1/dashboard/summary")

    assert first.status_code == 200
    assert second.status_code == 200
    assert len(calls) == 1
    payload = first.json()
    assert payload["generated_at"] == "2026-11-28T12:00:00Z"
    assert set(payload) == {"generated_at", *_builders()}
    assert payload["games"] == {"status": "ok", "reason": None, "data": {"section": "games"}}


def test_dashboard_endpoint_empty_state_is_serialized(client, monkeypatch, tmp_path):
    from app.config import settings

    class FakeTelegram:
        def get_status(self):
            return {"configured": False, "reachable": False}

    monkeypatch.setattr(dashboard_service, "TelegramService", FakeTelegram)
    monkeypatch.setattr(dashboard_service, "get_scheduler_status", lambda session: {"timers": []})
    monkeypatch.setattr(dashboard_service, "latest_odds_credits", lambda: None)
    monkeypatch.setattr(settings, "NEWS_CACHE_PATH", str(tmp_path / "missing-news.json"))
    monkeypatch.setattr(settings, "ROSTER_CACHE_DIR", str(tmp_path / "missing-rosters"))
    dashboard_api.summary_cache.clear()

    response = client.get("/api/v1/dashboard/summary")

    assert response.status_code == 200
    payload = response.json()
    assert payload["games"]["data"] == {"games": []}
    assert payload["betting"]["status"] == "ok"
    assert payload["betting"]["data"]["odds_api_credits"]["remaining"] is None
    assert payload["predictions"]["data"] == {"upcoming_bets": [], "edges": []}
    assert payload["models"]["data"]["champion"] is None
    assert payload["injuries"]["status"] == "unavailable"
    assert payload["roster_moves"]["status"] == "unavailable"
    assert payload["news"]["status"] == "unavailable"
    assert payload["schedules"]["data"] == {"timers": []}
    dashboard_api.summary_cache.clear()


def test_games_use_stored_champion_predictions_and_pinnacle_devig(db_session):
    season = Season(id=1, season_label="2026-27", is_active=True)
    home = Team(id=1, abbreviation="BOS", full_name="Boston Celtics", city="Boston", conference="East", division="Atlantic")
    away = Team(id=2, abbreviation="NYK", full_name="New York Knicks", city="New York", conference="East", division="Atlantic")
    game = Game(
        id=1,
        season_id=1,
        home_team_id=1,
        away_team_id=2,
        commence_time=NOW + timedelta(hours=6),
        status="scheduled",
        provider_event_id="event-1",
    )
    model = ModelVersion(id=1, name="elo_538", version="1.1", role="champion", params={})
    book = Sportsbook(id=1, key="pinnacle", name="Pinnacle", region="us", is_sharp=True)
    db_session.add_all([season, home, away, game, model, book])
    db_session.add_all(
        [
            ModelPrediction(model_version_id=1, game_id=1, market=MarketType.h2h, side=BetSide.home, model_prob=0.60, predicted_at=NOW),
            ModelPrediction(model_version_id=1, game_id=1, market=MarketType.h2h, side=BetSide.away, model_prob=0.40, predicted_at=NOW),
            OddsHistory(game_id=1, sportsbook_id=1, market=MarketType.h2h, side=BetSide.home, price_american=-110, book_last_update=NOW, captured_at=NOW),
            OddsHistory(game_id=1, sportsbook_id=1, market=MarketType.h2h, side=BetSide.away, price_american=-110, book_last_update=NOW, captured_at=NOW),
        ]
    )
    db_session.commit()

    view = dashboard_service._games_and_edges(db_session, NOW)

    assert len(view["games"]) == 1
    item = view["games"][0]
    assert item["home_team"]["abbreviation"] == "BOS"
    assert item["champion_prediction"]["home_prob"] == pytest.approx(0.60)
    assert item["market"]["home_prob"] == pytest.approx(0.50)
    assert view["edges"][0]["side"] == "home"
    assert view["edges"][0]["edge"] == pytest.approx(0.10)


def test_dashboard_router_is_registered_like_other_routers():
    from app.api.v1 import dashboard
    from app.main import app

    assert dashboard.router is dashboard_api.router
    assert "/api/v1/dashboard/summary" in app.openapi()["paths"]
