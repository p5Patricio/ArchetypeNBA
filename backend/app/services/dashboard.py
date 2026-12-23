"""Compose the read-only, failure-isolated dashboard summary."""
from collections import defaultdict
from datetime import datetime, timedelta, timezone
import logging
from typing import Callable, Mapping, Optional
from zoneinfo import ZoneInfo

from sqlmodel import Session, select

from app.analytics.betting_policy import START_BANKROLL
from app.models import (
    BetSide,
    BetStatus,
    Game,
    MarketType,
    ModelPrediction,
    ModelVersion,
    OddsHistory,
    SimulatedBet,
    Sportsbook,
    StakingStrategy,
    Team,
)
from app.schemas import DashboardSection, DashboardSummaryResponse
from app.services import model_registry
from app.services.injury_scraper import InjuryScraperService
from app.services.league_report import build_league
from app.services.news import read_news_cache
from app.services.paper_report import build_report
from app.services.prediction_recorder import _aware_utc
from app.services.roster_moves import RosterDataUnavailable, get_roster_moves
from app.services.scheduler_status import (
    SchedulerUnavailable,
    get_scheduler_status,
    latest_odds_credits,
)
from app.services.telegram_service import TelegramService
from app.services.week_view import _load_quotes_for_games, _sharp_h2h_pair

logger = logging.getLogger(__name__)

MEXICO_CITY_TZ = ZoneInfo("America/Mexico_City")
GAME_HORIZON = timedelta(hours=36)
SETTLED_STATUSES = (BetStatus.won, BetStatus.lost, BetStatus.push)


class SectionUnavailable(Exception):
    """A section has a truthful unavailable reason rather than usable data."""


def _enum_value(value) -> str:
    return value.value if hasattr(value, "value") else str(value)


