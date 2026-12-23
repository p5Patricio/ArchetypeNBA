"""
Do official injury reports known at the bettable instant predict where Pinnacle's spread moves? READ-ONLY evaluation.

For every leak-safe entry (``line_movement.entry_paths``, D-71) the reported absences are weighted by the player's
impact proxy (``analytics.availability``) and by ``1 - availability_prob``:

- ``known``: home minus away expected missing impact in the newest report published at or before the entry. This is the
  only version a bet could use. A positive value means the home side is weaker, so the home line should rise.
- ``news``: the same difference in the last report before the tip, minus ``known``. Nobody has it at the entry; it is
  the positive control that shows whether the method can see an effect at all.
- ``move_after_report``: close minus the first quote at or after that last report. ``news`` explaining it would mean the
  line is still adjusting when the report is out, i.e. that reacting to a report could pay.

A report without any row for the game is "no information", never "nobody is missing".
"""
from bisect import bisect_left, bisect_right
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Callable, Dict, List, Mapping, Optional, Sequence, Tuple

import numpy as np
from sqlalchemy import select
from sqlmodel import Session

from app.analytics.availability import DEFAULT_ROTATION_MIN_GP, compute_player_impact, compute_production_score
from app.models import InjuryEntry, InjuryReportSnapshot, PlayerGameLog, Season, Team

MAX_REPORT_AGE = timedelta(hours=36)
STAT_FIELDS = ("pts", "fgm", "fga", "ftm", "fta", "oreb", "dreb", "reb", "ast", "stl", "blk", "tov", "pf")

GameKey = Tuple[str, int]  # (report date "MM/DD/YYYY", team id)
Impact = Callable[[int, date], float]


