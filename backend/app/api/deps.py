from fastapi import Depends, HTTPException, Request, status
from sqlmodel import Session
from app.deps import get_db_session
from app.repositories.player import PlayerRepository
from app.repositories.team import TeamRepository
from app.repositories.stats import StatsRepository
from app.repositories.historical import HistoricalRepository
from app.services.player import PlayerService
from app.services.team import TeamService
from app.services.clustering import ClusteringService
from app.services.report import ReportService
from app.services.historical import HistoricalService
from app.services.data_update import DataUpdateService
from app.services.cache import CacheService
from app.config import settings


def reject_foreign_origin(request: Request) -> None:
    """
    Stops another web page open in the owner's browser from calling a route that spends quota or writes data.

    A browser adds ``Origin`` to every cross-site POST and ``Sec-Fetch-Site`` to simple GETs; clients that send
    neither (scripts, curl) are not browsers and stay allowed.
    """
    origin = request.headers.get("origin")
    if origin:
        foreign = origin.rstrip("/") not in {o.rstrip("/") for o in settings.CORS_ORIGINS}
    else:
        foreign = request.headers.get("sec-fetch-site") == "cross-site"
    if foreign:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden: invalid origin")


def get_report_service(session: Session = Depends(get_db_session)) -> ReportService:
    return ReportService(session)


def get_player_repo(session: Session = Depends(get_db_session)) -> PlayerRepository:
    return PlayerRepository(session)


def get_team_repo(session: Session = Depends(get_db_session)) -> TeamRepository:
    return TeamRepository(session)


def get_stats_repo(session: Session = Depends(get_db_session)) -> StatsRepository:
    return StatsRepository(session)


def get_historical_repo(session: Session = Depends(get_db_session)) -> HistoricalRepository:
    return HistoricalRepository(session)


def get_player_service(
    player_repo: PlayerRepository = Depends(get_player_repo),
    stats_repo: StatsRepository = Depends(get_stats_repo),
) -> PlayerService:
    return PlayerService(player_repo, stats_repo)


def get_team_service(
    team_repo: TeamRepository = Depends(get_team_repo),
) -> TeamService:
    return TeamService(team_repo)


def get_clustering_service(
    stats_repo: StatsRepository = Depends(get_stats_repo),
) -> ClusteringService:
    return ClusteringService(stats_repo)


def get_historical_service(
    player_repo: PlayerRepository = Depends(get_player_repo),
    team_repo: TeamRepository = Depends(get_team_repo),
    historical_repo: HistoricalRepository = Depends(get_historical_repo),
    cache: CacheService = Depends(lambda: get_cache_service()),
) -> HistoricalService:
    return HistoricalService(player_repo, team_repo, historical_repo, cache=cache)


def get_cache_service() -> CacheService:
    try:
        import redis

        client = redis.Redis.from_url(settings.REDIS_URL)
        return CacheService(client=client)
    except Exception:
        return CacheService(client=None)


def get_data_update_service(
    session: Session = Depends(get_db_session),
    cache: CacheService = Depends(lambda: get_cache_service()),
) -> DataUpdateService:
    return DataUpdateService(session, cache=cache)