def _games_and_edges(session: Session, now: Optional[datetime] = None) -> dict:
    """Build today's/36-hour games and stored champion-vs-Pinnacle gaps."""
    now = _aware_utc(now) if now is not None else datetime.now(timezone.utc)
    local_start = now.astimezone(MEXICO_CITY_TZ).replace(hour=0, minute=0, second=0, microsecond=0)
    window_start = local_start.astimezone(timezone.utc)
    window_end = now + GAME_HORIZON
    games = [
        game
        for game in session.execute(
            select(Game).where(Game.status != "postponed").order_by(Game.commence_time, Game.id)
        ).scalars()
        if window_start <= _aware_utc(game.commence_time) <= window_end
    ]
    if not games:
        return {"games": [], "edges": []}

    game_ids = [game.id for game in games]
    team_ids = {game.home_team_id for game in games} | {game.away_team_id for game in games}
    teams = {
        team.id: team
        for team in session.execute(select(Team).where(Team.id.in_(team_ids))).scalars()
    }
    champion = model_registry.get_champion(session)
    predictions: dict[tuple[int, str], ModelPrediction] = {}
    if champion is not None:
        rows = session.execute(
            select(ModelPrediction).where(
                ModelPrediction.model_version_id == champion.id,
                ModelPrediction.game_id.in_(game_ids),
                ModelPrediction.market == MarketType.h2h,
                ModelPrediction.player_id.is_(None),
            )
        ).scalars().all()
        for prediction in rows:
            key = (prediction.game_id, _enum_value(prediction.side))
            previous = predictions.get(key)
            candidate_order = (
                _aware_utc(prediction.predicted_at) if prediction.predicted_at else datetime.min.replace(tzinfo=timezone.utc),
                prediction.id,
            )
            previous_order = (
                _aware_utc(previous.predicted_at) if previous is not None and previous.predicted_at else datetime.min.replace(tzinfo=timezone.utc),
                previous.id if previous is not None else -1,
            )
            if previous is None or candidate_order > previous_order:
                predictions[key] = prediction

    quotes_by_game = _load_quotes_for_games(session, game_ids, now)
    game_items = []
    edges = []
    for game in games:
        home = teams.get(game.home_team_id)
        away = teams.get(game.away_team_id)
        home_abbr = home.abbreviation if home else str(game.home_team_id)
        away_abbr = away.abbreviation if away else str(game.away_team_id)
        home_prediction = predictions.get((game.id, BetSide.home.value))
        away_prediction = predictions.get((game.id, BetSide.away.value))
        home_prob = float(home_prediction.model_prob) if home_prediction is not None else None
        away_prob = float(away_prediction.model_prob) if away_prediction is not None else None
        if home_prob is None and away_prob is not None:
            home_prob = 1.0 - away_prob
        if away_prob is None and home_prob is not None:
            away_prob = 1.0 - home_prob
        champion_prediction = None
        if champion is not None and home_prob is not None and away_prob is not None:
            source = home_prediction or away_prediction
            champion_prediction = {
                "model_id": champion.id,
                "model_name": champion.name,
                "model_version": champion.version,
                "home_prob": round(home_prob, 5),
                "away_prob": round(away_prob, 5),
                "projection": float(source.projection) if source is not None and source.projection is not None else None,
                "predicted_at": source.predicted_at if source is not None else None,
            }

        fair_home, fair_away = _sharp_h2h_pair(quotes_by_game.get(game.id, []))
        market = None
        if fair_home is not None and fair_away is not None:
            market = {"home_prob": fair_home, "away_prob": fair_away, "book": "pinnacle"}
        if champion_prediction is not None and market is not None:
            for side, model_prob, market_prob in (
                (BetSide.home.value, home_prob, fair_home),
                (BetSide.away.value, away_prob, fair_away),
            ):
                edges.append(
                    {
                        "game_id": game.id,
                        "commence_time": game.commence_time,
                        "matchup": f"{away_abbr} @ {home_abbr}",
                        "side": side,
                        "model_prob": round(model_prob, 4),
                        "market_prob": market_prob,
                        "edge": round(model_prob - market_prob, 4),
                    }
                )

        game_items.append(
            {
                "id": game.id,
                "commence_time": game.commence_time,
                "status": game.status,
                "home_score": game.home_score,
                "away_score": game.away_score,
                "home_team": {
                    "id": game.home_team_id,
                    "name": home.full_name if home else None,
                    "abbreviation": home_abbr,
                },
                "away_team": {
                    "id": game.away_team_id,
                    "name": away.full_name if away else None,
                    "abbreviation": away_abbr,
                },
                "champion_prediction": champion_prediction,
                "market": market,
            }
        )

    edges.sort(key=lambda item: (-abs(item["edge"]), item["commence_time"], item["game_id"]))
    return {"games": game_items, "edges": edges[:10]}


def _upcoming_bets(session: Session, now: Optional[datetime] = None) -> list[dict]:
    now = _aware_utc(now) if now is not None else datetime.now(timezone.utc)
    rows = session.execute(
        select(SimulatedBet, ModelPrediction, Game, OddsHistory.sportsbook_id)
        .join(ModelPrediction, ModelPrediction.id == SimulatedBet.prediction_id)
        .join(Game, Game.id == ModelPrediction.game_id)
        .join(OddsHistory, OddsHistory.id == SimulatedBet.odds_taken_id)
        .where(SimulatedBet.status == BetStatus.pending)
        .order_by(Game.commence_time, SimulatedBet.id)
    ).all()
    upcoming = [row for row in rows if _aware_utc(row[2].commence_time) > now][:20]
    team_ids = {team_id for row in upcoming for team_id in (row[2].home_team_id, row[2].away_team_id)}
    book_ids = {row[3] for row in upcoming if row[3] is not None}
    teams = {
        team.id: team
        for team in session.execute(select(Team).where(Team.id.in_(team_ids))).scalars()
    } if team_ids else {}
    books = {
        book.id: book
        for book in session.execute(select(Sportsbook).where(Sportsbook.id.in_(book_ids))).scalars()
    } if book_ids else {}
    result = []
    for bet, prediction, game, book_id in upcoming:
        home = teams.get(game.home_team_id)
        away = teams.get(game.away_team_id)
        result.append(
            {
                "id": bet.id,
                "strategy": _enum_value(bet.strategy),
                "game_id": game.id,
                "commence_time": game.commence_time,
                "matchup": f"{away.abbreviation if away else game.away_team_id} @ {home.abbreviation if home else game.home_team_id}",
                "market": _enum_value(prediction.market),
                "side": _enum_value(prediction.side),
                "model_prob": float(prediction.model_prob),
                "line": float(bet.line_taken) if bet.line_taken is not None else None,
                "price_taken": float(bet.price_taken),
                "stake_units": float(bet.stake_units),
                "book": books[book_id].name if book_id in books else None,
                "placed_at": bet.placed_at,
            }
        )
    return result


