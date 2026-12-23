"""The monthly credit budget: openings are reserved, props need the month to be on pace."""
from datetime import datetime, timedelta, timezone

import pytest

from app.services.credit_budget import credit_floors, credit_guard, days_after_today, on_demand_props_floor

MEXICO = timezone(timedelta(hours=-6))


def at(day, hour=20, month=12):
    return datetime(2026, month, day, hour, tzinfo=timezone.utc)


@pytest.mark.parametrize(
    "now,tz,expected",
    [
        (at(1), timezone.utc, 30),
        (at(23), timezone.utc, 8),
        (at(31), timezone.utc, 0),
        (at(23), MEXICO, 8),
        (at(24, hour=3), MEXICO, 8),  # still the 23rd in Mexico City
        (at(31, hour=23), MEXICO, 0),
        (at(28, month=2), timezone.utc, 0),
    ],
)
def test_days_left_are_local_days_before_the_utc_reset(now, tz, expected):
    assert days_after_today(now, tz) == expected


def test_a_closing_leaves_one_opening_for_every_remaining_day():
    floors = credit_floors(at(23), 25, timezone.utc)
    assert (floors.opening, floors.closing) == (25, 25 + 3 * 8)


def test_todays_opening_is_reserved_until_it_is_captured():
    assert credit_floors(at(23), 25, timezone.utc, opening_done=False).closing == 25 + 3 * 9


def test_props_stop_when_the_month_is_behind_pace_and_run_when_it_is_on_pace():
    floors = credit_floors(at(23), 25, timezone.utc)
    assert not credit_guard(72, 1, floors.props)[0]  # the real balance on 2026-12-23
    assert credit_guard(160, 1, floors.props)[0]
    assert credit_guard(497, 1, credit_floors(at(1), 25, timezone.utc).props)[0]  # first day, after the opening


def test_on_the_last_day_everything_above_the_minimum_can_be_spent():
    floors = credit_floors(at(31), 25, timezone.utc)
    assert (floors.opening, floors.closing, floors.props) == (25, 25, 25)


def test_the_remaining_month_always_affords_its_openings():
    """Spending down to the closing floor every day still leaves every later opening affordable."""
    balance = 72
    for day in range(23, 32):
        floors = credit_floors(at(day), 25, timezone.utc, opening_done=False)
        assert credit_guard(balance, 3, floors.opening)[0], day
        balance -= 3
        floors = credit_floors(at(day), 25, timezone.utc)
        while credit_guard(balance, 3, floors.closing)[0]:
            balance -= 3
    assert balance >= 25


@pytest.mark.parametrize("now", [at(1, hour=1, month=m) for m in (2, 3, 12)])
def test_a_fresh_quota_can_be_used_on_the_local_evening_before_the_first(now):
    """19:00 in Mexico City is already the 1st in UTC: the balance is 500 and nothing is behind pace."""
    assert credit_guard(500, 1, credit_floors(now, 25, MEXICO).props)[0]


def test_on_demand_props_keep_the_openings_still_due():
    assert on_demand_props_floor(at(23), timezone.utc) == 25 + 3 * 9
    assert on_demand_props_floor(at(31), timezone.utc) == 35
