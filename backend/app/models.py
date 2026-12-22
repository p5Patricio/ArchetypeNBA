import enum
from decimal import Decimal
from typing import Optional, List, Dict, Any
from datetime import date, datetime
from sqlmodel import SQLModel, Field, Relationship, UniqueConstraint, Index
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Computed,
    Date,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Integer,
    JSON,
    Numeric,
    SmallInteger,
    Text,
    false as sa_false,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB


class Season(SQLModel, table=True):
    __tablename__ = "season"

    id: Optional[int] = Field(default=None, primary_key=True)
    season_label: str = Field(unique=True, index=True)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    is_active: bool = False

    player_stats: List["PlayerSeasonStats"] = Relationship(back_populates="season")
    team_stats: List["TeamSeasonStats"] = Relationship(back_populates="season")
    game_logs: List["PlayerGameLog"] = Relationship(back_populates="season")
    shots: List["PlayerShot"] = Relationship(back_populates="season")
    advanced_stats: List["PlayerAdvancedStats"] = Relationship(back_populates="season")
    elo_ratings: List["TeamEloRating"] = Relationship(back_populates="season")
    similarities: List["PlayerSimilarity"] = Relationship(back_populates="season")
    matchup_stats: List["PlayerMatchupStats"] = Relationship(back_populates="season")


class Team(SQLModel, table=True):
    __tablename__ = "team"

    id: Optional[int] = Field(default=None, primary_key=True)
    abbreviation: str = Field(unique=True, index=True)
    full_name: str
    city: str
    conference: str
    division: str

    player_stats: List["PlayerSeasonStats"] = Relationship(back_populates="team")
    season_stats: List["TeamSeasonStats"] = Relationship(back_populates="team")
    elo_ratings: List["TeamEloRating"] = Relationship(back_populates="team")


class Player(SQLModel, table=True):
    __tablename__ = "player"

    id: Optional[int] = Field(default=None, primary_key=True)
    full_name: str = Field(index=True)
    birthdate: Optional[date] = None
    height_cm: Optional[int] = None
    weight_kg: Optional[int] = None
    position: Optional[str] = None
    headshot_url: Optional[str] = None

    season_stats: List["PlayerSeasonStats"] = Relationship(back_populates="player")
    game_logs: List["PlayerGameLog"] = Relationship(back_populates="player")
    shots: List["PlayerShot"] = Relationship(back_populates="player")
    advanced_stats: List["PlayerAdvancedStats"] = Relationship(back_populates="player")
    similarities: List["PlayerSimilarity"] = Relationship(back_populates="player", sa_relationship_kwargs={"foreign_keys": "PlayerSimilarity.player_id"})
    offensive_matchups: List["PlayerMatchupStats"] = Relationship(sa_relationship_kwargs={"foreign_keys": "PlayerMatchupStats.off_player_id"})
    defensive_matchups: List["PlayerMatchupStats"] = Relationship(sa_relationship_kwargs={"foreign_keys": "PlayerMatchupStats.def_player_id"})