def _bankroll_series(session: Session) -> dict[str, list[dict]]:
    series = {strategy.value: [] for strategy in StakingStrategy}
    running = {strategy.value: 0.0 for strategy in StakingStrategy}
    rows = session.execute(
        select(SimulatedBet)
        .where(
            SimulatedBet.status.in_(SETTLED_STATUSES),
            SimulatedBet.settled_at.is_not(None),
        )
        .order_by(SimulatedBet.settled_at, SimulatedBet.id)
    ).scalars().all()
    for bet in rows:
        strategy = _enum_value(bet.strategy)
        series.setdefault(strategy, [])
        running[strategy] = running.get(strategy, 0.0) + float(bet.profit_units or 0.0)
        series[strategy].append(
            {
                "settled_at": bet.settled_at,
                "cumulative_profit_units": round(running[strategy], 4),
                "bankroll": round(START_BANKROLL + running[strategy], 4),
            }
        )
    return series


def _build_games(session: Session, now: datetime) -> dict:
    return {"games": _games_and_edges(session, now)["games"]}


def _build_betting(session: Session, now: datetime) -> dict:
    report = build_report(session, now, shadow_audits=False)
    pinnacle = report.pinnacle_clv
    stats = pinnacle.stats if pinnacle is not None else None
    return {
        "strategies": [
            {
                "strategy": item.strategy,
                "bets": item.bets,
                "settled": item.settled,
                "pending": item.pending,
                "pnl_units": item.pnl_units,
                "roi": item.roi,
                "avg_clv": item.avg_clv,
                "bankroll": item.bankroll,
            }
            for item in report.strategies
        ],
        "bankroll_series": _bankroll_series(session),
        "pinnacle_clv": {
            "n": stats.n_games if stats is not None else 0,
            "mean": stats.mean_clv if stats is not None else None,
            "se": stats.std_err if stats is not None else None,
        },
        "champion_skill": {
            "model": report.skill.model,
            "games_compared": report.skill.games_compared,
            "brier_model": report.skill.brier_model,
            "brier_market": report.skill.brier_market,
            "difference": report.skill.difference,
        },
        "odds_api_credits": {
            "remaining": latest_odds_credits(),
            "source": "logs/tick.log",
        },
    }


def _build_predictions(session: Session, now: datetime) -> dict:
    return {
        "upcoming_bets": _upcoming_bets(session, now),
        "edges": _games_and_edges(session, now)["edges"],
    }


def _league_entry(entry) -> dict:
    result = entry.result
    gain = result.log_loss_gain if result is not None else None
    return {
        "model_id": entry.model_id,
        "label": entry.label,
        "role": entry.role,
        "predictions": entry.predictions,
        "final_games": entry.final_games,
        "days_live": entry.days_live,
        "paired_n": result.n_games if result is not None else None,
        "decision": result.decision if result is not None else None,
        "gate_text": result.gate_text if result is not None else None,
        "log_loss_gain": {
            "mean": gain.mean,
            "ci_low": gain.ci_low,
            "ci_high": gain.ci_high,
        } if gain is not None else None,
        "last_evaluated_at": entry.last_evaluated_at,
    }


def _build_models(session: Session, now: datetime) -> dict:
    league = build_league(session, now)
    return {
        "min_games": league.min_games,
        "champion": _league_entry(league.champion) if league.champion is not None else None,
        "challengers": [_league_entry(entry) for entry in league.challengers],
    }


