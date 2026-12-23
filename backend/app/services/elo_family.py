"""The ``elo_538`` model family: Elo ratings behind the registry's ``predict`` interface."""
from datetime import datetime
from typing import Dict, Optional

from sqlmodel import Session

from app.analytics.elo import EloParams
from app.models import ModelVersion
from app.services.elo_service import EloRatingService
from app.services.model_registry import ELO_FAMILY_NAME, ModelRegistryError, Prediction, register_family


class EloFamily:
    """``elo_538``: Elo with hyperparameters in ``params`` (missing keys keep the defaults) and a margin sigma."""

    def __init__(self, session: Session, model_version: ModelVersion):
        params = model_version.params or {}
        sigma = float(params.get("sigma") or 0.0)
        if sigma <= 0:
            raise ModelRegistryError(f"model_version {model_version.name} {model_version.version} has no sigma in its params")
        self.name = model_version.name
        self.version = model_version.version
        self.model_version_id = model_version.id
        self.sigma = sigma
        self._service = EloRatingService(
            session, sigma=sigma, model_version_id=model_version.id, params=EloParams.from_dict(params)
        )
        self._ratings: Dict[int, Dict[int, float]] = {}  # season id -> current ratings (with the season carryover)

    def predict(
        self, home_team_id: int, away_team_id: int, season_id: int, game_time: datetime
    ) -> Optional[Prediction]:
        if season_id not in self._ratings:
            self._ratings[season_id] = self._service.current_ratings(for_season_id=season_id)
        ratings = self._ratings[season_id]
        if home_team_id not in ratings or away_team_id not in ratings:
            return None
        prediction = self._service.predict(home_team_id, away_team_id, ratings)
        return Prediction(prediction.p_home, prediction.expected_margin, prediction.sigma)


register_family(ELO_FAMILY_NAME, EloFamily)
