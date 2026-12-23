"""
How The Odds API credits are spent (pure, no I/O): the per-call guard and the monthly budget of the scheduled tick.

The free plan gives 500 credits per calendar month. An opening capture is what makes a day's predictions and bets
possible, so the tick keeps enough credits for one opening on every day left before the reset: a closing capture only
spends what is left above that reserve, and player props (shadow evaluation only) also need the month to be on pace.
"""
import calendar
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone, tzinfo
import math
from typing import Optional, Tuple

MONTHLY_CREDITS = 500
OPENING_CREDITS = 3  # one whole-slate call: h2h, spreads and totals
DEFAULT_MIN_REMAINING = 25
PROPS_MIN_REMAINING = 35  # lowest floor for the on-demand props of the web page (2 events x 3 markets = 6 credits)


def credit_guard(remaining: Optional[int], cost: int, min_remaining: int) -> Tuple[bool, str]:
    """Allows a call only if the quota left AFTER paying `cost` stays at or above `min_remaining`."""
    if cost <= 0:
        return True, "free call"
    if remaining is None:
        return False, "remaining quota unknown; refusing to spend credits blind"
    if remaining - cost < min_remaining:
        return False, f"{remaining} credits remaining, call costs {cost}, floor is {min_remaining}"
    return True, f"{remaining} credits remaining, call costs {cost}"


def days_after_today(now: datetime, local_tz: Optional[tzinfo] = None) -> int:
    """Local calendar days after today that still belong to this quota month (it resets on the 1st, 00:00 UTC)."""
    now = now.replace(tzinfo=timezone.utc) if now.tzinfo is None else now.astimezone(timezone.utc)
    days = calendar.monthrange(now.year, now.month)[1]
    reset = datetime(now.year, now.month, 1, tzinfo=timezone.utc) + timedelta(days=days)
    last_day = (reset - timedelta(seconds=1)).astimezone(local_tz).date()
    return max(0, (last_day - now.astimezone(local_tz).date()).days)


@dataclass(frozen=True)
class CreditFloors:
    """The lowest balance each kind of paid call may leave behind."""

    opening: int
    closing: int
    props: int


def credit_floors(
    now: datetime,
    min_remaining: int = DEFAULT_MIN_REMAINING,
    local_tz: Optional[tzinfo] = None,
    opening_done: bool = True,
) -> CreditFloors:
    """``opening_done`` False also reserves today's opening."""
    now = now.replace(tzinfo=timezone.utc) if now.tzinfo is None else now.astimezone(timezone.utc)
    days_left = days_after_today(now, local_tz)
    openings = days_left + (0 if opening_done else 1)
    closing = min_remaining + OPENING_CREDITS * openings
    days_in_month = calendar.monthrange(now.year, now.month)[1]
    # West of UTC the new quota starts on the local evening before the 1st, when every day of the month is still ahead:
    # that evening is allowed to spend like the first day, or the full 500 credits would count as "behind".
    ahead = min(days_left, days_in_month - 1)
    on_pace = min_remaining + math.ceil((MONTHLY_CREDITS - min_remaining) * ahead / days_in_month)
    return CreditFloors(opening=min_remaining, closing=closing, props=max(closing, on_pace))


def on_demand_props_floor(now: datetime, local_tz: Optional[tzinfo] = None) -> int:
    """Floor of the props a person asks for: no monthly pace, but the openings still due (today's too) stay reserved."""
    return max(PROPS_MIN_REMAINING, credit_floors(now, local_tz=local_tz, opening_done=False).closing)
