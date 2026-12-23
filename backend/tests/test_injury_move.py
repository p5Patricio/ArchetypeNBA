"""Injury reports vs line move: only what was published by the instant counts, and silence is not "nobody is out"."""
from datetime import date, datetime, timedelta, timezone

import pytest

from app.services import injury_move as im

DAY = date(2026, 11, 20)
KEY = "11/20/2026"
HOME, AWAY = 1, 2
NOON = datetime(2026, 11, 20, 17, 0, tzinfo=timezone.utc)
IMPACTS = {10: 8.0, 20: 4.0}


def impact(player_id, _day):
    return IMPACTS[player_id]


def book(*reports):
    return im.ReportBook([im.Report(at, rows) for at, rows in reports])


def test_missing_players_are_weighted_by_impact_and_status():
    reports = book((NOON, {(KEY, HOME): [(10, 0.0)], (KEY, AWAY): [(20, 0.5)]}))
    assert reports.missing_difference(NOON, DAY, HOME, AWAY, impact) == pytest.approx(8.0 - 2.0)


def test_a_report_published_after_the_instant_is_not_used():
    reports = book(
        (NOON, {(KEY, HOME): [(10, 1.0)]}),
        (NOON + timedelta(minutes=30), {(KEY, HOME): [(10, 0.0)]}),
    )
    assert reports.missing_difference(NOON + timedelta(minutes=29), DAY, HOME, AWAY, impact) == 0.0
    assert reports.missing_difference(NOON + timedelta(minutes=30), DAY, HOME, AWAY, impact) == 8.0
    at_tip = {"strictly_before": True}
    assert reports.missing_difference(NOON + timedelta(minutes=30), DAY, HOME, AWAY, impact, **at_tip) == 0.0
    assert reports.newest_time(NOON + timedelta(minutes=30), **at_tip) == NOON


def test_silence_about_the_game_or_an_old_report_is_no_information():
    reports = book((NOON, {(KEY, 99): [(10, 0.0)]}))
    assert reports.missing_difference(NOON, DAY, HOME, AWAY, impact) is None
    assert reports.missing_difference(NOON - timedelta(minutes=1), DAY, HOME, AWAY, impact) is None
    fresh = book((NOON, {(KEY, HOME): [(10, 0.0)]}))
    assert fresh.missing_difference(NOON + timedelta(hours=37), DAY, HOME, AWAY, impact) is None


def test_slope_recovers_a_known_line_and_a_constant_input_has_none():
    x = [float(i) for i in range(40)]
    assert im.slope(x, [3.0 + 0.5 * v for v in x]) == pytest.approx(0.5)
    assert im.slope([1.0] * 5, [1.0, 2.0, 3.0, 4.0, 5.0]) == 0.0
    b, low, high = im.slope_ci(x, [3.0 + 0.5 * v for v in x], seed=1, n_boot=50)
    assert (b, low, high) == pytest.approx((0.5, 0.5, 0.5))


def test_walk_forward_never_learns_from_the_month_it_predicts():
    def rows(november_move):
        out = [im.MoveRow(f"o{i}", datetime(2026, 10, 25, tzinfo=timezone.utc), 0.1 * i, float(i), None) for i in range(5)]
        return out + [im.MoveRow("n", datetime(2026, 11, 2, tzinfo=timezone.utc), november_move, 7.0, None)]

    assert im.walk_forward_moves(rows(0.0), min_train=5) == pytest.approx({"n": 0.7})
    assert im.walk_forward_moves(rows(99.0), min_train=5) == pytest.approx({"n": 0.7})
    assert im.walk_forward_moves(rows(0.0), min_train=6) == {}


def test_impact_uses_only_earlier_games_and_falls_back_to_the_previous_season_by_label():
    def games(points, start, n):
        stats = [30.0, points] + [0.0] * (len(im.STAT_FIELDS) - 1)
        return [(start + timedelta(days=i), stats) for i in range(n)]

    seasons = {"2025-26": games(30.0, date(2026, 1, 1), 10), "2026-27": games(15.0, date(2026, 11, 1), 6)}
    late, early = im._impact(seasons, date(2026, 11, 30)), im._impact(seasons, date(2026, 11, 3))
    assert late == pytest.approx(30 * (0.5 - 0.2))  # 15 points in 30 minutes against the 0.2 replacement rate
    assert early == pytest.approx(30 * (1.0 - 0.2))
    assert im._impact({}, date(2026, 11, 3)) == 0.0