class PlayerSeasonStats(SQLModel, table=True):
    __tablename__ = "player_season_stats"

    __table_args__ = (
        UniqueConstraint("player_id", "season_id", "team_id", name="uq_player_season_team"),
        Index("ix_season_cluster", "season_id", "cluster_id"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    player_id: int = Field(foreign_key="player.id")
    team_id: int = Field(foreign_key="team.id")
    season_id: int = Field(foreign_key="season.id")

    gp: int = 0
    gs: int = 0
    min: float = 0.0

    fgm: float = 0.0
    fga: float = 0.0
    fg_pct: float = 0.0
    fg3m: float = 0.0
    fg3a: float = 0.0
    fg3_pct: float = 0.0
    ftm: float = 0.0
    fta: float = 0.0
    ft_pct: float = 0.0

    oreb: float = 0.0
    dreb: float = 0.0
    reb: float = 0.0

    ast: float = 0.0
    stl: float = 0.0
    blk: float = 0.0
    tov: float = 0.0
    pf: float = 0.0
    pts: float = 0.0

    cluster_id: Optional[int] = None

    player: "Player" = Relationship(back_populates="season_stats")
    team: "Team" = Relationship(back_populates="player_stats")
    season: "Season" = Relationship(back_populates="player_stats")


class TeamSeasonStats(SQLModel, table=True):
    __tablename__ = "team_season_stats"

    __table_args__ = (
        UniqueConstraint("team_id", "season_id", name="uq_team_season"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    team_id: int = Field(foreign_key="team.id")
    season_id: int = Field(foreign_key="season.id")

    wins: int = 0
    losses: int = 0
    win_pct: float = 0.0
    pts_avg: float = 0.0
    reb_avg: float = 0.0
    ast_avg: float = 0.0

    extra_stats: Optional[Dict[str, Any]] = Field(default=None, sa_column=Column(JSON))

    team: "Team" = Relationship(back_populates="season_stats")
    season: "Season" = Relationship(back_populates="team_stats")


# ============================================================================
# Phase 2: Data Engine Models
# ============================================================================

class PlayerGameLog(SQLModel, table=True):
    __tablename__ = "player_game_log"

    __table_args__ = (
        UniqueConstraint("player_id", "game_id", name="uq_player_game"),
        Index("ix_game_season", "season_id", "game_date"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    player_id: int = Field(foreign_key="player.id")
    team_id: int = Field(foreign_key="team.id")
    season_id: int = Field(foreign_key="season.id")

    game_id: str = Field(index=True)
    game_date: Optional[date] = None
    matchup: Optional[str] = None
    wl: Optional[str] = None  # W or L
    min: int = 0

    fgm: int = 0
    fga: int = 0
    fg_pct: float = 0.0
    fg3m: int = 0
    fg3a: int = 0
    fg3_pct: float = 0.0
    ftm: int = 0
    fta: int = 0
    ft_pct: float = 0.0

    oreb: int = 0
    dreb: int = 0
    reb: int = 0
    ast: int = 0
    stl: int = 0
    blk: int = 0
    tov: int = 0
    pf: int = 0
    pts: int = 0
    plus_minus: int = 0

    player: "Player" = Relationship(back_populates="game_logs")
    season: "Season" = Relationship(back_populates="game_logs")


class PlayerShot(SQLModel, table=True):
    __tablename__ = "player_shot"

    __table_args__ = (
        Index("ix_shot_player_season", "player_id", "season_id"),
        Index("ix_shot_game", "game_id"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    player_id: int = Field(foreign_key="player.id")
    season_id: int = Field(foreign_key="season.id")

    game_id: Optional[str] = None
    game_event_id: Optional[int] = None
    period: int = 1
    minutes_remaining: int = 0
    seconds_remaining: int = 0
    event_type: Optional[str] = None
    action_type: Optional[str] = None
    shot_type: Optional[str] = None
    shot_zone_basic: Optional[str] = None
    shot_zone_area: Optional[str] = None
    shot_zone_range: Optional[str] = None
    shot_distance: float = 0.0
    loc_x: float = 0.0
    loc_y: float = 0.0
    shot_attempted_flag: bool = False
    shot_made_flag: bool = False
    game_date: Optional[date] = None

    player: "Player" = Relationship(back_populates="shots")
    season: "Season" = Relationship(back_populates="shots")


class PlayerAdvancedStats(SQLModel, table=True):
    __tablename__ = "player_advanced_stats"

    __table_args__ = (
        UniqueConstraint("player_id", "season_id", name="uq_player_season_advanced"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    player_id: int = Field(foreign_key="player.id")
    season_id: int = Field(foreign_key="season.id")

    per: Optional[float] = None
    ts_pct: Optional[float] = None
    ftr: Optional[float] = None
    orb_pct: Optional[float] = None
    drb_pct: Optional[float] = None
    trb_pct: Optional[float] = None
    ast_pct: Optional[float] = None
    stl_pct: Optional[float] = None
    blk_pct: Optional[float] = None
    tov_pct: Optional[float] = None
    usg_pct: Optional[float] = None
    ows: Optional[float] = None
    dws: Optional[float] = None
    ws: Optional[float] = None
    ws_per_48: Optional[float] = None
    obpm: Optional[float] = None
    dbpm: Optional[float] = None
    bpm: Optional[float] = None
    vorp: Optional[float] = None

    player: "Player" = Relationship(back_populates="advanced_stats")
    season: "Season" = Relationship(back_populates="advanced_stats")


class TeamEloRating(SQLModel, table=True):
    __tablename__ = "team_elo_rating"

    __table_args__ = (
        # Each model version keeps its own rating line per team (see ModelVersion).
        UniqueConstraint("model_version_id", "team_id", "season_id", "game_id", name="uq_model_team_season_game_elo"),
        Index("ix_elo_season", "season_id", "rating_after"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    model_version_id: Optional[int] = Field(
        default=None, sa_column=Column(Integer, ForeignKey("model_version.id"), nullable=False)
    )
    team_id: int = Field(foreign_key="team.id")
    season_id: int = Field(foreign_key="season.id")

    game_id: Optional[str] = None
    game_date: Optional[date] = None
    opponent_team_id: Optional[int] = None
    rating_before: float = 1500.0
    rating_after: float = 1500.0
    k_factor: float = 20.0
    result: Optional[str] = None  # W or L
    win_probability: Optional[float] = None

    team: "Team" = Relationship(back_populates="elo_ratings")
    season: "Season" = Relationship(back_populates="elo_ratings")


class PlayerSimilarity(SQLModel, table=True):
    __tablename__ = "player_similarity"

    __table_args__ = (
        UniqueConstraint("player_id", "season_id", "similar_player_id", name="uq_similarity"),
        Index("ix_similarity_score", "season_id", "similarity_score"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    player_id: int = Field(foreign_key="player.id")
    season_id: int = Field(foreign_key="season.id")
    similar_player_id: int = Field(foreign_key="player.id")
    similarity_score: float = 0.0

    player: "Player" = Relationship(back_populates="similarities", sa_relationship_kwargs={"foreign_keys": "PlayerSimilarity.player_id"})
    season: "Season" = Relationship(back_populates="similarities")


class PlayerContract(SQLModel, table=True):
    __tablename__ = "player_contract"

    id: Optional[int] = Field(default=None, primary_key=True)
    player_id: int = Field(foreign_key="player.id", index=True)
    team_id: Optional[int] = Field(default=None, foreign_key="team.id")
    season_id: Optional[int] = Field(default=None, foreign_key="season.id")

    annual_salary: float = 0.0  # in USD, e.g. 51915615.0
    cap_hit_pct: float = 0.0    # e.g. 35.0 (%)
    contract_type: str = "Standard"  # Supermax, Max, Veteran Minimum, Rookie Scale, Mid-Level
    years_remaining: int = 1
    free_agency_year: int = 2026
    is_guaranteed: bool = True


# ============================================================================
# Phase 3: 1v1 Matchup Tracking Data
# ============================================================================

class PlayerMatchupStats(SQLModel, table=True):
    __tablename__ = "player_matchup_stats"

    __table_args__ = (
        UniqueConstraint("season_id", "off_player_id", "def_player_id", name="uq_matchup_season_off_def"),
        Index("ix_matchup_off_poss", "off_player_id", "partial_poss"),
        Index("ix_matchup_def_poss", "def_player_id", "partial_poss"),
        Index("ix_matchup_season_off", "season_id", "off_player_id"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    season_id: int = Field(foreign_key="season.id")
    off_player_id: int = Field(foreign_key="player.id")
    def_player_id: int = Field(foreign_key="player.id")

    gp: int = 0
    matchup_min: float = 0.0
    partial_poss: float = 0.0
    player_pts: float = 0.0
    team_pts: float = 0.0
    matchup_ast: float = 0.0
    matchup_tov: float = 0.0
    matchup_blk: float = 0.0
    matchup_fgm: float = 0.0
    matchup_fga: float = 0.0
    matchup_fg_pct: float = 0.0
    matchup_fg3m: float = 0.0
    matchup_fg3a: float = 0.0
    matchup_fg3_pct: float = 0.0
    help_blk: float = 0.0
    help_fgm: float = 0.0
    help_fga: float = 0.0
    help_fg_perc: float = 0.0
    matchup_ftm: float = 0.0
    matchup_fta: float = 0.0
    sfl: float = 0.0
    matchup_time_sec: float = 0.0

    # Normalized metrics (per 75 possessions and True Shooting %)
    ts_pct: float = 0.0
    pts_per_75: float = 0.0
    ast_per_75: float = 0.0
    tov_per_75: float = 0.0

    season: "Season" = Relationship(back_populates="matchup_stats")
    off_player: "Player" = Relationship(
        sa_relationship_kwargs={
            "foreign_keys": "PlayerMatchupStats.off_player_id",
            "overlaps": "offensive_matchups",
        }
    )
    def_player: "Player" = Relationship(
        sa_relationship_kwargs={
            "foreign_keys": "PlayerMatchupStats.def_player_id",
            "overlaps": "defensive_matchups",
        }
    )


# ============================================================================
# Phase 4: Quant Paper Trading
# ============================================================================
# Persistence layer for odds history, model predictions and simulated bets.
# Target DB is PostgreSQL 15 (native enums, GENERATED columns, NULLS NOT
# DISTINCT unique constraints, BRIN index). Tests run on SQLite through
# SQLModel.metadata.create_all, so every dialect-specific feature is expressed
# through a variant/kwarg that SQLite ignores. The Alembic migration
# `add_quant_paper_trading` is hand written and must be kept in sync.
# The views v_closing_odds / v_paper_performance exist only in the migration.


class MarketType(str, enum.Enum):
    h2h = "h2h"
    spreads = "spreads"
    totals = "totals"
    player_points = "player_points"
    player_rebounds = "player_rebounds"
    player_assists = "player_assists"
    player_pra = "player_pra"


class BetSide(str, enum.Enum):
    home = "home"
    away = "away"
    over = "over"
    under = "under"


class BetStatus(str, enum.Enum):
    pending = "pending"
    won = "won"
    lost = "lost"
    push = "push"
    void = "void"


class StakingStrategy(str, enum.Enum):
    flat = "flat"
    kelly_fractional = "kelly_fractional"
    kelly_shrunk = "kelly_shrunk"
    market_edge = "market_edge"
    calibrated = "calibrated"
    line_move = "line_move"  # live test of the line-move model (D-71); its own bankroll, never mixed into v1 numbers


def _pg_enum(py_enum: type[enum.Enum], name: str) -> SAEnum:
    """Named enum: native PG enum type, VARCHAR + CHECK on SQLite."""
    return SAEnum(
        py_enum,
        name=name,
        values_callable=lambda e: [member.value for member in e],
        create_constraint=True,
    )


_MARKET_TYPE = _pg_enum(MarketType, "market_type")
_BET_SIDE = _pg_enum(BetSide, "bet_side")
_BET_STATUS = _pg_enum(BetStatus, "bet_status")
_STAKING_STRATEGY = _pg_enum(StakingStrategy, "staking_strategy")

# SQLite only auto-increments a plain INTEGER primary key.
_BIG_ID = BigInteger().with_variant(Integer(), "sqlite")
_SMALL_ID = SmallInteger().with_variant(Integer(), "sqlite")
_JSON = JSON().with_variant(JSONB(), "postgresql")


def _timestamptz(**kwargs: Any) -> Column:
    return Column(DateTime(timezone=True), **kwargs)


class Sportsbook(SQLModel, table=True):
    __tablename__ = "sportsbook"

    __table_args__ = (UniqueConstraint("key", name="uq_sportsbook_key"),)

    id: Optional[int] = Field(
        default=None, sa_column=Column(_SMALL_ID, primary_key=True, autoincrement=True)
    )
    key: str = Field(sa_column=Column(Text, nullable=False))  # provider key, e.g. "pinnacle"
    name: str = Field(sa_column=Column(Text, nullable=False))
    region: str = Field(sa_column=Column(Text, nullable=False))
    is_sharp: bool = Field(
        default=False, sa_column=Column(Boolean, nullable=False, server_default=sa_false())
    )


class Game(SQLModel, table=True):
    __tablename__ = "game"

    __table_args__ = (
        UniqueConstraint("nba_game_id", name="uq_game_nba_game_id"),
        UniqueConstraint("provider_event_id", name="uq_game_provider_event_id"),
        CheckConstraint("home_team_id <> away_team_id", name="ck_game_distinct_teams"),
        CheckConstraint(
            "status IN ('scheduled', 'live', 'final', 'postponed')", name="ck_game_status"
        ),
        Index("ix_game_commence_time", "commence_time"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    # Joins player_game_log.game_id
    nba_game_id: Optional[str] = Field(default=None, sa_column=Column(Text))
    provider_event_id: Optional[str] = Field(default=None, sa_column=Column(Text))
    season_id: int = Field(sa_column=Column(Integer, ForeignKey("season.id"), nullable=False))
    home_team_id: int = Field(sa_column=Column(Integer, ForeignKey("team.id"), nullable=False))
    away_team_id: int = Field(sa_column=Column(Integer, ForeignKey("team.id"), nullable=False))
    commence_time: datetime = Field(sa_column=_timestamptz(nullable=False))
    status: str = Field(
        default="scheduled",
        sa_column=Column(Text, nullable=False, server_default=text("'scheduled'")),
    )
    home_score: Optional[int] = Field(default=None, sa_column=Column(SmallInteger))
    away_score: Optional[int] = Field(default=None, sa_column=Column(SmallInteger))


class OddsHistory(SQLModel, table=True):
    """Append-only odds snapshots, one row per (book, market, side, line, book update)."""

    __tablename__ = "odds_history"

    __table_args__ = (
        CheckConstraint(
            "price_american <= -100 OR price_american >= 100", name="ck_odds_price_american"
        ),
        # NULLS NOT DISTINCT (PostgreSQL 15+): player_id/line are NULL for game markets.
        UniqueConstraint(
            "game_id",
            "sportsbook_id",
            "market",
            "player_id",
            "side",
            "line",
            "book_last_update",
            name="uq_odds_history_quote",
            postgresql_nulls_not_distinct=True,
        ),
        Index(
            "ix_odds_history_lookup",
            "game_id",
            "market",
            "player_id",
            "side",
            "sportsbook_id",
            text("captured_at DESC"),
        ),
        Index("ix_odds_history_captured_brin", "captured_at", postgresql_using="brin"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    game_id: int = Field(
        sa_column=Column(_BIG_ID, ForeignKey("game.id", ondelete="CASCADE"), nullable=False)
    )
    sportsbook_id: int = Field(
        sa_column=Column(_SMALL_ID, ForeignKey("sportsbook.id"), nullable=False)
    )
    market: MarketType = Field(sa_column=Column(_MARKET_TYPE, nullable=False))
    player_id: Optional[int] = Field(
        default=None, sa_column=Column(Integer, ForeignKey("player.id"))
    )  # NULL for game markets
    side: BetSide = Field(sa_column=Column(_BET_SIDE, nullable=False))
    line: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))
    price_american: int = Field(sa_column=Column(Integer, nullable=False))
    price_decimal: Optional[Decimal] = Field(
        default=None,
        sa_column=Column(
            Numeric(8, 4),
            Computed(
                "CASE WHEN price_american > 0 THEN 1 + price_american / 100.0 "
                "ELSE 1 + 100.0 / ABS(price_american) END",
                persisted=True,
            ),
        ),
    )
    book_last_update: datetime = Field(sa_column=_timestamptz(nullable=False))
    captured_at: Optional[datetime] = Field(
        default=None, sa_column=_timestamptz(nullable=False, server_default=func.now())
    )


MODEL_ROLE_CHAMPION = "champion"  # drives the paper bets; exactly one at a time
MODEL_ROLE_CHALLENGER = "challenger"  # shadow predictions only
MODEL_ROLE_RETIRED = "retired"
MODEL_ROLE_BENCHMARK = "benchmark"
MODEL_ROLE_SHADOW = "shadow"
MODEL_ROLES = (
    MODEL_ROLE_CHAMPION,
    MODEL_ROLE_CHALLENGER,
    MODEL_ROLE_RETIRED,
    MODEL_ROLE_BENCHMARK,
    MODEL_ROLE_SHADOW,
)

EVALUATION_DECISIONS = (
    "insufficient_data", "keep", "promote", "retire", "rollback", "proposal", "dry_run",
)


def _in_list(column: str, values) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


class ModelVersion(SQLModel, table=True):
    __tablename__ = "model_version"

    __table_args__ = (
        UniqueConstraint("name", "version", name="uq_model_version_name_version"),
        CheckConstraint(_in_list("role", MODEL_ROLES), name="ck_model_version_role"),
        # At most one champion; any number of challengers and retired models.
        Index(
            "uq_model_version_single_champion",
            "role",
            unique=True,
            postgresql_where=text("role = 'champion'"),
            sqlite_where=text("role = 'champion'"),
        ),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(Integer, primary_key=True, autoincrement=True)
    )
    name: str = Field(sa_column=Column(Text, nullable=False))  # model family, see app.services.model_registry
    version: str = Field(sa_column=Column(Text, nullable=False))
    params: Dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(_JSON, nullable=False, server_default=text("'{}'")),
    )
    brier_oos: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(6, 5)))
    trained_at: Optional[datetime] = Field(
        default=None, sa_column=_timestamptz(server_default=func.now())
    )
    role: str = Field(
        default=MODEL_ROLE_CHALLENGER,
        sa_column=Column(Text, nullable=False, server_default=text("'challenger'")),
    )
    promoted_at: Optional[datetime] = Field(default=None, sa_column=_timestamptz())
    retired_at: Optional[datetime] = Field(default=None, sa_column=_timestamptz())
    parent_id: Optional[int] = Field(
        default=None, sa_column=Column(Integer, ForeignKey("model_version.id"))
    )  # the model this one was derived from
    notes: Optional[str] = Field(default=None, sa_column=Column(Text))


class ModelEvaluation(SQLModel, table=True):
    """Audit row of one champion-vs-challenger evaluation and the decision taken on it."""

    __tablename__ = "model_evaluation"

    __table_args__ = (
        CheckConstraint(_in_list("decision", EVALUATION_DECISIONS), name="ck_model_evaluation_decision"),
        Index("ix_model_evaluation_challenger", "challenger_id", "evaluated_at"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    evaluated_at: Optional[datetime] = Field(
        default=None, sa_column=_timestamptz(server_default=func.now())
    )
    champion_id: int = Field(sa_column=Column(Integer, ForeignKey("model_version.id"), nullable=False))
    challenger_id: int = Field(sa_column=Column(Integer, ForeignKey("model_version.id"), nullable=False))
    n_games: int = Field(default=0, sa_column=Column(Integer, nullable=False, server_default=text("0")))
    n_market_games: int = Field(default=0, sa_column=Column(Integer, nullable=False, server_default=text("0")))
    metrics: Dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(_JSON, nullable=False, server_default=text("'{}'")),
    )  # every number behind the decision: estimates, confidence intervals, the bootstrap seed
    decision: str = Field(sa_column=Column(Text, nullable=False))
    reason: Optional[str] = Field(default=None, sa_column=Column(Text))


class ModelPrediction(SQLModel, table=True):
    __tablename__ = "model_prediction"

    __table_args__ = (
        CheckConstraint("model_prob > 0 AND model_prob < 1", name="ck_prediction_prob_range"),
        UniqueConstraint(
            "model_version_id",
            "game_id",
            "market",
            "player_id",
            "side",
            "line",
            name="uq_model_prediction_target",
            postgresql_nulls_not_distinct=True,
        ),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    model_version_id: int = Field(
        sa_column=Column(Integer, ForeignKey("model_version.id"), nullable=False)
    )
    game_id: int = Field(
        sa_column=Column(_BIG_ID, ForeignKey("game.id", ondelete="CASCADE"), nullable=False)
    )
    market: MarketType = Field(sa_column=Column(_MARKET_TYPE, nullable=False))
    player_id: Optional[int] = Field(
        default=None, sa_column=Column(Integer, ForeignKey("player.id"))
    )
    side: BetSide = Field(sa_column=Column(_BET_SIDE, nullable=False))
    line: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))
    model_prob: Decimal = Field(sa_column=Column(Numeric(6, 5), nullable=False))
    fair_decimal: Optional[Decimal] = Field(
        default=None,
        sa_column=Column(Numeric(8, 4), Computed("1 / model_prob", persisted=True)),
    )
    projection: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(6, 2)))
    predicted_at: Optional[datetime] = Field(
        default=None, sa_column=_timestamptz(server_default=func.now())
    )


class SimulatedBet(SQLModel, table=True):
    __tablename__ = "simulated_bet"

    __table_args__ = (
        CheckConstraint("stake_units > 0", name="ck_simulated_bet_stake_positive"),
        CheckConstraint(
            "closing_price IS NULL OR closing_price > 0", name="ck_simulated_bet_closing_price"
        ),
        CheckConstraint(
            "status = 'pending' OR settled_at IS NOT NULL", name="ck_simulated_bet_settled_at"
        ),
        Index(
            "ix_simulated_bet_pending",
            "status",
            postgresql_where=text("status = 'pending'"),
            sqlite_where=text("status = 'pending'"),
        ),
        Index("ix_simulated_bet_strategy_placed", "strategy", "placed_at"),
        # One paper bet per prediction and staking strategy (the recorder is idempotent).
        Index("uq_simulated_bet_prediction_strategy", "prediction_id", "strategy", unique=True),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    prediction_id: int = Field(
        sa_column=Column(_BIG_ID, ForeignKey("model_prediction.id"), nullable=False)
    )
    odds_taken_id: int = Field(
        sa_column=Column(_BIG_ID, ForeignKey("odds_history.id"), nullable=False)
    )
    price_taken: Decimal = Field(sa_column=Column(Numeric(8, 4), nullable=False))
    line_taken: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))
    fair_prob_at_bet: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(6, 5)))
    ev_per_unit: Decimal = Field(sa_column=Column(Numeric(7, 5), nullable=False))
    strategy: StakingStrategy = Field(sa_column=Column(_STAKING_STRATEGY, nullable=False))
    kelly_multiplier: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(4, 3)))
    # Weight of the model in the logit blend used by the `calibrated` strategy; NULL for every other strategy.
    blend_weight: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(4, 3)))
    # `line_move` bets only (D-71): the predicted close-minus-current move (points, home line for spreads, total for
    # totals) and Pinnacle's own price of the side at bet time (the bet may take a better price elsewhere).
    predicted_move: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 2)))
    pinnacle_price_at_bet: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(8, 4)))
    stake_units: Decimal = Field(sa_column=Column(Numeric(8, 3), nullable=False))
    bankroll_before: Decimal = Field(sa_column=Column(Numeric(12, 3), nullable=False))
    closing_odds_id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, ForeignKey("odds_history.id"))
    )
    closing_price: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(8, 4)))
    closing_line: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))
    clv_pct: Optional[Decimal] = Field(
        default=None,
        sa_column=Column(Numeric(7, 5), Computed("price_taken / closing_price - 1", persisted=True)),
    )
    # Line-adjusted CLV (Mejora 1, Argon roadmap #82): when the closing line differs from the bet line,
    # the exact-line clv_pct becomes NULL. This field uses a Gaussian margin translation to estimate
    # the equivalent closing price at L_bet: p_adjusted = Phi((L_bet - L_close) / sigma_margin).
    # Stored as a decimal fraction (same unit as clv_pct). Only computed for spreads/totals with a
    # Pinnacle closing quote; NULL otherwise.
    clv_line_adjusted_pct: Optional[Decimal] = Field(
        default=None,
        sa_column=Column(Numeric(7, 5)),
    )
    status: BetStatus = Field(
        default=BetStatus.pending,
        sa_column=Column(_BET_STATUS, nullable=False, server_default=text("'pending'")),
    )
    profit_units: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(10, 3)))
    placed_at: Optional[datetime] = Field(
        default=None, sa_column=_timestamptz(server_default=func.now())
    )
    settled_at: Optional[datetime] = Field(default=None, sa_column=_timestamptz())


