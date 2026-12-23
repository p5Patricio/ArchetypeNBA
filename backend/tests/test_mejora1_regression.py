"""
Regression tests for Mejora 1 (Argon roadmap #82):

  A) Line-adjusted CLV (`clv_line_adjusted_pct`): when the book's closing line differs from the
     line the bet was taken at, the exact-line `clv_pct` is NULL. The line-adjusted metric
     estimates the equivalent closing price at the bet's line using a Gaussian margin
     translation (sigma = 14.14 pts, from analytics/elo.py) anchored on Pinnacle's close.

  B) Props API credit guard: the props endpoints must use the stricter `PROPS_MIN_REMAINING`
     floor (35) instead of the generic `DEFAULT_MIN_REMAINING` (25), because a props fetch costs
     up to 6 credits (2 events x 3 markets).

Everything here is offline and deterministic: SQLite in-memory, no network, seeded literals.
"""
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

import pytest
from sqlmodel import select

from app.api.v1 import props as props_module
from app.analytics.props_engine import PropBetLine, PropsEngine
from app.models import (
    CAPTURE_CLOSING,
    BetSide,
    BetStatus,
    Game,
    MarketType,
    ModelPrediction,
    ModelVersion,
    OddsHistory,
    OddsSnapshotCapture,
    Season,
    SimulatedBet,
    Sportsbook,
    StakingStrategy,
    Team,
)
from app.services.elo_service import MODEL_NAME, MODEL_VERSION
from app.services.gemini_analyzer import GeminiAnalyzerService, SlateAnalysisResult
from app.services.injury_scraper import InjuryReport, InjuryScraperService
from app.services.odds_api_service import InsufficientQuotaError, OddsApiService
from app.services.credit_budget import DEFAULT_MIN_REMAINING, PROPS_MIN_REMAINING
from app.services.odds_snapshot import (
    gaussian_clv_adjustment,
)
from app.services.settlement import fill_clv
from tests.fixtures.props_baselines import get_standard_star_baselines

TIPOFF = datetime(2026, 10, 21, 23, 30, tzinfo=timezone.utc)
NOW = TIPOFF + timedelta(hours=4)
PLACED = TIPOFF - timedelta(hours=5)
CLOSING_AT = TIPOFF - timedelta(minutes=20)

# Phi(1.5 / 14.14) and its complement, the canonical expectations of the Gaussian translation.
PHI_POS = 0.5422413683529569
PHI_NEG = 1.0 - PHI_POS  # 0.4577586316470431


# --------------------------------------------------------------------------------------------------
# world builders (mirrors tests/test_settlement.py)
# --------------------------------------------------------------------------------------------------


@pytest.fixture
def world(db_session):
    season = Season(
        season_label="2026-27", start_date=date(2026, 10, 1), end_date=date(2027, 6, 30), is_active=True
    )
    db_session.add(season)
    for abbr in ("BOS", "LAC", "NYK", "LAL"):
        db_session.add(Team(abbreviation=abbr, full_name=abbr, city="", conference="", division=""))
    db_session.add_all(
        [
            Sportsbook(key="pinnacle", name="Pinnacle", region="eu", is_sharp=True),
            Sportsbook(key="fanduel", name="FanDuel", region="us", is_sharp=False),
        ]
    )
    db_session.add(ModelVersion(name=MODEL_NAME, version=MODEL_VERSION, params={"sigma": 14.0}))
    db_session.commit()
    db_session.season = season
    db_session.teams = {t.abbreviation: t for t in db_session.exec(select(Team)).all()}
    db_session.books = {b.key: b for b in db_session.exec(select(Sportsbook)).all()}
    db_session.model_version = db_session.exec(select(ModelVersion)).first()
    return db_session


def add_game(s, home="BOS", away="LAC", start=TIPOFF, status="scheduled", scores=None):
    game = Game(
        provider_event_id=f"{home}-{away}-{start.isoformat()}",
        season_id=s.season.id,
        home_team_id=s.teams[home].id,
        away_team_id=s.teams[away].id,
        commence_time=start,
        status=status,
        home_score=scores[0] if scores else None,
        away_score=scores[1] if scores else None,
    )
    s.add(game)
    s.commit()
    return game