def _upcoming_team_keys(session: Session, now: datetime) -> set[str]:
    view = _games_and_edges(session, now)["games"]
    keys = set()
    for game in view:
        for side in ("home_team", "away_team"):
            team = game[side]
            for value in (team.get("name"), team.get("abbreviation")):
                if value:
                    keys.add(str(value).strip().casefold())
    for team in session.execute(select(Team)).scalars():
        if team.id in {game[side]["id"] for game in view for side in ("home_team", "away_team")}:
            if team.city:
                keys.add(team.city.strip().casefold())
    return keys


def _build_injuries(session: Session, now: datetime) -> dict:
    report = InjuryScraperService(session=session).fetch_injury_report(session)
    if not report.available:
        raise SectionUnavailable(report.reason or "injury report unavailable")
    team_counts: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for row in report.rows:
        team_counts[row.team or "Unknown"][row.status or "Unknown"] += 1
    upcoming_keys = _upcoming_team_keys(session, now)
    notable = [
        {
            "player": row.player_name,
            "team": row.team,
            "status": row.status,
            "reason": row.reason or None,
            "matchup": row.matchup or None,
            "game_date": row.game_date or None,
        }
        for row in report.rows
        if row.status.casefold() in {"out", "doubtful"}
        and (not upcoming_keys or row.team.strip().casefold() in upcoming_keys)
    ][:12]
    age_seconds = None
    if report.fetched_at is not None:
        age_seconds = max(0.0, (now - _aware_utc(report.fetched_at)).total_seconds())
    return {
        "snapshot_id": report.snapshot_id,
        "snapshot_timestamp": report.snapshot_timestamp,
        "fetched_at": report.fetched_at,
        "age_seconds": age_seconds,
        "teams": [
            {"team": team, "counts": dict(sorted(counts.items()))}
            for team, counts in sorted(team_counts.items())
        ],
        "notable": notable,
    }


def _build_roster_moves() -> dict:
    try:
        return get_roster_moves()
    except RosterDataUnavailable as exc:
        raise SectionUnavailable(str(exc)) from exc


def _build_news() -> dict:
    try:
        cache = read_news_cache()
    except FileNotFoundError as exc:
        raise SectionUnavailable("news cache not found") from exc
    return {
        "fetched_at": cache["fetched_at"],
        "items": cache["items"][:20],
        "providers": cache["providers"],
    }


def _build_telegram(service: TelegramService) -> dict:
    return service.get_status()


def _build_schedules(session: Session) -> dict:
    try:
        return get_scheduler_status(session=session)
    except SchedulerUnavailable as exc:
        raise SectionUnavailable(str(exc)) from exc


def _run_section(name: str, builder: Callable[[], dict]) -> DashboardSection:
    try:
        return DashboardSection(status="ok", data=builder())
    except SectionUnavailable as exc:
        return DashboardSection(status="unavailable", reason=str(exc))
    except Exception as exc:
        # Do not expose DB/HTTP exception text, which can contain URLs, SQL or credentials.
        logger.warning("Dashboard section %s failed: %s", name, type(exc).__name__)
        return DashboardSection(status="error", reason=type(exc).__name__)


def build_dashboard_summary(
    session: Session,
    now: Optional[datetime] = None,
    *,
    builders: Optional[Mapping[str, Callable[[], dict]]] = None,
) -> DashboardSummaryResponse:
    """Build every section independently; injectable builders make isolation deterministic in tests."""
    now = _aware_utc(now) if now is not None else datetime.now(timezone.utc)
    telegram = TelegramService()
    section_builders = builders or {
        "games": lambda: _build_games(session, now),
        "betting": lambda: _build_betting(session, now),
        "predictions": lambda: _build_predictions(session, now),
        "models": lambda: _build_models(session, now),
        "injuries": lambda: _build_injuries(session, now),
        "roster_moves": _build_roster_moves,
        "news": _build_news,
        "telegram": lambda: _build_telegram(telegram),
        "schedules": lambda: _build_schedules(session),
    }
    sections = {name: _run_section(name, builder) for name, builder in section_builders.items()}
    return DashboardSummaryResponse(generated_at=now, **sections)
