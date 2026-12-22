import importlib.util
from contextlib import nullcontext
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

import pytest

from app.models import (
    CAPTURE_CLOSING,
    BetSide,
    BetStatus,
    MarketType,
    ModelPrediction,
    ModelVersion,
    StakingStrategy,
)
from app.services.paper_report import build_report, format_report
from tests.test_settlement import (  # noqa: F401  (world is a fixture)
    CLOSING_AT,
    NOW,
    PLACED,
    TIPOFF,
    add_game,
    add_marker,
    add_prediction,
    add_quote,
    final_game,
    place_bet,
    reload,
    world,
)


def test_the_report_runs_on_empty_tables_and_says_so(world):
    report = build_report(world, NOW)
    text = format_report(report)

    assert [s.strategy for s in report.strategies] == ["calibrated", "flat", "kelly_fractional", "kelly_shrunk", "line_move", "market_edge"]
    assert all(s.bets == 0 and s.win_rate is None and s.roi is None and s.avg_clv is None for s in report.strategies)
    assert report.clv.coverage is None and report.skill.brier_model is None
    assert "No paper bets recorded yet." in text
    assert "No bets on tipped-off games yet." in text
    assert "Cannot be computed yet" in text
    assert "flat" in text and "100.00u" in text
    assert "calibrated blend weight: w_used=0.000, w_hat=0.00, n=0 games" in text
    assert "bets require w_used > 0 and |model - Pinnacle| <= 6pp" in text


def test_performance_per_strategy_matches_the_paper_performance_view(world):
    game = final_game(world, 110, 100)
    won = place_bet(world, game, MarketType.h2h, BetSide.home, price="2.0000", stake="1.000")
    lost = place_bet(world, game, MarketType.h2h, BetSide.away, price="1.9000", stake="1.000")
    push = place_bet(world, game, MarketType.spreads, BetSide.home, line=-10, price="1.9090", stake="1.000")
    place_bet(world, add_game(world, "NYK", "LAL"), MarketType.h2h, BetSide.home)  # pending, not settled
    kelly = place_bet(
        world, game, MarketType.h2h, BetSide.home, price="2.0000", stake="2.000", strategy=StakingStrategy.kelly_fractional
    )
    from app.services.settlement import settle_bets

    settle_bets(world, NOW)
    # CLV on two flat bets: +11.11% and -5.00%
    won.closing_price, lost.closing_price = Decimal("1.8000"), Decimal("2.0000")
    world.add_all([won, lost])
    world.commit()

    report = build_report(world, NOW)
    by_name = {s.strategy: s for s in report.strategies}
    flat, kelly_perf = by_name["flat"], by_name["kelly_fractional"]
    assert by_name["kelly_shrunk"].bets == 0
    assert by_name["market_edge"].bets == 0

    assert flat.strategy == "flat" and (flat.bets, flat.settled, flat.pending) == (4, 3, 1)
    assert flat.win_rate == pytest.approx(0.5)  # 1 won / (1 won + 1 lost); the push is outside the rate
    assert flat.pnl_units == pytest.approx(1.0 - 1.0 + 0.0)
    assert flat.roi == pytest.approx(0.0)
    assert flat.clv_bets == 2
    assert flat.avg_clv == pytest.approx((2.0 / 1.8 - 1 + 1.9 / 2.0 - 1) / 2, abs=1e-4)
    assert flat.beat_close_rate == pytest.approx(0.5)
    assert flat.bankroll == pytest.approx(100.0)
    assert (kelly_perf.bets, kelly_perf.settled, kelly_perf.win_rate) == (1, 1, 1.0)
    assert kelly_perf.pnl_units == pytest.approx(2.0) and kelly_perf.roi == pytest.approx(1.0)
    assert kelly_perf.avg_clv is None and kelly_perf.bankroll == pytest.approx(102.0)