def add_quote(s, game, book, market, side, american, line=None, captured_at=PLACED - timedelta(hours=1)):
    row = OddsHistory(
        game_id=game.id,
        sportsbook_id=s.books[book].id,
        market=market,
        side=side,
        line=None if line is None else Decimal(str(line)),
        price_american=american,
        book_last_update=captured_at,
        captured_at=captured_at,
    )
    s.add(row)
    s.commit()
    return row


def place_bet(
    s,
    game,
    market,
    side,
    *,
    line=None,
    american=-110,
    price="1.9090",
    stake="1.000",
    strategy=StakingStrategy.flat,
    book="pinnacle",
    placed_at=PLACED,
    quote_at=None,
    status=BetStatus.pending,
):
    quote = add_quote(
        s, game, book, market, side, american, line, captured_at=quote_at or placed_at - timedelta(minutes=5)
    )
    prediction = s.exec(
        select(ModelPrediction).where(
            ModelPrediction.game_id == game.id,
            ModelPrediction.market == market,
            ModelPrediction.side == side,
            ModelPrediction.line == (None if line is None else Decimal(str(line))),
        )
    ).first()
    if prediction is None:
        prediction = ModelPrediction(
            model_version_id=s.model_version.id,
            game_id=game.id,
            market=market,
            side=side,
            line=None if line is None else Decimal(str(line)),
            model_prob=Decimal("0.55000"),
        )
        s.add(prediction)
        s.commit()
    bet = SimulatedBet(
        prediction_id=prediction.id,
        odds_taken_id=quote.id,
        price_taken=Decimal(price),
        line_taken=None if line is None else Decimal(str(line)),
        ev_per_unit=Decimal("0.03000"),
        strategy=strategy,
        stake_units=Decimal(stake),
        bankroll_before=Decimal("100.000"),
        placed_at=placed_at,
        status=status,
    )
    s.add(bet)
    s.commit()
    return bet


def add_marker(s, game, kind=CAPTURE_CLOSING, at=CLOSING_AT):
    s.add(OddsSnapshotCapture(game_id=game.id, kind=kind, captured_at=at))
    s.commit()


def reload(s, row):
    s.refresh(row)
    return row


# --------------------------------------------------------------------------------------------------
# A) the pure helper: gaussian_clv_adjustment
# --------------------------------------------------------------------------------------------------


def test_gaussian_clv_adjustment_home():
    """Home side: Phi((L_bet - L_close)/sigma) with the home line convention (bet -3.5, close -5.0)."""
    result = gaussian_clv_adjustment(-3.5, -5.0, "home")
    assert result == pytest.approx(PHI_POS, abs=1e-9)
    assert result == pytest.approx(0.5422, abs=1e-4)


def test_gaussian_clv_adjustment_away():
    """Away side mirrors the home side: the away line is the mirror of the home line (+3.5 vs +5.0)."""
    result = gaussian_clv_adjustment(3.5, 5.0, "away")
    assert result == pytest.approx(PHI_POS, abs=1e-9)

    # The complementary form (same line, opposite side) is 1 - Phi(z).
    assert gaussian_clv_adjustment(-3.5, -5.0, "away") == pytest.approx(PHI_NEG, abs=1e-9)
    assert gaussian_clv_adjustment(3.5, 5.0, "home") == pytest.approx(PHI_NEG, abs=1e-9)
    assert gaussian_clv_adjustment(-3.5, -5.0, "away") == pytest.approx(1.0 - PHI_POS, abs=1e-9)


def test_gaussian_clv_adjustment_over_under():
    """Over and under with the same line are exact complements (sum to 1)."""
    over = gaussian_clv_adjustment(220.5, 220.5, "over")
    under = gaussian_clv_adjustment(220.5, 220.5, "under")
    assert over + under == pytest.approx(1.0, abs=1e-12)

    # A moved total line shifts both sides in opposite directions.
    over_moved = gaussian_clv_adjustment(225.5, 220.5, "over")
    under_moved = gaussian_clv_adjustment(225.5, 220.5, "under")
    assert over_moved + under_moved == pytest.approx(1.0, abs=1e-12)
    assert over_moved > over  # a higher line is a better over
    assert under_moved < under


