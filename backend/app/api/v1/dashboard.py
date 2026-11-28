"""Read-only dashboard endpoint with a process-local 60-second cache."""
from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.deps import get_db_session
from app.schemas import DashboardSummaryResponse
from app.services.dashboard import build_dashboard_summary
from app.services.league_cache import LeagueCache

router = APIRouter(prefix="/dashboard", tags=["dashboard"])
summary_cache = LeagueCache(ttl_seconds=60.0)


@router.get("/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary(session: Session = Depends(get_db_session)) -> DashboardSummaryResponse:
    """Return one independently isolated section per dashboard card; never writes to the DB."""
    return summary_cache.get_or_compute(lambda: build_dashboard_summary(session))
