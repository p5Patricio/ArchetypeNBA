from typing import List

from app.analytics.props_engine import PlayerBaseline


def get_standard_star_baselines() -> List[PlayerBaseline]:
    """Return deterministic, explicitly synthetic baselines for API tests."""
    return [
        PlayerBaseline(
            player_id=1629029,
            name="Luka Doncic",
            team="Dallas Mavericks",
            avg_minutes=36.2,
            pts_per_min=0.94,
            reb_per_min=0.25,
            ast_per_min=0.27,
            overdispersion_alpha=0.10,
        ),
        PlayerBaseline(
            player_id=203999,
            name="Nikola Jokic",
            team="Denver Nuggets",
            avg_minutes=34.6,
            pts_per_min=0.76,
            reb_per_min=0.36,
            ast_per_min=0.26,
            overdispersion_alpha=0.08,
        ),
        PlayerBaseline(
            player_id=203507,
            name="Giannis Antetokounmpo",
            team="Milwaukee Bucks",
            avg_minutes=35.1,
            pts_per_min=0.87,
            reb_per_min=0.33,
            ast_per_min=0.18,
            overdispersion_alpha=0.11,
        ),
        PlayerBaseline(
            player_id=2544,
            name="LeBron James",
            team="Los Angeles Lakers",
            avg_minutes=35.0,
            pts_per_min=0.73,
            reb_per_min=0.21,
            ast_per_min=0.24,
            overdispersion_alpha=0.09,
        ),
        PlayerBaseline(
            player_id=203076,
            name="Anthony Davis",
            team="Los Angeles Lakers",
            avg_minutes=35.5,
            pts_per_min=0.69,
            reb_per_min=0.35,
            ast_per_min=0.10,
            overdispersion_alpha=0.12,
        ),
        PlayerBaseline(
            player_id=202681,
            name="Kyrie Irving",
            team="Dallas Mavericks",
            avg_minutes=35.0,
            pts_per_min=0.72,
            reb_per_min=0.14,
            ast_per_min=0.15,
            overdispersion_alpha=0.13,
        ),
        PlayerBaseline(
            player_id=201939,
            name="Stephen Curry",
            team="Golden State Warriors",
            avg_minutes=32.7,
            pts_per_min=0.81,
            reb_per_min=0.14,
            ast_per_min=0.16,
            overdispersion_alpha=0.14,
        ),
        PlayerBaseline(
            player_id=1628369,
            name="Jayson Tatum",
            team="Boston Celtics",
            avg_minutes=35.8,
            pts_per_min=0.75,
            reb_per_min=0.23,
            ast_per_min=0.14,
            overdispersion_alpha=0.10,
        ),
    ]