def test_gaussian_clv_adjustment_zero_shift():
    """When l_bet == l_close the shift is exactly zero: Phi(0) = 0.5 for every side."""
    for side in ("home", "away", "over", "under"):
        assert gaussian_clv_adjustment(-3.5, -3.5, side) == pytest.approx(0.5, abs=1e-12)
        assert gaussian_clv_adjustment(220.5, 220.5, side) == pytest.approx(0.5, abs=1e-12)


def test_gaussian_clv_adjustment_missing_inputs():
    """Any missing (or non-numeric) input yields None instead of a fabricated number."""
    assert gaussian_clv_adjustment(None, -5.0, "home") is None
    assert gaussian_clv_adjustment(-3.5, None, "home") is None
    assert gaussian_clv_adjustment(None, None, "home") is None
    # A non-positive sigma disables the translation.
    assert gaussian_clv_adjustment(-3.5, -5.0, "home", sigma_margin=0) is None
    assert gaussian_clv_adjustment(-3.5, -5.0, "home", sigma_margin=-1) is None


# --------------------------------------------------------------------------------------------------
# B) fill_clv: the line-adjusted column
# --------------------------------------------------------------------------------------------------


def test_fill_clv_line_adjusted_when_line_moves(world):
    """The book closed off the bet's line: clv_pct stays NULL, clv_line_adjusted_pct is filled.

    With only one Pinnacle side captured the anchor falls back to the symmetric-market de-vig
    (``devig_two_way(d, d)`` = 0.5). The line shift is computed from there.
    """
    game = add_game(world)
    bet = place_bet(world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000")
    # Pinnacle closed at -5.0 (the line moved 1.5 pts) at -110 -> de-vigged fair is 0.5 (fallback).
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.home, -110, -5.0, captured_at=CLOSING_AT)
    add_marker(world, game)

    summary = fill_clv(world, NOW)

    bet = reload(world, bet)
    assert summary.line_moved == 1
    # The exact-line metric is not comparable -> NULL.
    assert bet.clv_pct is None
    assert bet.closing_price is None
    assert bet.closing_line == Decimal("-5.0")
    # The line-adjusted metric IS computed, from Pinnacle's de-vigged close.
    assert bet.clv_line_adjusted_pct is not None

    from math import erf, sqrt

    pin_fair = 0.5  # symmetric-market de-vig fallback (only one side captured)
    z = (-3.5 - (-5.0)) / 14.14
    shift = 0.5 * (1.0 + erf(z / sqrt(2.0))) - 0.5
    p_adjusted = pin_fair + shift
    p_adjusted_decimal = Decimal(f"{1.0 / p_adjusted:.4f}")
    expected = Decimal(f"{float(2.0) / float(p_adjusted_decimal) - 1.0:.5f}")
    assert bet.clv_line_adjusted_pct == expected


def test_fill_clv_line_adjusted_when_line_matches(world):
    """Same line on both sides: the line-adjusted metric is computed from the de-vigged anchor.

    With the old vig-inclusive anchor ``p_fair = 1/1.8`` (0.5556), a bet at 2.0 against the
    same-line close yielded +11.11%. With the de-vigged anchor (symmetric-market fallback
    ``p_fair = 0.5``), the same bet yields 0.0%: the 2.0 price exactly matches the de-vigged
    fair. The vig-inclusive ``clv_pct`` metric still shows +11.11% — the two metrics now diverge
    intentionally, because ``clv_line_adjusted_pct`` is the unbiased reference.
    """
    game = add_game(world)
    bet = place_bet(world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000")
    # Pinnacle closed at the SAME line (-3.5) at -125 -> 1.800 decimal. With symmetric-market
    # de-vig fallback (only one side captured) the anchor is 0.5.
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.home, -125, -3.5, captured_at=CLOSING_AT)
    add_marker(world, game)

    summary = fill_clv(world, NOW)

    bet = reload(world, bet)
    assert summary.filled == 1
    assert bet.clv_pct is not None
    assert bet.clv_line_adjusted_pct is not None
    # Zero shift -> p_adjusted = 0.5 -> p_adjusted_decimal = 2.0.
    # bet price 2.0 vs de-vigged fair 2.0 -> 0.0% line-adjusted CLV.
    assert float(bet.clv_line_adjusted_pct) == pytest.approx(0.0, abs=1e-3)
    assert bet.clv_line_adjusted_pct == Decimal("0.00000")
    # The vig-inclusive exact-line metric is a different animal: (2.0 / 1.8 - 1) * 100 = 11.11%.
    assert float(bet.clv_pct) == pytest.approx((2.0 / 1.8 - 1), abs=1e-4)


