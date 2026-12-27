from datetime import datetime, timezone

import pytest

import daily_runner
from app.analytics.props_engine import PlayerBaseline, PropBetLine, PropsEngine
from app.services.gemini_analyzer import PlayerQualitativeModifier, SlateAnalysisResult
from app.services.injury_scraper import InjuryItem, InjuryReport


def _player(name: str) -> PlayerBaseline:
    return PlayerBaseline(
        player_id=hash(name) % 10000, name=name, team="LAL", avg_minutes=35.0,
        pts_per_min=0.80, reb_per_min=0.20, ast_per_min=0.20, overdispersion_alpha=0.10,
    )


def test_player_without_live_line_is_skipped():
    engine = PropsEngine(simulation_runs=200)
    props_map = {
        "Has Line": {"PTS": PropBetLine(stat_type="PTS", line=24.5, over_odds=-110, under_odds=-110, bookmaker="alpha")}
    }

    results = daily_runner.evaluate_players(engine, [_player("Has Line"), _player("No Line")], props_map, {})

    assert [r.player_name for r in results] == ["Has Line"]
    assert results[0].sportsbook_line == 24.5
    assert results[0].bookmaker == "alpha"


def test_empty_props_map_yields_no_results():
    engine = PropsEngine(simulation_runs=200)

    assert daily_runner.evaluate_players(engine, [_player("A"), _player("B")], {}, {}) == []


def test_falls_back_to_another_real_stat_but_never_invents_one():
    engine = PropsEngine(simulation_runs=200)
    props_map = {
        "Rebounder": {"REB": PropBetLine(stat_type="REB", line=6.5, over_odds=-120)},
        "Assister": {"AST": PropBetLine(stat_type="AST", line=5.5, over_odds=-120)},  # not PTS/PRA/REB
    }

    results = daily_runner.evaluate_players(engine, [_player("Rebounder"), _player("Assister")], props_map, {})

    assert [(r.player_name, r.stat_type) for r in results] == [("Rebounder", "REB")]


def test_qualitative_modifier_is_applied_to_the_live_line():
    engine = PropsEngine(simulation_runs=200)
    props_map = {"Hurt Star": {"PTS": PropBetLine(stat_type="PTS", line=24.5, over_odds=-110, under_odds=-110)}}
    modifier = PlayerQualitativeModifier(
        player_name="Hurt Star", team="LAL", status="Out", minute_multiplier=0.0, usage_multiplier=0.0,
        risk_level="EXTREME", tactical_summary="Ruled out.",
    )

    results = daily_runner.evaluate_players(engine, [_player("Hurt Star")], props_map, {"hurt star": modifier})

    assert results[0].risk_level == "EXTREME"
    assert "PASS" in results[0].recommendation


@pytest.fixture
def offline_pipeline(monkeypatch):
    """Replaces every network and database boundary of run_pipeline; returns the messages it sends."""
    sent: list[str] = []

    class Odds:
        last_fetch_live = True

        def get_slate_props_map(self, min_remaining):
            return {"LeBron James": {"PTS": PropBetLine(stat_type="PTS", line=24.5, over_odds=-110, under_odds=-110)}}

    class Analyzer:
        def analyze_injuries_and_news(self, rows):
            return SlateAnalysisResult(slate_summary=f"{len(rows)} injury entries reviewed")

    class Telegram:
        is_configured = True

        def send_message_sync(self, text):
            sent.append(text)
            return True

    monkeypatch.setattr(daily_runner, "OddsApiService", Odds)
    monkeypatch.setattr(daily_runner, "GeminiAnalyzerService", Analyzer)
    monkeypatch.setattr(daily_runner, "TelegramService", Telegram)
    monkeypatch.setattr(
        daily_runner, "load_player_baselines", lambda: [_player("LeBron James"), _player("Role Player")], raising=False
    )
    return sent


def _use_injury_report(monkeypatch, **fields):
    report = InjuryReport(fetched_at=datetime(2026, 12, 26, tzinfo=timezone.utc), **fields)
    monkeypatch.setattr(daily_runner.InjuryScraperService, "fetch_injury_report", lambda self: report)


def test_pipeline_reports_picks_from_the_database_baselines(monkeypatch, offline_pipeline):
    row = InjuryItem(
        game_date="12/26/2026", matchup="LAL@BOS", team="Lakers", player_name="Someone Else", status="Out", reason=""
    )
    _use_injury_report(monkeypatch, available=True, rows=[row])

    assert daily_runner.run_pipeline() is True

    assert len(offline_pipeline) == 1
    assert "LeBron James" in offline_pipeline[0]
    assert "1 injury entries reviewed" in offline_pipeline[0]


def test_pipeline_says_so_when_the_injury_report_is_unavailable(monkeypatch, offline_pipeline):
    _use_injury_report(monkeypatch, available=False, reason="stale", rows=[])

    assert daily_runner.run_pipeline() is True

    assert "Reporte de lesiones no disponible (stale)" in offline_pipeline[0]
    assert "LeBron James" in offline_pipeline[0]
