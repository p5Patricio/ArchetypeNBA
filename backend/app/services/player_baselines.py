"""Per-minute player baselines for the props engine, read from the platform database."""
import logging
import math
from typing import Dict, List, Optional

from sqlmodel import Session, select

from app.analytics.props_engine import PlayerBaseline, PropsEngine
from app.deps import get_db_context
from app.models import Player, PlayerSeasonStats, Season, Team

logger = logging.getLogger(__name__)


def load_player_baselines(
    session: Optional[Session] = None,
    min_minutes: float = 200.0,
    season_weights: Optional[Dict[str, float]] = None,
) -> List[PlayerBaseline]:
    """
    Dynamically loads player baselines from multi-season data in the platform database.
    1. Identifies the player's CURRENT team from their latest recorded season (by season_label).
    2. Computes recency-weighted multi-season production rates (PTS/min, REB/min, AST/min),
       ordering seasons chronologically by season_label (not non-chronological season.id).
    3. Never invents static fallback data when the database is empty or inaccessible.
    """
    if session is None:
        try:
            with get_db_context() as own_session:
                return load_player_baselines(own_session, min_minutes, season_weights)
        except Exception as e:
            logger.warning(f"Player baselines: error obtaining a database session: {e}. Returning none.")
            return []

    try:
        stmt = (
            select(
                PlayerSeasonStats.player_id,
                Player.full_name,
                Team.full_name,
                Team.abbreviation,
                Season.season_label,
                PlayerSeasonStats.gp,
                PlayerSeasonStats.min,
                PlayerSeasonStats.pts,
                PlayerSeasonStats.reb,
                PlayerSeasonStats.ast,
            )
            .join(Player, PlayerSeasonStats.player_id == Player.id)
            .join(Team, PlayerSeasonStats.team_id == Team.id)
            .join(Season, PlayerSeasonStats.season_id == Season.id)
            .where(Team.abbreviation != "TOT")
            .order_by(PlayerSeasonStats.player_id, Season.season_label.asc())
        )
        rows = session.execute(stmt).all()
    except Exception as e:
        logger.error(f"Player baselines: Error loading from database: {e}.")
        return []

    if not rows:
        logger.info("Player baselines: No player season stats found in database.")
        return []

    all_labels = sorted({str(r[4]) for r in rows if r[4]})
    weights: Dict[str, float] = {}
    if season_weights:
        for k, w in season_weights.items():
            weights[str(k)] = float(w)
    else:
        recency_schedule = [0.50, 0.30, 0.20]
        for idx, label in enumerate(reversed(all_labels)):
            if idx < len(recency_schedule):
                weights[label] = recency_schedule[idx]
            else:
                weights[label] = 0.10

    player_records: Dict[int, Dict] = {}
    for r in rows:
        p_id, full_name, team_full, team_abbr, s_label, gp, minutes, pts, reb, ast = r
        norm_name = PropsEngine.normalize_name(full_name)

        if p_id not in player_records:
            player_records[p_id] = {
                "name": norm_name,
                "latest_season_label": s_label,
                "current_team": team_full,
                "current_team_abbr": team_abbr,
                "seasons": [],
            }

        if s_label >= player_records[p_id]["latest_season_label"]:
            player_records[p_id]["latest_season_label"] = s_label
            player_records[p_id]["current_team"] = team_full
            player_records[p_id]["current_team_abbr"] = team_abbr

        player_records[p_id]["seasons"].append({
            "season_label": s_label,
            "gp": gp or 0,
            "min": minutes or 0.0,
            "pts": pts or 0.0,
            "reb": reb or 0.0,
            "ast": ast or 0.0,
        })

    baselines: List[PlayerBaseline] = []
    for p_id, data in player_records.items():
        total_weighted_mins = 0.0
        total_weighted_pts = 0.0
        total_weighted_reb = 0.0
        total_weighted_ast = 0.0
        total_raw_mins = 0.0
        total_raw_gp = 0

        for s in data["seasons"]:
            w = weights.get(s["season_label"], 0.20)
            m = s["min"]
            total_raw_mins += m
            total_raw_gp += s["gp"]
            total_weighted_mins += m * w
            total_weighted_pts += s["pts"] * w
            total_weighted_reb += s["reb"] * w
            total_weighted_ast += s["ast"] * w

        if total_raw_mins < min_minutes or total_weighted_mins <= 0:
            continue

        avg_min = total_raw_mins / max(1, total_raw_gp)
        pts_pm = total_weighted_pts / total_weighted_mins
        reb_pm = total_weighted_reb / total_weighted_mins
        ast_pm = total_weighted_ast / total_weighted_mins
        if not all(math.isfinite(v) for v in (avg_min, pts_pm, reb_pm, ast_pm)):
            continue  # a NaN in the stored season stats is missing data, not a baseline

        baselines.append(
            PlayerBaseline(
                player_id=p_id,
                name=data["name"],
                team=data["current_team"],
                avg_minutes=round(avg_min, 1),
                pts_per_min=round(pts_pm, 3),
                reb_per_min=round(reb_pm, 3),
                ast_per_min=round(ast_pm, 3),
                overdispersion_alpha=0.10,
            )
        )

    logger.info(f"Player baselines: Loaded {len(baselines)} multi-season player baselines from DB.")
    return baselines