def test_fill_clv_line_adjusted_null_for_h2h(world):
    """h2h has no line: there is nothing to translate, so the column stays NULL."""
    game = add_game(world)
    bet = place_bet(world, game, MarketType.h2h, BetSide.home, american=100, price="2.0000")
    add_quote(world, game, "pinnacle", MarketType.h2h, BetSide.home, -125, None, captured_at=CLOSING_AT)
    add_marker(world, game)

    summary = fill_clv(world, NOW)

    bet = reload(world, bet)
    assert summary.filled == 1
    assert bet.clv_pct is not None
    assert bet.clv_line_adjusted_pct is None


def test_fill_clv_line_adjusted_null_without_pinnacle(world):
    """No Pinnacle in the sportsbook table: there is no sharp reference, so nothing is computed."""
    # Drop Pinnacle from the book universe entirely.
    world.exec(select(Sportsbook).where(Sportsbook.key == "pinnacle")).all()
    for book in world.exec(select(Sportsbook)).all():
        if book.key == "pinnacle":
            world.delete(book)
    world.commit()
    world.books.pop("pinnacle", None)

    game = add_game(world)
    # The bet is placed on FanDuel, the only remaining book.
    bet = place_bet(
        world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000", book="fanduel"
    )
    # FanDuel closed at -5.0 (the line moved).
    add_quote(world, game, "fanduel", MarketType.spreads, BetSide.home, -110, -5.0, captured_at=CLOSING_AT)
    add_marker(world, game)

    fill_clv(world, NOW)

    bet = reload(world, bet)
    assert bet.clv_pct is None
    assert bet.clv_line_adjusted_pct is None


def test_line_adjusted_clv_is_skipped_when_pinnacle_id_is_unknown(world):
    """Without a Pinnacle id the line-adjusted column must stay NULL.

    This pins the OBSERVABLE contract rather than one particular early return: the helper
    refuses to compute anything when it cannot name the sharp reference. (Internally the
    ``pinnacle_id is None`` guard and the Pinnacle quote lookup both enforce this; the test does
    not care which one fires.)
    """
    from app.services.settlement import _maybe_fill_line_adjusted_clv, _load_quotes

    game = add_game(world)
    bet = place_bet(world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000")
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.home, -110, -5.0, captured_at=CLOSING_AT)
    world.commit()

    quotes = _load_quotes(world, [game.id])
    pinnacle_id = world.books["pinnacle"].id

    # With the Pinnacle id the translation happens...
    _maybe_fill_line_adjusted_clv(
        world, bet, game.id, MarketType.spreads.value, BetSide.home.value, None, TIPOFF,
        Decimal("-3.5"), quotes, pinnacle_id,
    )
    assert bet.clv_line_adjusted_pct is not None
    with_pinnacle = bet.clv_line_adjusted_pct

    # ... and without it the helper refuses, even though the quotes are right there.
    bet.clv_line_adjusted_pct = None
    _maybe_fill_line_adjusted_clv(
        world, bet, game.id, MarketType.spreads.value, BetSide.home.value, None, TIPOFF,
        Decimal("-3.5"), quotes, None,
    )
    assert bet.clv_line_adjusted_pct is None
    assert with_pinnacle is not None


def test_line_adjusted_clv_ignores_quotes_of_other_books(world):
    """Only the sharp reference may anchor the translation, never another book."""
    from app.services.settlement import _maybe_fill_line_adjusted_clv, _load_quotes

    game = add_game(world)
    # The bet is on FanDuel, and Pinnacle never quoted this side: there is no anchor at all.
    bet = place_bet(
        world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000", book="fanduel"
    )
    add_quote(world, game, "fanduel", MarketType.spreads, BetSide.home, -110, -5.0, captured_at=CLOSING_AT)
    world.commit()

    quotes = _load_quotes(world, [game.id])
    _maybe_fill_line_adjusted_clv(
        world, bet, game.id, MarketType.spreads.value, BetSide.home.value, None, TIPOFF,
        Decimal("-3.5"), quotes, world.books["pinnacle"].id,
    )
    assert bet.clv_line_adjusted_pct is None