def test_clv_coverage_counts_bets_and_missed_closings(world):
    covered = add_game(world, "BOS", "LAC", start=TIPOFF)
    moved = add_game(world, "NYK", "LAL", start=TIPOFF)
    missed = add_game(world, "LAC", "NYK", start=TIPOFF)
    future = add_game(world, "LAL", "BOS", start=NOW + timedelta(days=1))
    postponed = add_game(world, "BOS", "NYK", start=TIPOFF, status="postponed")
    add_marker(world, covered)
    add_marker(world, moved)

    with_clv = place_bet(world, covered, MarketType.h2h, BetSide.home)
    with_clv.closing_price = Decimal("1.9000")
    world.add(with_clv)
    line_moved = place_bet(world, moved, MarketType.spreads, BetSide.home, line=-3.5)
    line_moved.closing_line = Decimal("-4.5")
    world.add(line_moved)
    place_bet(world, missed, MarketType.h2h, BetSide.home)
    place_bet(world, future, MarketType.h2h, BetSide.home)
    world.commit()

    clv = build_report(world, NOW).clv

    assert (clv.bets_tipped_off, clv.bets_with_clv, clv.bets_line_moved) == (3, 1, 1)
    assert clv.coverage == pytest.approx(1 / 3)
    assert (clv.games_tipped_off, clv.closings_missed) == (3, 1)  # the future and postponed games do not count
    assert "1 of 3 bets" in format_report(build_report(world, NOW))


def closed_game(world, home, away, home_score, away_score, model_p, pinnacle=(-110, -110), marker=True):
    game = final_game(world, home_score, away_score, home=home, away=away)
    if model_p is not None:
        add_prediction(world, game, MarketType.h2h, BetSide.home, prob=f"{model_p:.5f}")
        add_prediction(world, game, MarketType.h2h, BetSide.away, prob=f"{1 - model_p:.5f}")
    if pinnacle is not None:
        add_quote(world, game, "pinnacle", MarketType.h2h, BetSide.home, pinnacle[0], captured_at=CLOSING_AT)
        add_quote(world, game, "pinnacle", MarketType.h2h, BetSide.away, pinnacle[1], captured_at=CLOSING_AT)
    if marker:
        add_marker(world, game)
    return game


def test_model_skill_compares_brier_scores_on_the_same_games_only(world):
    # A: home wins, model 0.70, close -200/+170 -> fair home 0.642857
    a = closed_game(world, "BOS", "LAC", 110, 100, 0.70, pinnacle=(-200, 170))
    # a stale, earlier quote and a post-tip-off one must not be used
    add_quote(world, a, "pinnacle", MarketType.h2h, BetSide.home, -1000, captured_at=CLOSING_AT - timedelta(hours=3))
    add_quote(world, a, "pinnacle", MarketType.h2h, BetSide.home, 500, captured_at=TIPOFF + timedelta(minutes=10))
    # B: away wins, model 0.40, close -110/-110 -> fair home 0.5
    closed_game(world, "NYK", "LAL", 95, 101, 0.40)
    # excluded: no closing marker / no model prediction / no pinnacle quote / not final
    closed_game(world, "LAC", "NYK", 100, 90, 0.90, marker=False)
    closed_game(world, "LAL", "BOS", 100, 90, None)
    closed_game(world, "BOS", "NYK", 100, 90, 0.90, pinnacle=None)
    add_game(world, "NYK", "BOS")

    skill = build_report(world, NOW).skill

    assert skill.sharp_book == "pinnacle"
    assert (skill.final_games, skill.final_games_with_closing, skill.games_compared) == (5, 4, 2)
    fair_a = (1 / 1.5) / (1 / 1.5 + 1 / 2.7)
    assert skill.brier_model == pytest.approx(((0.70 - 1) ** 2 + 0.40**2) / 2, abs=1e-4)
    assert skill.brier_market == pytest.approx(((fair_a - 1) ** 2 + 0.5**2) / 2, abs=1e-4)
    assert skill.difference == pytest.approx(skill.brier_model - skill.brier_market)
    text = format_report(build_report(world, NOW))
    assert "compared 2" in text and "market better" not in text and "model better" in text


