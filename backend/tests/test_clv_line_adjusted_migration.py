"""Offline tests for the idempotent clv_line_adjusted_pct normalization Alembic data migration."""
import importlib.util
import os
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

from alembic.operations import Operations
from alembic.runtime.migration import MigrationContext
from sqlmodel import select

from app.models import (
    BetSide,
    BetStatus,
    Game,
    MarketType,
    ModelPrediction,
    ModelVersion,
    OddsHistory,
    Season,
    SimulatedBet,
    Sportsbook,
    StakingStrategy,
    Team,
)

BACKEND_DIR = Path(__file__).resolve().parents[1]
MIGRATION_REV = "f4b8d2e6a1c9"
MIGRATION_DOWN_REV = "e2a5c9d3f7b1"
MIGRATION_FILE = (
    BACKEND_DIR
    / "alembic"
    / "versions"
    / f"{MIGRATION_REV}_normalize_clv_line_adjusted_pct_to_fraction.py"
)


def _load_migration():
    assert MIGRATION_FILE.exists(), f"Missing migration file: {MIGRATION_FILE}"
    spec = importlib.util.spec_from_file_location(f"migration_{MIGRATION_REV}", MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _seed_bets(session, values):
    season = Season(
        season_label="2026-27",
        start_date=date(2026, 10, 1),
        end_date=date(2027, 6, 30),
        is_active=True,
    )
    home = Team(abbreviation="BOS", full_name="Boston Celtics", city="Boston", conference="East", division="Atlantic")
    away = Team(abbreviation="LAC", full_name="LA Clippers", city="LA", conference="West", division="Pacific")
    book = Sportsbook(key="pinnacle", name="Pinnacle", region="eu", is_sharp=True)
    model = ModelVersion(name="elo_538", version="1.1", params={"sigma": 14.0})
    session.add_all([season, home, away, book, model])
    session.commit()

    base_tip = datetime(2026, 11, 1, 23, 30, tzinfo=timezone.utc)
    bet_ids = []
    for idx, val in enumerate(values):
        tip = base_tip + timedelta(days=idx)
        game = Game(
            provider_event_id=f"ev-clv-mig-{idx}",
            season_id=season.id,
            home_team_id=home.id,
            away_team_id=away.id,
            commence_time=tip,
            status="final",
            home_score=110,
            away_score=100,
        )
        session.add(game)
        session.flush()
        quote = OddsHistory(
            game_id=game.id,
            sportsbook_id=book.id,
            market=MarketType.spreads,
            side=BetSide.home,
            line=Decimal("-3.5"),
            price_american=-110,
            book_last_update=tip - timedelta(hours=2),
            captured_at=tip - timedelta(hours=2),
        )
        pred = ModelPrediction(
            model_version_id=model.id,
            game_id=game.id,
            market=MarketType.spreads,
            side=BetSide.home,
            line=Decimal("-3.5"),
            model_prob=Decimal("0.55000"),
        )
        session.add_all([quote, pred])
        session.flush()
        bet = SimulatedBet(
            prediction_id=pred.id,
            odds_taken_id=quote.id,
            strategy=StakingStrategy.flat,
            price_taken=Decimal("1.9090"),
            line_taken=Decimal("-3.5"),
            stake_units=Decimal("1.000"),
            bankroll_before=Decimal("100.000"),
            ev_per_unit=Decimal("0.03000"),
            status=BetStatus.won,
            profit_units=Decimal("0.909"),
            placed_at=tip - timedelta(hours=2),
            settled_at=tip + timedelta(hours=3),
            clv_line_adjusted_pct=val,
        )
        session.add(bet)
        session.flush()
        bet_ids.append(bet.id)
    session.commit()
    return bet_ids


def test_clv_migration_revision_chain_and_sql():
    mod = _load_migration()
    assert mod.revision == MIGRATION_REV
    assert mod.down_revision == MIGRATION_DOWN_REV

    res = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", f"{MIGRATION_DOWN_REV}:head", "--sql"],
        cwd=BACKEND_DIR,
        capture_output=True,
        text=True,
        env={**os.environ, "DATABASE_URL": "postgresql://dummy:dummy@localhost:5432/dummy"},
    )
    assert res.returncode == 0, f"Alembic failed: {res.stderr}"
    sql = res.stdout.upper()
    assert "UPDATE SIMULATED_BET" in sql
    assert "ABS(" not in sql.split("UPDATE SIMULATED_BET")[1].split(";")[0]


def test_clv_migration_converts_legacy_percentages_idempotently_and_downgrade_is_noop(db_session):
    mod = _load_migration()

    # Every pre-existing value is a legacy percentage, including small ones.
    inputs = [
        Decimal("-4.55000"),   # -> -0.04550
        Decimal("3.25000"),    # -> 0.03250
        Decimal("-1.05000"),   # -> -0.01050
        Decimal("0.08618"),    # small legacy value inside [-1, 1] -> 0.00086
        Decimal("-0.50000"),   # -> -0.00500
        Decimal("0.00000"),    # zero -> unchanged
        None,                  # NULL -> unchanged
    ]
    expected = [
        Decimal("-0.04550"),
        Decimal("0.03250"),
        Decimal("-0.01050"),
        Decimal("0.00086"),
        Decimal("-0.00500"),
        Decimal("0.00000"),
        None,
    ]
    bet_ids = _seed_bets(db_session, inputs)

    def _run_op(fn):
        conn = db_session.connection()
        ctx = MigrationContext.configure(conn)
        with Operations.context(ctx):
            fn()
        db_session.commit()
        db_session.expire_all()

    def _read_values():
        rows = {
            b.id: b.clv_line_adjusted_pct
            for b in db_session.exec(select(SimulatedBet).where(SimulatedBet.id.in_(bet_ids))).all()
        }
        return [rows[bid] for bid in bet_ids]

    # The upgrade converts every non-NULL legacy row (Alembic applies it once).
    _run_op(mod.upgrade)
    assert _read_values() == expected

    # Downgrade is a documented no-op.
    _run_op(mod.downgrade)
    assert _read_values() == expected