def test_line_adjusted_clv_is_skipped_for_non_spread_or_total_markets(world):
    """Guards the market restriction directly, independently of the "no line" guard.

    An h2h bet CAN carry a line in the database (both ``OddsHistory.line`` and
    ``ModelPrediction.line`` are nullable), so this case exercises the market check on its own:
    a line is present, Pinnacle is present, but h2h is out of scope for the translation.
    """
    from app.services.settlement import _maybe_fill_line_adjusted_clv, _load_quotes

    game = add_game(world)
    # A deliberately unusual h2h bet that carries a line, so the market check is the only guard.
    bet = place_bet(world, game, MarketType.h2h, BetSide.home, line=Decimal("-3.5"), american=100, price="2.0000")
    add_quote(world, game, "pinnacle", MarketType.h2h, BetSide.home, -110, Decimal("-3.5"), captured_at=CLOSING_AT)
    world.commit()

    quotes = _load_quotes(world, [game.id])
    pinnacle_id = world.books["pinnacle"].id

    _maybe_fill_line_adjusted_clv(
        world, bet, game.id, MarketType.h2h.value, BetSide.home.value, None, TIPOFF,
        Decimal("-3.5"), quotes, pinnacle_id,
    )
    assert bet.clv_line_adjusted_pct is None

    # The very same call on a spreads bet IS computed -> the difference is the market, not the inputs.
    spread_bet = place_bet(world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000")
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.home, -110, -5.0, captured_at=CLOSING_AT)
    world.commit()
    quotes = _load_quotes(world, [game.id])
    _maybe_fill_line_adjusted_clv(
        world, spread_bet, game.id, MarketType.spreads.value, BetSide.home.value, None, TIPOFF,
        Decimal("-3.5"), quotes, pinnacle_id,
    )
    assert spread_bet.clv_line_adjusted_pct is not None


def test_fill_clv_line_adjusted_away_spread(world):
    """Away side: the away line is the mirror of the home line, so the sign of the shift inverts.

    With only the away side captured the anchor uses the symmetric-market de-vig fallback
    (``pin_fair = 0.5``). The shift for ``+3.5 -> +5.0`` is negative (the line moved UP,
    i.e. a better line for the away bettor), so ``p_adjusted = (1 - pin_fair) - shift`` adds
    the magnitude of the shift.
    """
    game = add_game(world)
    # The away team is +3.5 (home is -3.5); Pinnacle closed the away side at +5.0.
    bet = place_bet(world, game, MarketType.spreads, BetSide.away, line=3.5, american=100, price="2.0000")
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.away, -110, 5.0, captured_at=CLOSING_AT)
    add_marker(world, game)

    summary = fill_clv(world, NOW)

    bet = reload(world, bet)
    assert summary.line_moved == 1
    assert bet.clv_pct is None
    assert bet.clv_line_adjusted_pct is not None

    from math import erf, sqrt

    pin_fair = 0.5  # symmetric-market de-vig fallback (only one side captured)
    z = (3.5 - 5.0) / 14.14
    shift = 0.5 * (1.0 + erf(z / sqrt(2.0))) - 0.5
    # Away side subtracts the shift from the complement of the fair prob.
    p_adjusted = (1.0 - pin_fair) - shift
    p_adjusted_decimal = Decimal(f"{1.0 / p_adjusted:.4f}")
    expected = Decimal(f"{float(2.0) / float(p_adjusted_decimal) - 1.0:.5f}")
    assert bet.clv_line_adjusted_pct == expected

    # Sign check: the away bettor took +3.5 while Pinnacle closed the away side at +5.0, i.e. a
    # BETTER line than the sharp market. A better line is worth a shorter price, so the
    # line-adjusted CLV is positive. The shift is negative because the away line moved UP.
    assert shift < 0.0
    assert float(bet.clv_line_adjusted_pct) > 0.0

    # The away shift is the mirror of the home shift (same 1.5 pt move, opposite sign).
    home_shift = 0.5 * (1.0 + erf((( -3.5) - (-5.0)) / 14.14 / sqrt(2.0))) - 0.5
    assert shift == pytest.approx(-home_shift, abs=1e-12)