def test_model_skill_with_final_games_but_no_closing_data_is_reported_as_not_computable(world):
    closed_game(world, "BOS", "LAC", 110, 100, 0.7, marker=False)

    report = build_report(world, NOW)

    assert report.skill.final_games == 1 and report.skill.games_compared == 0 and report.skill.difference is None
    assert "Cannot be computed yet" in format_report(report)


def test_the_market_wins_when_the_model_is_worse(world):
    closed_game(world, "BOS", "LAC", 110, 100, 0.30, pinnacle=(-200, 170))  # model says 30%, market 64%, home wins

    skill = build_report(world, NOW).skill

    assert skill.difference > 0
    assert "market better" in format_report(build_report(world, NOW))


# --- CLI -------------------------------------------------------------------------------------------------------------

def _load_cli():
    path = Path(__file__).resolve().parents[1] / "scripts" / "paper_report.py"
    spec = importlib.util.spec_from_file_location("paper_report_cli", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_cli_prints_the_report(world, capsys):
    cli = _load_cli()

    assert cli.main(session_factory=lambda: nullcontext(world)) == 0

    out = capsys.readouterr().out
    assert "Paper trading report" in out and "Strategy performance" in out and "Bankroll" in out


def test_model_skill_uses_the_champion_only_and_the_active_models_table_lists_everyone(world):
    # champion (role-based) and a challenger that disagrees strongly on the same final game
    legacy = world.model_version
    champion = ModelVersion(name="elo_538", version="2.0", role="champion", params={"sigma": 13.0})
    challenger = ModelVersion(name="elo_538", version="3.0", params={"sigma": 12.0})
    retired = ModelVersion(name="elo_538", version="0.9", role="retired", params={"sigma": 12.0})
    world.add_all([champion, challenger, retired])
    world.commit()
    game = closed_game(world, "BOS", "LAC", 110, 100, 0.70, pinnacle=(-200, 170))  # legacy row predicted 0.70
    open_game = add_game(world, "NYK", "LAL")
    for model, prob in ((champion, "0.60000"), (challenger, "0.95000")):
        world.add(ModelPrediction(model_version_id=model.id, game_id=game.id, market=MarketType.h2h,
                                  side=BetSide.home, model_prob=Decimal(prob)))
    world.add(ModelPrediction(model_version_id=challenger.id, game_id=open_game.id, market=MarketType.h2h,
                              side=BetSide.home, model_prob=Decimal("0.50000")))
    world.commit()

    report = build_report(world, NOW)

    assert report.skill.model == "elo_538 2.0"
    assert report.skill.brier_model == pytest.approx((0.60 - 1) ** 2, abs=1e-4)  # the champion's, not 0.70 / 0.95
    rows = {(m.version, m.role): (m.predictions, m.final_games) for m in report.models}
    assert rows == {("2.0", "champion"): (1, 1), ("3.0", "challenger"): (2, 1), ("1.1", "challenger"): (2, 1)}
    assert all(m.version != "0.9" for m in report.models)  # retired models are not listed
    text = format_report(report)
    assert "Model skill of the champion (elo_538 2.0)" in text
    assert "Active models (only the champion bets)" in text and "challenger" in text
    assert legacy.id != champion.id


def test_paper_report_includes_pinnacle_clv_section(world):
    # A game with a bet and Pinnacle quotes
    game1 = add_game(world, "BOS", "LAC", start=TIPOFF)
    add_marker(world, game1, at=CLOSING_AT)
    place_bet(world, game1, MarketType.h2h, BetSide.home, price="2.0000", placed_at=PLACED)
    add_quote(world, game1, "pinnacle", MarketType.h2h, BetSide.home, -110, captured_at=CLOSING_AT)
    add_quote(world, game1, "pinnacle", MarketType.h2h, BetSide.away, -110, captured_at=CLOSING_AT)

    # A second game
    game2 = add_game(world, "NYK", "LAL", start=TIPOFF)
    add_marker(world, game2, at=CLOSING_AT)
    place_bet(world, game2, MarketType.h2h, BetSide.home, price="1.9000", placed_at=PLACED)
    add_quote(world, game2, "pinnacle", MarketType.h2h, BetSide.home, -110, captured_at=CLOSING_AT)
    add_quote(world, game2, "pinnacle", MarketType.h2h, BetSide.away, -110, captured_at=CLOSING_AT)

    report = build_report(world, NOW)
    assert report.pinnacle_clv is not None
    assert report.pinnacle_clv.games_count == 2
    assert report.pinnacle_clv.stats.n_games == 2

    text = format_report(report)
    assert "CLV vs Pinnacle close (per game)" in text
    assert "games 2" in text
    assert "mean CLV" in text
    assert "SE" in text
    assert "t " in text
    assert "sd " in text
    assert "bets needed for +1%" in text
    assert "Exclusions:" in text


def test_market_breakdown_reports_h2h_spreads_and_totals(world):
    from app.services.settlement import settle_bets

    game = final_game(world, 110, 100)
    # H2H bet (won)
    h2h_bet = place_bet(world, game, MarketType.h2h, BetSide.home, price="2.0000", stake="1.000")
    # Spreads bet (push)
    spread_bet = place_bet(world, game, MarketType.spreads, BetSide.home, line=-10, price="1.9090", stake="1.000")
    # Totals bet (won: 110 + 100 = 210 > 200.5)
    total_bet = place_bet(world, game, MarketType.totals, BetSide.over, line=200.5, price="1.9500", stake="1.000")

    settle_bets(world, NOW)

    # Add CLV: +5% on h2h, +2% on totals
    h2h_bet.closing_price = Decimal("1.9048")  # ~+5%
    total_bet.closing_price = Decimal("1.9118")  # ~+2%
    world.add_all([h2h_bet, total_bet])
    world.commit()

    report = build_report(world, NOW)
    by_market = {m.market: m for m in report.markets}

    assert set(by_market.keys()) == {"h2h", "spreads", "totals"}

    h2h = by_market["h2h"]
    assert (h2h.bets, h2h.settled) == (1, 1)
    assert h2h.roi == pytest.approx(1.0)
    assert h2h.avg_clv is not None and h2h.avg_clv > 0

    spreads = by_market["spreads"]
    assert (spreads.bets, spreads.settled) == (1, 1)
    assert spreads.roi == pytest.approx(0.0)
    assert spreads.avg_clv is None

    totals = by_market["totals"]
    assert (totals.bets, totals.settled) == (1, 1)
    assert totals.roi == pytest.approx(0.95)
    assert totals.avg_clv is not None and totals.avg_clv > 0

    text = format_report(report)
    assert "Market breakdown (h2h / spreads / totals)" in text
    assert "h2h                bets 1 (settled 1) | ROI 100.0%" in text
    assert "spreads            bets 1 (settled 1) | ROI 0.0%" in text
    assert "totals             bets 1 (settled 1) | ROI 95.0%" in text


def test_paper_report_totals_shadow_section_empty(world):
    report = build_report(world, NOW)
    text = format_report(report)
    assert "Totals shadow model vs Pinnacle's close" in text
    assert "No settled games with totals prediction and Pinnacle close." in text


def test_paper_report_totals_shadow_section_with_data(world):
    from app.models import ModelPrediction
    from app.services.model_registry import ensure_totals_shadow_model

    shadow = ensure_totals_shadow_model(world)
    g = final_game(world, 110, 100, home="BOS", away="LAC", start=TIPOFF)
    add_marker(world, g, kind=CAPTURE_CLOSING, at=CLOSING_AT)
    add_quote(world, g, "pinnacle", MarketType.totals, BetSide.over, -110, line=205.5, captured_at=CLOSING_AT)
    add_quote(world, g, "pinnacle", MarketType.totals, BetSide.under, -110, line=205.5, captured_at=CLOSING_AT)

    world.add(
        ModelPrediction(
            model_version_id=shadow.id,
            game_id=g.id,
            market=MarketType.totals,
            side=BetSide.over,
            line=Decimal("205.5"),
            model_prob=Decimal("0.58000"),
            projection=Decimal("212.00"),
        )
    )
    world.commit()

    report = build_report(world, NOW)
    text = format_report(report)
    assert "Totals shadow model vs Pinnacle's close" in text
    assert "insufficient data (n = 1 < 30)" in text
    assert "Brier model" in text
    assert "Log loss model" in text


def test_paper_report_props_shadow_section_with_data(world):
    from app.models import ModelPrediction, OddsHistory, Player, PlayerGameLog
    from app.services.model_registry import ensure_props_shadow_model

    shadow = ensure_props_shadow_model(world)
    g = final_game(world, 110, 100, home="BOS", away="LAC", start=TIPOFF)
    g.nba_game_id = "0022600099"
    world.add(g)

    p = Player(full_name="Jayson Tatum")
    world.add(p)
    world.commit()

    world.add(
        PlayerGameLog(
            player_id=p.id,
            team_id=world.teams["BOS"].id,
            season_id=world.season.id,
            game_id=g.nba_game_id,
            min=35,
            pts=30,
            reb=8,
            ast=6,
        )
    )

    book = world.books["pinnacle"]
    world.add_all([
        OddsHistory(
            game_id=g.id,
            sportsbook_id=book.id,
            market=MarketType.player_points,
            side=BetSide.over,
            line=Decimal("26.5"),
            price_american=-110,
            player_id=p.id,
            captured_at=CLOSING_AT,
            book_last_update=CLOSING_AT,
        ),
        OddsHistory(
            game_id=g.id,
            sportsbook_id=book.id,
            market=MarketType.player_points,
            side=BetSide.under,
            line=Decimal("26.5"),
            price_american=-110,
            player_id=p.id,
            captured_at=CLOSING_AT,
            book_last_update=CLOSING_AT,
        ),
        ModelPrediction(
            model_version_id=shadow.id,
            game_id=g.id,
            market=MarketType.player_points,
            player_id=p.id,
            side=BetSide.over,
            line=Decimal("26.5"),
            model_prob=Decimal("0.62000"),
        ),
    ])
    world.commit()

    report = build_report(world, NOW)
    text = format_report(report)
    assert "Props shadow model vs book close" in text
    assert "insufficient data (n = 1 < 30)" in text
    assert "Brier model" in text
    assert "Log loss model" in text


def test_line_adjusted_clv_stored_as_fraction_and_formatted_consistently_with_clv_pct(world):
    """Defect 2 regression: clv_line_adjusted_pct is stored as a fraction (like clv_pct),
    so paper_report formats -0.0455 as -4.55%, not -455.00%."""
    from app.services.settlement import fill_clv

    game = add_game(world, "BOS", "LAC", start=TIPOFF)
    # Bet taken at -110 (1.9090 decimal) at -3.5; Pinnacle closes -110/-110 at -3.5 -> fair 2.0 -> CLV = -4.55% (-0.0455).
    bet = place_bet(
        world,
        game,
        MarketType.spreads,
        BetSide.home,
        line=-3.5,
        american=-110,
        price="1.9090",
        strategy=StakingStrategy.flat,
    )
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.home, -110, line=-3.5, captured_at=CLOSING_AT)
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.away, -110, line=3.5, captured_at=CLOSING_AT)
    add_marker(world, game, at=CLOSING_AT)

    fill_clv(world, NOW)
    bet = reload(world, bet)

    # Stored as fraction (same unit as clv_pct), NOT percentage points (-4.55).
    assert bet.clv_line_adjusted_pct is not None
    assert float(bet.clv_line_adjusted_pct) == pytest.approx(-0.0455, abs=1e-4)

    report = build_report(world, NOW)
    flat = {s.strategy: s for s in report.strategies}["flat"]
    spreads = {m.market: m for m in report.markets}["spreads"]
    assert flat.avg_clv_line_adjusted == pytest.approx(-0.0455, abs=1e-4)
    assert spreads.avg_clv_line_adjusted == pytest.approx(-0.0455, abs=1e-4)

    text = format_report(report)
    assert "line-adj CLV -4.55% (over 1 bets)" in text
    assert "line-adj CLV -4.55% (1 bets)" in text
    assert "-455.00%" not in text