# Explicit capture markers for the odds snapshot job. `odds_history` alone cannot say
# "this game was already captured": an unchanged-price run inserts 0 rows (the unique key
# includes book_last_update). One row per successful paid call group.
CAPTURE_OPENING = "opening"
CAPTURE_CLOSING = "closing"
CAPTURE_CLOSING_PROPS = "closing_props"
CAPTURE_SGO_DAILY = "sgo_daily"
# The tick missed the game's close (no `closing` marker) and OddsPapi's Pinnacle path supplied it (D-70):
# quotes live in odds_history under `op_pinnacle`; unique per game like `closing`.
CAPTURE_CLOSING_ODDSPAPI = "closing_oddspapi"
CAPTURE_KINDS = (CAPTURE_OPENING, CAPTURE_CLOSING, CAPTURE_CLOSING_PROPS, CAPTURE_SGO_DAILY, CAPTURE_CLOSING_ODDSPAPI)


class OddsSnapshotCapture(SQLModel, table=True):
    """
    Marker written after a successful snapshot API call for a game.

    kind 'closing' / 'closing_props' are unique per game (the job never re-spends credits on
    them); 'opening' is informational and may repeat (one per daily opening run).
    credits_spent is the nominal cost of the call: game-lines credits sit on the first marker
    of the call, props credits on that event's closing_props marker.
    """

    __tablename__ = "odds_snapshot_capture"

    __table_args__ = (
        CheckConstraint(
            "kind IN ('opening', 'closing', 'closing_props', 'sgo_daily', 'closing_oddspapi')",
            name="ck_odds_snapshot_capture_kind",
        ),
        Index("ix_odds_snapshot_capture_game_id", "game_id"),
        Index(
            "uq_odds_snapshot_capture_closing",
            "game_id",
            "kind",
            unique=True,
            postgresql_where=text("kind IN ('closing', 'closing_props', 'closing_oddspapi')"),
            sqlite_where=text("kind IN ('closing', 'closing_props', 'closing_oddspapi')"),
        ),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    game_id: int = Field(
        sa_column=Column(_BIG_ID, ForeignKey("game.id", ondelete="CASCADE"), nullable=False)
    )
    kind: str = Field(sa_column=Column(Text, nullable=False))
    captured_at: Optional[datetime] = Field(
        default=None, sa_column=_timestamptz(nullable=False, server_default=func.now())
    )
    credits_spent: int = Field(
        default=0, sa_column=Column(SmallInteger, nullable=False, server_default=text("0"))
    )
    quotes_seen: int = Field(
        default=0, sa_column=Column(Integer, nullable=False, server_default=text("0"))
    )
    quotes_inserted: int = Field(
        default=0, sa_column=Column(Integer, nullable=False, server_default=text("0"))
    )


class OddsCapturePresence(SQLModel, table=True):
    """
    Quotes present in the payload of an odds snapshot capture.

    Used to detect stale closing quotes: odds_history rows are inserted only when a book's own
    update stamp changes, so a book that dropped a market looks 'unchanged' in odds_history.
    This table records every quote actually present in the capture payload.
    """

    __tablename__ = "odds_capture_presence"

    __table_args__ = (
        UniqueConstraint(
            "capture_id",
            "sportsbook_id",
            "market",
            "side",
            "line",
            name="uq_odds_capture_presence_quote",
            postgresql_nulls_not_distinct=True,
        ),
        Index("ix_odds_capture_presence_capture_id", "capture_id"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    capture_id: int = Field(
        sa_column=Column(_BIG_ID, ForeignKey("odds_snapshot_capture.id", ondelete="CASCADE"), nullable=False)
    )
    game_id: int = Field(
        sa_column=Column(_BIG_ID, ForeignKey("game.id", ondelete="CASCADE"), nullable=False)
    )
    sportsbook_id: int = Field(
        sa_column=Column(_SMALL_ID, ForeignKey("sportsbook.id"), nullable=False)
    )
    market: MarketType = Field(sa_column=Column(_MARKET_TYPE, nullable=False))
    side: BetSide = Field(sa_column=Column(_BET_SIDE, nullable=False))
    line: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))


class InjuryReportSnapshot(SQLModel, table=True):
    """Snapshot of an official NBA injury report document."""

    __tablename__ = "injury_report_snapshot"

    __table_args__ = (
        UniqueConstraint("sha256", name="uq_injury_report_snapshot_sha256"),
        Index("ix_injury_report_snapshot_report_timestamp", "report_timestamp"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    source: str = Field(
        default="nba_official_pdf",
        sa_column=Column(Text, nullable=False, server_default=text("'nba_official_pdf'")),
    )
    report_url: str = Field(sa_column=Column(Text, nullable=False))
    report_timestamp: datetime = Field(sa_column=_timestamptz(nullable=False))
    fetched_at: datetime = Field(
        sa_column=_timestamptz(nullable=False, server_default=func.now())
    )
    sha256: str = Field(sa_column=Column(Text, nullable=False))
    entries_count: int = Field(
        default=0, sa_column=Column(Integer, nullable=False, server_default=text("0"))
    )

    entries: List["InjuryEntry"] = Relationship(
        back_populates="snapshot",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )


class InjuryEntry(SQLModel, table=True):
    """Single player entry in an NBA injury report snapshot."""

    __tablename__ = "injury_entry"

    __table_args__ = (
        Index("ix_injury_entry_snapshot_id", "snapshot_id"),
        Index("ix_injury_entry_player_id", "player_id"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    snapshot_id: int = Field(
        sa_column=Column(
            _BIG_ID,
            ForeignKey("injury_report_snapshot.id", ondelete="CASCADE"),
            nullable=False,
        )
    )
    game_date: str = Field(sa_column=Column(Text, nullable=False))
    game_time_et: Optional[str] = Field(default=None, sa_column=Column(Text))
    matchup: Optional[str] = Field(default=None, sa_column=Column(Text))
    team_name: Optional[str] = Field(default=None, sa_column=Column(Text))
    player_name_raw: str = Field(sa_column=Column(Text, nullable=False))
    player_id: Optional[int] = Field(
        default=None, sa_column=Column(Integer, ForeignKey("player.id"), nullable=True)
    )
    status: str = Field(sa_column=Column(Text, nullable=False))
    reason: Optional[str] = Field(default=None, sa_column=Column(Text))
    availability_prob: Optional[Decimal] = Field(
        default=None, sa_column=Column(Numeric(3, 2))
    )

    snapshot: Optional[InjuryReportSnapshot] = Relationship(back_populates="entries")


INJURY_BACKFILL_OUTCOMES = ("stored", "missing", "parse_failed", "http_error")


class InjuryBackfillSlot(SQLModel, table=True):
    """
    Ledger of historical injury report backfill attempts: the latest outcome per game date and slot
    (``five_pm``, ``pre_tip``, ``extra_HHMM``), so resumed runs skip slots already known to be missing
    or unparseable (``--retry-missing`` / ``--retry-failed`` re-plan them; ``http_error`` is always
    retried). ``url`` is the file stored or that failed to parse, else the last name tried.
    """

    __tablename__ = "injury_backfill_slot"

    __table_args__ = (
        UniqueConstraint("game_date", "slot", name="uq_injury_backfill_slot"),
        CheckConstraint(_in_list("outcome", INJURY_BACKFILL_OUTCOMES), name="ck_injury_backfill_slot_outcome"),
        Index("ix_injury_backfill_slot_outcome", "outcome"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    game_date: date = Field(sa_column=Column(Date, nullable=False))
    slot: str = Field(sa_column=Column(Text, nullable=False))
    outcome: str = Field(sa_column=Column(Text, nullable=False))
    url: Optional[str] = Field(default=None, sa_column=Column(Text))
    urls_tried: int = Field(
        default=0, sa_column=Column(Integer, nullable=False, server_default=text("0"))
    )
    http_status: Optional[int] = Field(default=None, sa_column=Column(SmallInteger))
    layout_header: Optional[str] = Field(default=None, sa_column=Column(Text))
    error: Optional[str] = Field(default=None, sa_column=Column(Text))
    snapshot_id: Optional[int] = Field(
        default=None,
        sa_column=Column(_BIG_ID, ForeignKey("injury_report_snapshot.id", ondelete="SET NULL")),
    )
    attempts: int = Field(
        default=1, sa_column=Column(Integer, nullable=False, server_default=text("1"))
    )
    first_attempted_at: datetime = Field(sa_column=_timestamptz(nullable=False))
    last_attempted_at: datetime = Field(sa_column=_timestamptz(nullable=False))


class LineupSnapshot(SQLModel, table=True):
    """Pre-game lineup and inactives snapshot captured before tip-off."""

    __tablename__ = "lineup_snapshot"

    __table_args__ = (
        UniqueConstraint("game_id", "captured_at", "side", name="uq_lineup_snapshot_game_captured_side"),
        CheckConstraint("side IN ('home', 'away')", name="ck_lineup_snapshot_side"),
        Index("ix_lineup_snapshot_game_id", "game_id"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    game_id: int = Field(
        sa_column=Column(_BIG_ID, ForeignKey("game.id", ondelete="CASCADE"), nullable=False)
    )
    captured_at: datetime = Field(sa_column=_timestamptz(nullable=False))
    minutes_to_tipoff: Optional[Decimal] = Field(
        default=None, sa_column=Column(Numeric(6, 1))
    )
    side: str = Field(sa_column=Column(Text, nullable=False))
    starters_count: int = Field(
        default=0, sa_column=Column(SmallInteger, nullable=False, server_default=text("0"))
    )
    not_playing_count: int = Field(
        default=0, sa_column=Column(SmallInteger, nullable=False, server_default=text("0"))
    )
    payload: Dict[str, Any] = Field(default_factory=dict, sa_column=Column(_JSON, nullable=False))

class MarketConsensusSnapshot(SQLModel, table=True):
    """
    Consensus odds (fair and book average) for main game markets from secondary feeds (e.g. SportsGameOdds).
    Stored separately from odds_history so consensus quotes are never treated as bookable prices or bet upon.
    """

    __tablename__ = "market_consensus_snapshot"

    __table_args__ = (
        CheckConstraint(
            "fair_price_american <= -100 OR fair_price_american >= 100",
            name="ck_market_consensus_fair_price",
        ),
        CheckConstraint(
            "book_price_american IS NULL OR book_price_american <= -100 OR book_price_american >= 100",
            name="ck_market_consensus_book_price",
        ),
        Index("ix_market_consensus_game_id", "game_id"),
        Index("ix_market_consensus_lookup", "game_id", "market", "side", "captured_at"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    game_id: int = Field(
        sa_column=Column(_BIG_ID, ForeignKey("game.id", ondelete="CASCADE"), nullable=False)
    )
    captured_at: Optional[datetime] = Field(
        default=None, sa_column=_timestamptz(nullable=False, server_default=func.now())
    )
    source: str = Field(
        default="sgo_fair",
        sa_column=Column(Text, nullable=False, server_default=text("'sgo_fair'")),
    )
    market: MarketType = Field(sa_column=Column(_MARKET_TYPE, nullable=False))
    side: BetSide = Field(sa_column=Column(_BET_SIDE, nullable=False))
    line: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))
    fair_price_american: int = Field(sa_column=Column(Integer, nullable=False))
    book_price_american: Optional[int] = Field(default=None, sa_column=Column(Integer))


class HistoricalGameLine(SQLModel, table=True):
    """
    Pre-game lines from free historical archives (SBRO, Kaggle CC0 compilation), one row per source and game.
    Lines are from the home side: a negative spread means the home team is favoured. A missing value stays NULL (rule 3).
    """

    __tablename__ = "historical_game_line"

    __table_args__ = (
        UniqueConstraint(
            "source",
            "game_date",
            "home_team_id",
            "away_team_id",
            name="uq_historical_game_line_source_date_teams",
        ),
        CheckConstraint(
            "home_team_id <> away_team_id",
            name="ck_historical_game_line_distinct_teams",
        ),
        CheckConstraint(
            "close_moneyline_home IS NULL OR close_moneyline_home <= -100 OR close_moneyline_home >= 100",
            name="ck_historical_game_line_close_ml_home",
        ),
        CheckConstraint(
            "close_moneyline_away IS NULL OR close_moneyline_away <= -100 OR close_moneyline_away >= 100",
            name="ck_historical_game_line_close_ml_away",
        ),
        Index("ix_historical_game_line_game_date", "game_date"),
        Index("ix_historical_game_line_season_label", "season_label"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    source: str = Field(sa_column=Column(Text, nullable=False))
    source_row_key: str = Field(sa_column=Column(Text, nullable=False))
    season_label: str = Field(sa_column=Column(Text, nullable=False))
    game_date: date = Field(sa_column=Column(Date, nullable=False))
    home_team_id: int = Field(
        sa_column=Column(Integer, ForeignKey("team.id"), nullable=False)
    )
    away_team_id: int = Field(
        sa_column=Column(Integer, ForeignKey("team.id"), nullable=False)
    )
    neutral_site: bool = Field(
        default=False, sa_column=Column(Boolean, nullable=False, server_default=sa_false())
    )
    game_id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, ForeignKey("game.id", ondelete="SET NULL"))
    )
    nba_game_id: Optional[str] = Field(default=None, sa_column=Column(Text))
    open_spread_home: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))
    close_spread_home: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))
    open_total: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))
    close_total: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))
    open_moneyline_home: Optional[int] = Field(default=None, sa_column=Column(Integer))
    open_moneyline_away: Optional[int] = Field(default=None, sa_column=Column(Integer))
    close_moneyline_home: Optional[int] = Field(default=None, sa_column=Column(Integer))
    close_moneyline_away: Optional[int] = Field(default=None, sa_column=Column(Integer))
    home_score: Optional[int] = Field(default=None, sa_column=Column(SmallInteger))
    away_score: Optional[int] = Field(default=None, sa_column=Column(SmallInteger))
    imported_at: Optional[datetime] = Field(
        default=None, sa_column=_timestamptz(nullable=False, server_default=func.now())
    )


# ------------------------------------------------------------------------------------------------ OddsPapi (D-70)

ODDSPAPI_PATH_STATUSES = ("stored", "no_prematch", "not_found", "error")


class OddsPapiRequest(SQLModel, table=True):
    """
    Ledger of every OddsPapi HTTP request (the key is never stored). ``billable`` rows of the current UTC month are
    what ``ODDSPAPI_MONTHLY_BUDGET`` limits, across runs and machines sharing the database.
    """

    __tablename__ = "oddspapi_request"

    __table_args__ = (Index("ix_oddspapi_request_requested_at", "requested_at"),)

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    requested_at: datetime = Field(sa_column=_timestamptz(nullable=False))
    endpoint: str = Field(sa_column=Column(Text, nullable=False))  # e.g. /v4/fixtures
    billable: bool = Field(sa_column=Column(Boolean, nullable=False))
    status_code: Optional[int] = Field(default=None, sa_column=Column(SmallInteger))  # NULL: no HTTP response
    fixture_id: Optional[str] = Field(default=None, sa_column=Column(Text))
    label: Optional[str] = Field(default=None, sa_column=Column(Text))  # listings: 'season' | 'backfill-2026'
    response_bytes: Optional[int] = Field(default=None, sa_column=Column(Integer))
    vendor_request_count: Optional[int] = Field(default=None, sa_column=Column(Integer))  # from /v4/account
    vendor_request_limit: Optional[int] = Field(default=None, sa_column=Column(Integer))
    source: str = Field(default="", sa_column=Column(Text, nullable=False, server_default=text("''")))  # tick | cli


class OddsPapiFixture(SQLModel, table=True):
    """
    OddsPapi NBA fixtures seen in a listing and their mapping: ``game_id`` (a ``game`` row: paths go to
    ``odds_history`` under ``op_<book>``) or, for seasons without ``game`` rows, ``nba_game_id`` (paths go to
    ``oddspapi_quote``). Unmatched fixtures keep both NULL and are never fetched (rule 3: never guessed).
    """

    __tablename__ = "oddspapi_fixture"

    __table_args__ = (
        UniqueConstraint("fixture_id", name="uq_oddspapi_fixture_fixture_id"),
        CheckConstraint(
            _in_list("path_status", ODDSPAPI_PATH_STATUSES) + " OR path_status IS NULL",
            name="ck_oddspapi_fixture_path_status",
        ),
        Index("ix_oddspapi_fixture_start_time", "start_time"),
        Index("ix_oddspapi_fixture_game_id", "game_id"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    fixture_id: str = Field(sa_column=Column(Text, nullable=False))
    tournament_id: int = Field(sa_column=Column(Integer, nullable=False))
    status_id: int = Field(sa_column=Column(SmallInteger, nullable=False))  # 0 pre, 1 live, 2 finished, 3 cancelled
    start_time: datetime = Field(sa_column=_timestamptz(nullable=False))
    true_start_time: Optional[datetime] = Field(default=None, sa_column=_timestamptz())
    home_name: str = Field(sa_column=Column(Text, nullable=False))  # participant1 (home, verified 2026-11-07)
    away_name: str = Field(sa_column=Column(Text, nullable=False))
    home_team_id: Optional[int] = Field(default=None, sa_column=Column(Integer, ForeignKey("team.id")))
    away_team_id: Optional[int] = Field(default=None, sa_column=Column(Integer, ForeignKey("team.id")))
    game_id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, ForeignKey("game.id", ondelete="SET NULL"))
    )
    nba_game_id: Optional[str] = Field(default=None, sa_column=Column(Text))
    unmatched_reason: Optional[str] = Field(default=None, sa_column=Column(Text))
    listed_at: datetime = Field(sa_column=_timestamptz(nullable=False))
    path_status: Optional[str] = Field(default=None, sa_column=Column(Text))
    path_fetched_at: Optional[datetime] = Field(default=None, sa_column=_timestamptz())
    path_etag: Optional[str] = Field(default=None, sa_column=Column(Text))
    path_bookmakers: Optional[str] = Field(default=None, sa_column=Column(Text))
    prematch_entries: int = Field(
        default=0, sa_column=Column(Integer, nullable=False, server_default=text("0"))
    )
    quotes_stored: int = Field(
        default=0, sa_column=Column(Integer, nullable=False, server_default=text("0"))
    )


class OddsPapiQuote(SQLModel, table=True):
    """
    Main-line pre-match quotes of fixtures WITHOUT a ``game`` row (seasons before the live pipeline), keyed by the
    fixture. Same meaning as an ``odds_history`` row of an ``op_<book>``: ``created_at`` is OddsPapi's ``createdAt``.
    """

    __tablename__ = "oddspapi_quote"

    __table_args__ = (
        UniqueConstraint(
            "fixture_row_id",
            "bookmaker",
            "market",
            "side",
            "line",
            "created_at",
            name="uq_oddspapi_quote",
            postgresql_nulls_not_distinct=True,
        ),
        CheckConstraint("price_decimal > 1", name="ck_oddspapi_quote_price"),
        Index("ix_oddspapi_quote_fixture", "fixture_row_id", "bookmaker", "market", "created_at"),
    )

    id: Optional[int] = Field(
        default=None, sa_column=Column(_BIG_ID, primary_key=True, autoincrement=True)
    )
    fixture_row_id: int = Field(
        sa_column=Column(_BIG_ID, ForeignKey("oddspapi_fixture.id", ondelete="CASCADE"), nullable=False)
    )
    bookmaker: str = Field(sa_column=Column(Text, nullable=False))  # vendor slug, e.g. pinnacle
    market: MarketType = Field(sa_column=Column(_MARKET_TYPE, nullable=False))
    side: BetSide = Field(sa_column=Column(_BET_SIDE, nullable=False))
    line: Optional[Decimal] = Field(default=None, sa_column=Column(Numeric(5, 1)))
    price_decimal: Decimal = Field(sa_column=Column(Numeric(8, 4), nullable=False))
    created_at: datetime = Field(sa_column=_timestamptz(nullable=False))