def test_fill_clv_line_adjusted_is_null_when_the_bet_line_is_missing(world):
    """A spread bet with no line cannot be translated either."""
    game = add_game(world)
    bet = place_bet(world, game, MarketType.spreads, BetSide.home, line=None, american=100, price="2.0000")
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.home, -125, -3.5, captured_at=CLOSING_AT)
    add_marker(world, game)

    fill_clv(world, NOW)

    assert reload(world, bet).clv_line_adjusted_pct is None


def test_fill_clv_line_adjusted_ignores_quotes_after_tipoff(world):
    """Only Pinnacle quotes captured before tip-off may anchor the translation."""
    game = add_game(world)
    bet = place_bet(world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000")
    # The only other Pinnacle quote is AFTER tip-off -> it must not be used as the close.
    add_quote(
        world,
        game,
        "pinnacle",
        MarketType.spreads,
        BetSide.home,
        -110,
        -5.0,
        captured_at=TIPOFF + timedelta(minutes=30),
    )
    add_marker(world, game)

    fill_clv(world, NOW)

    bet = reload(world, bet)
    # The bet's own pre-tip-off quote at -3.5 is the only comparable quote, so it becomes the
    # "closing" quote (unchanged price -> 0 CLV), exactly like tests/test_settlement.py's
    # `test_quotes_after_tipoff_are_ignored`.
    assert bet.closing_line == Decimal("-3.5")
    assert float(bet.clv_pct) == 0.0
    # Same line -> zero shift -> the line-adjusted metric agrees with the plain one.
    assert float(bet.clv_line_adjusted_pct) == pytest.approx(0.0, abs=1e-6)


def test_fill_clv_line_adjusted_is_null_when_pinnacle_has_no_line(world):
    """A Pinnacle close without a line cannot anchor the translation."""
    game = add_game(world)
    bet = place_bet(world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000")
    # Pinnacle quoted the side but with no line at all.
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.home, -110, None, captured_at=CLOSING_AT)
    add_marker(world, game)

    fill_clv(world, NOW)

    bet = reload(world, bet)
    assert bet.clv_line_adjusted_pct is None


def test_fill_clv_line_adjusted_de_vigs_with_symmetric_fallback_when_only_one_side(world):
    """With only one Pinnacle side captured, the anchor uses the symmetric-market fallback.

    The fallback is ``devig_two_way(d, d)`` which collapses to ``0.5`` regardless of ``d``.
    This is honest: without the opposite side we cannot normalise the overround. At ``L_bet != L_close``
    (here ``-3.5`` vs ``-5.0``), the Gaussian shift still moves ``p_adjusted`` away from ``0.5``,
    producing a positive line-adjusted CLV for the bettor who took the better line.
    """
    game = add_game(world)
    bet = place_bet(world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000")
    # Only the home side is captured at -110 / -5.0; no away quote exists.
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.home, -110, -5.0, captured_at=CLOSING_AT)
    add_marker(world, game)

    fill_clv(world, NOW)

    bet = reload(world, bet)
    assert bet.clv_line_adjusted_pct is not None
    # p_fair = 0.5 (symmetric fallback), line moved 1.5 pts in bettor's favour.
    # shift = Phi(1.5/14.14) - 0.5 > 0; p_adjusted = 0.5 + shift; CLV > 0.
    from math import erf, sqrt
    shift = 0.5 * (1.0 + erf(((-3.5) - (-5.0)) / 14.14 / sqrt(2.0))) - 0.5
    p_adjusted = 0.5 + shift
    p_adjusted_decimal = Decimal(f"{1.0 / p_adjusted:.4f}")
    expected = Decimal(f"{float(2.0) / float(p_adjusted_decimal) - 1.0:.5f}")
    assert bet.clv_line_adjusted_pct == expected
    assert float(bet.clv_line_adjusted_pct) > 0.0


def test_fill_clv_line_adjusted_same_line_same_price_is_zero_when_price_is_devigged_fair(world):
    """The key invariant the user required: at ``L_bet == L_close`` and a ``price_taken`` that
    matches the de-vigged fair (``2.0`` at a symmetric -110/-110 Pinnacle close), the adjusted
    CLV is exactly ``0.0%``. This replaces the old vig-inclusive inflation: if the bet took the
    vig-inclusive -110 (``price=1.9090``), the adjusted CLV is ``-4.55%`` (the vig is the cost
    of taking the price, not an inflation of the metric).
    """
    game = add_game(world)
    # Two bets on the same game but with different strategies (so the (prediction_id, strategy)
    # unique key does not collide). One took the de-vigged fair price (2.0), the other the
    # vig-inclusive -110 price (1.9090).
    bet_devig = place_bet(
        world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000",
        strategy=StakingStrategy.flat,
    )
    bet_vig = place_bet(
        world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="1.9090",
        strategy=StakingStrategy.kelly_fractional,
    )
    # Both sides of Pinnacle at -110/-110, same line -3.5: devig_two_way(1.909, 1.909) = (0.5, 0.5).
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.home, -110, -3.5, captured_at=CLOSING_AT)
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.away, -110, 3.5, captured_at=CLOSING_AT)
    add_marker(world, game)

    fill_clv(world, NOW)

    bet_devig = reload(world, bet_devig)
    bet_vig = reload(world, bet_vig)
    # De-vigged price taken: CLV = 0.0% (0.0 fraction, matches sharp reference exactly).
    assert float(bet_devig.clv_line_adjusted_pct) == pytest.approx(0.0, abs=1e-4)
    # Vig-inclusive price taken: CLV = -4.55% (-0.0455 fraction, same unit as clv_pct).
    assert float(bet_vig.clv_line_adjusted_pct) == pytest.approx(-0.0455, abs=1e-4)