def _aware(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


@dataclass(frozen=True)
class Report:
    published_at: datetime
    rows: Mapping[GameKey, Sequence[Tuple[int, float]]]  # -> (player id, availability probability)


class ReportBook:
    """Reports in publication order, with "the newest one at or before an instant"."""

    def __init__(self, reports: Sequence[Report]):
        self.reports = sorted(reports, key=lambda r: r.published_at)
        self._times = [r.published_at for r in self.reports]

    def _index(self, at: datetime, strictly_before: bool) -> Optional[int]:
        i = (bisect_left if strictly_before else bisect_right)(self._times, at) - 1
        return None if i < 0 or at - self._times[i] > MAX_REPORT_AGE else i

    def newest_time(self, at: datetime, *, strictly_before: bool = False) -> Optional[datetime]:
        """Publication time of the report ``missing_difference`` reads for the same arguments."""
        i = self._index(_aware(at), strictly_before)
        return None if i is None else self._times[i]

    def missing_difference(
        self, at: datetime, game_date: date, home_team_id: int, away_team_id: int, impact: Impact, *, strictly_before: bool = False
    ) -> Optional[float]:
        """Home minus away expected missing impact, or None when no fresh report covers the game."""
        i = self._index(_aware(at), strictly_before)
        if i is None:
            return None
        day = game_date.strftime("%m/%d/%Y")
        home, away = (self.reports[i].rows.get((day, team)) for team in (home_team_id, away_team_id))
        if home is None and away is None:
            return None
        totals = [sum(impact(pid, game_date) * (1.0 - prob) for pid, prob in side or ()) for side in (home, away)]
        return totals[0] - totals[1]


@dataclass(frozen=True)
class MoveRow:
    key: str
    tip: datetime
    move: float  # close - entry, home line
    known: float
    news: Optional[float]
    move_after_report: Optional[float] = None  # None when the last report is not newer than the entry


def slope(x: Sequence[float], y: Sequence[float]) -> float:
    """OLS slope with an intercept; 0.0 when ``x`` does not vary."""
    x_arr, y_arr = np.asarray(x, dtype=float), np.asarray(y, dtype=float)
    dx = x_arr - x_arr.mean()
    var = float(dx @ dx)
    return 0.0 if var <= 0 else float(dx @ (y_arr - y_arr.mean())) / var


def slope_ci(x: Sequence[float], y: Sequence[float], seed: int, n_boot: int) -> Tuple[float, float, float]:
    """(slope, low, high): seeded 95% bootstrap over games."""
    x_arr, y_arr = np.asarray(x, dtype=float), np.asarray(y, dtype=float)
    rng = np.random.default_rng(seed)
    draws = [slope(x_arr[i], y_arr[i]) for i in (rng.integers(0, len(x_arr), len(x_arr)) for _ in range(n_boot))]
    low, high = np.percentile(draws, [2.5, 97.5])
    return slope(x_arr, y_arr), float(low), float(high)


def walk_forward_moves(rows: Sequence[MoveRow], min_train: int = 100) -> Dict[str, float]:
    """``key`` -> move predicted from ``known`` by a line fitted only on games of EARLIER calendar months."""
    out: Dict[str, float] = {}
    by_month: Dict[Tuple[int, int], List[MoveRow]] = defaultdict(list)
    for row in rows:
        by_month[(row.tip.year, row.tip.month)].append(row)
    past: List[MoveRow] = []
    for month in sorted(by_month):
        if len(past) >= min_train:
            x, y = [r.known for r in past], [r.move for r in past]
            b = slope(x, y)
            a = float(np.mean(y)) - b * float(np.mean(x))
            out.update({r.key: a + b * r.known for r in by_month[month]})
        past.extend(by_month[month])
    return out


# ------------------------------------------------------------------------------------------------ database inputs

def load_reports(session: Session, since: datetime) -> ReportBook:
    team_ids: Dict[str, int] = {}
    for team_id, full_name, abbreviation in session.execute(select(Team.id, Team.full_name, Team.abbreviation)).all():
        if full_name != abbreviation:  # the junk rows of the table repeat the abbreviation as the name
            team_ids[full_name] = team_id
    rows: Dict[int, Dict[GameKey, List[Tuple[int, float]]]] = defaultdict(lambda: defaultdict(list))
    published = {
        sid: _aware(at) for sid, at in session.execute(
            select(InjuryReportSnapshot.id, InjuryReportSnapshot.report_timestamp)
            .where(InjuryReportSnapshot.report_timestamp >= since)
        ).all()
    }
    for sid, day, team, player_id, prob in session.execute(
        select(InjuryEntry.snapshot_id, InjuryEntry.game_date, InjuryEntry.team_name, InjuryEntry.player_id,
               InjuryEntry.availability_prob)
        .join(InjuryReportSnapshot, InjuryReportSnapshot.id == InjuryEntry.snapshot_id)
        .where(InjuryReportSnapshot.report_timestamp >= since)
    ).all():
        team_id = team_ids.get(team)
        if team_id is not None and player_id is not None and prob is not None:
            rows[sid][(day, team_id)].append((player_id, float(prob)))
    return ReportBook([Report(at, dict(rows.get(sid, {}))) for sid, at in published.items()])


def load_impacts(session: Session) -> Impact:
    """Impact proxy of a player from games strictly before a date: this season, or the previous one under 5 games."""
    labels = dict(session.execute(select(Season.id, Season.season_label)).all())
    recent = sorted(labels.values(), reverse=True)[:3]
    season_ids = [sid for sid, label in labels.items() if label in recent]
    logs: Dict[int, Dict[str, List[tuple]]] = defaultdict(lambda: defaultdict(list))
    columns = [getattr(PlayerGameLog, name) for name in STAT_FIELDS]
    for player_id, season_id, day, minutes, *stats in session.execute(
        select(PlayerGameLog.player_id, PlayerGameLog.season_id, PlayerGameLog.game_date, PlayerGameLog.min, *columns)
        .where(PlayerGameLog.season_id.in_(season_ids), PlayerGameLog.min > 0)
        .order_by(PlayerGameLog.game_date)
    ).all():
        logs[player_id][labels[season_id]].append((day, [float(v or 0.0) for v in (minutes, *stats)]))
    cache: Dict[Tuple[int, date], float] = {}

    def impact(player_id: int, day: date) -> float:
        if (player_id, day) not in cache:
            cache[(player_id, day)] = _impact(logs.get(player_id, {}), day)
        return cache[(player_id, day)]

    return impact


def _impact(by_season: Mapping[str, Sequence[tuple]], day: date) -> float:
    for label in sorted(by_season, reverse=True):
        games = [values for played, values in by_season[label] if played < day]
        if len(games) < DEFAULT_ROTATION_MIN_GP:
            continue
        totals = np.sum(np.asarray(games), axis=0)
        minutes = float(totals[0])
        score = compute_production_score(**{name: float(v) for name, v in zip(STAT_FIELDS, totals[1:])})
        return compute_player_impact(minutes / len(games), score / minutes)
    return 0.0