def test_fill_clv_line_adjusted_uses_de_vigged_fair_when_both_sides_available(world):
    """When both sides of Pinnacle's close are captured, the anchor is the two-way de-vigged fair,
    not the vig-inclusive implied probability. At -125/-115 the vig-inclusive home implied is
    1/1.8 = 0.5556 but the de-vigged fair is devig_two_way(1.8, 1.870) = ~0.5250.
    """
    game = add_game(world)
    bet = place_bet(world, game, MarketType.spreads, BetSide.home, line=-3.5, american=100, price="2.0000")
    # Pinnacle at -125 home / -115 away, same line -5.0
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.home, -125, -5.0, captured_at=CLOSING_AT)
    add_quote(world, game, "pinnacle", MarketType.spreads, BetSide.away, -115, 5.0, captured_at=CLOSING_AT)
    add_marker(world, game)

    fill_clv(world, NOW)

    bet = reload(world, bet)
    assert bet.clv_line_adjusted_pct is not None

    from math import erf, sqrt

    # de-vigged fair: devig_two_way(1.8, 1.870)[0]
    p_fair_home_de_vigged = 1.0 / 1.8 / (1.0 / 1.8 + 1.0 / 1.870)
    # shift from L_bet=-3.5 to L_close=-5.0
    shift = 0.5 * (1.0 + erf(((-3.5) - (-5.0)) / 14.14 / sqrt(2.0))) - 0.5
    p_adjusted = p_fair_home_de_vigged + shift
    clv_expected = 2.0 / float(Decimal(f"{1.0 / p_adjusted:.4f}")) - 1.0

    assert float(bet.clv_line_adjusted_pct) == pytest.approx(clv_expected, abs=1e-4)
    # ... and it is materially below what the vig-inclusive variant would produce.
    vig_inclusive_home = 1.0 / 1.8  # 0.5556 (no de-vig)
    p_adjusted_vig = vig_inclusive_home + shift
    clv_vig = 2.0 / float(Decimal(f"{1.0 / p_adjusted_vig:.4f}")) - 1.0
    assert float(bet.clv_line_adjusted_pct) < clv_vig


# --------------------------------------------------------------------------------------------------
# C) the props API credit guard
# --------------------------------------------------------------------------------------------------


def test_props_min_remaining_is_35():
    """The props floor is stricter than the generic floor."""
    assert PROPS_MIN_REMAINING == 35
    assert DEFAULT_MIN_REMAINING == 25
    assert PROPS_MIN_REMAINING != DEFAULT_MIN_REMAINING
    assert PROPS_MIN_REMAINING > DEFAULT_MIN_REMAINING


@pytest.fixture
def isolated_props(monkeypatch, tmp_path):
    """Isolates the props endpoints from the cache file, the network and the stats DB."""
    monkeypatch.setattr(props_module, "CACHE_FILE", tmp_path / "last_props_cache.json")
    monkeypatch.setattr(props_module, "_cached_response", None)
    monkeypatch.setattr(props_module, "_last_computed_time", None)
    monkeypatch.setattr(
        InjuryScraperService,
        "fetch_injury_report",
        lambda self: InjuryReport(available=False, reason="test: no official report", rows=[]),
    )
    monkeypatch.setattr(
        GeminiAnalyzerService,
        "analyze_injuries_and_news",
        lambda self, items: SlateAnalysisResult(modifiers=[], slate_summary="Test slate."),
    )
    monkeypatch.setattr(
        props_module, "load_player_baselines", lambda *a, **k: get_standard_star_baselines()
    )
    # The real floor depends on the day of the month (test_credit_budget.py); here it is the last day.
    monkeypatch.setattr(props_module, "on_demand_props_floor", lambda now: PROPS_MIN_REMAINING)
    return monkeypatch


def test_props_endpoint_uses_props_min_remaining(isolated_props):
    """_compute_today_props must pass the on-demand floor to the odds service."""
    captured = {}

    def fake_get_slate_props_map(self, min_remaining=None):
        captured["min_remaining"] = min_remaining
        self.last_fetch_live = False
        return {}

    isolated_props.setattr(OddsApiService, "get_slate_props_map", fake_get_slate_props_map)

    props_module._compute_today_props()

    assert captured["min_remaining"] == PROPS_MIN_REMAINING == 35
    assert captured["min_remaining"] != DEFAULT_MIN_REMAINING


def test_props_endpoint_raises_insufficient_quota_below_35(isolated_props):
    """With 30 credits left the 6-credit props fetch must be refused by the 35-credit floor."""
    from app.services.credit_budget import credit_guard

    # The guard refuses: 30 - 6 = 24 < 35.
    allowed, reason = credit_guard(30, 6, PROPS_MIN_REMAINING)
    assert allowed is False and "35" in reason

    def fake_get_slate_props_map(self, min_remaining=None):
        # Same arithmetic as OddsApiService.get_slate_props_map: cost = 2 events x 3 markets.
        cost = 2 * 3
        allowed, reason = credit_guard(self.requests_remaining, cost, min_remaining)
        if not allowed:
            raise InsufficientQuotaError(f"Credit guard refused props fetch: {reason}")
        self.last_fetch_live = False
        return {}

    isolated_props.setattr(OddsApiService, "get_slate_props_map", fake_get_slate_props_map)
    isolated_props.setattr(OddsApiService, "__init__", lambda self, *a, **k: setattr(self, "requests_remaining", 30))

    with pytest.raises(InsufficientQuotaError):
        props_module._compute_today_props()


def test_props_endpoint_allows_the_fetch_at_exactly_the_floor(isolated_props):
    """At 41 credits the 6-credit fetch leaves 35 -> exactly the floor -> allowed."""
    from app.services.credit_budget import credit_guard

    allowed, _ = credit_guard(41, 6, PROPS_MIN_REMAINING)
    assert allowed is True

    captured = {}

    def fake_get_slate_props_map(self, min_remaining=None):
        captured["min_remaining"] = min_remaining
        self.last_fetch_live = False
        return {
            "Luka Doncic": {
                "PTS": PropBetLine(
                    stat_type="PTS", line=44.5, over_odds=-110, under_odds=-110, bookmaker="bravo"
                ),
            }
        }

    isolated_props.setattr(OddsApiService, "get_slate_props_map", fake_get_slate_props_map)

    props_module._compute_today_props()

    assert captured["min_remaining"] == 35
