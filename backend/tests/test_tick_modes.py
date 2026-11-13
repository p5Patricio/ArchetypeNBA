"""
Regression tests for the tick's execution modes (Mejora 3, dictamen Argon #82).

``--mode {fast,maintenance,all}`` splits the tick into two independent lanes:

* ``fast``       -> ``opening``, ``closing``, ``results``, ``record``   (every 15 min, < 45 s)
* ``maintenance`` -> ``sgo``, ``oddspapi``, ``learn``                   (daily at 06:00)
* ``all``        -> every step, the historical behaviour (the default)

The lanes take *separate* lock files (``tick.lock`` vs ``tick-maintenance.lock``) so they can run in parallel.

These tests are offline and deterministic: no network, no real database (the shared ``conftest`` fixture gives
each test a fresh in-memory SQLite) and no filesystem writes outside ``tmp_path``.
"""
import importlib.util
import logging
from contextlib import nullcontext
from pathlib import Path

import pytest

from datetime import datetime, timezone

from app.analytics import betting_policy as bp
from app.services import tick
from app.services.tick import (
    DEFAULT_LOCK_PATH,
    FAST_MODE_STEPS,
    MAINTENANCE_LOCK_PATH,
    MAINTENANCE_MODE_STEPS,
    default_steps,
)

NOW = datetime(2026, 10, 21, 22, 0, tzinfo=timezone.utc)


# --- helpers ------------------------------------------------------------------------------------------

def _names(steps):
    """The step names of a ``default_steps`` result, in order."""
    return [name for name, _ in steps]


def _load_cli():
    path = Path(__file__).resolve().parents[1] / "scripts" / "run_tick.py"
    spec = importlib.util.spec_from_file_location("run_tick_cli_modes", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# --- 1. fast mode ------------------------------------------------------------------------------------

def test_fast_mode_includes_only_fast_steps():
    steps = default_steps(mode="fast")

    assert _names(steps) == ["opening", "closing", "results", "record"]
    # the registry constant and the resolver agree
    assert _names(FAST_MODE_STEPS) == ["opening", "closing", "results", "record"]
    # and none of the maintenance-only work leaks into the fast lane
    assert "sgo" not in _names(steps)
    assert "oddspapi" not in _names(steps)
    assert "learn" not in _names(steps)


def test_fast_mode_ignores_the_sgo_and_oddspapi_configuration():
    """The fast lane never runs the paid feeds, so their configuration is irrelevant."""
    without = _names(default_steps(mode="fast", include_sgo=True, include_oddspapi=True))
    without_explicit_off = _names(default_steps(mode="fast", include_sgo=False, include_oddspapi=False))

    assert without == ["opening", "closing", "results", "record"]
    assert without_explicit_off == ["opening", "closing", "results", "record"]


# --- 2. maintenance mode -----------------------------------------------------------------------------

def test_maintenance_mode_includes_only_maintenance_steps():
    steps = default_steps(mode="maintenance", include_sgo=True, include_oddspapi=True)

    assert _names(steps) == ["sgo", "oddspapi", "learn"]
    assert _names(MAINTENANCE_MODE_STEPS) == ["sgo", "oddspapi", "learn"]
    # none of the per-game work leaks into the maintenance lane
    for name in ("opening", "closing", "results", "record"):
        assert name not in _names(steps)


def test_maintenance_mode_always_runs_the_learn_step():
    """Even with both paid feeds disabled the learner must run."""
    steps = default_steps(mode="maintenance", include_sgo=False, include_oddspapi=False)

    assert _names(steps) == ["learn"]
    assert "learn" in _names(steps)


def test_maintenance_mode_drops_a_disabled_feed_but_keeps_the_others():
    assert _names(default_steps(mode="maintenance", include_sgo=False, include_oddspapi=True)) == ["oddspapi", "learn"]
    assert _names(default_steps(mode="maintenance", include_sgo=True, include_oddspapi=False)) == ["sgo", "learn"]


# --- 3./4. all mode is the historical default ----------------------------------------------------------

def test_all_mode_includes_all_steps():
    steps = default_steps(mode="all", include_sgo=True, include_oddspapi=True)

    # every default step, plus the two paid feeds spliced in by the resolver
    assert _names(steps) == ["opening", "sgo", "closing", "results", "oddspapi", "learn", "record"]


def test_default_mode_is_all():
    """``default_steps()`` without a mode keeps the historical behaviour (backward compatible)."""
    assert default_steps() == default_steps(mode="all")
    assert _names(default_steps()) == _names(default_steps(mode="all"))
    assert _names(default_steps()) == ["opening", "closing", "results", "learn", "record"]


def test_all_mode_still_honours_the_skip_list():
    assert _names(default_steps(skip=["record"], mode="all")) == ["opening", "closing", "results", "learn"]
    assert _names(default_steps(skip=["learn"], mode="all")) == ["opening", "closing", "results", "record"]


# --- 5. invalid mode ---------------------------------------------------------------------------------

def test_invalid_mode_raises_value_error():
    with pytest.raises(ValueError, match="unknown tick mode"):
        default_steps(mode="invalid")

    for bad in ("", "FAST", "fast ", "maint", "None"):
        with pytest.raises(ValueError):
            default_steps(mode=bad)


def test_an_unknown_step_to_skip_still_raises_value_error_in_every_mode():
    for mode in ("fast", "maintenance", "all"):
        with pytest.raises(ValueError, match="unknown step"):
            default_steps(skip=["nope"], mode=mode)


# --- 6. --skip and --mode are orthogonal ---------------------------------------------------------------

def test_fast_mode_with_skip():
    assert _names(default_steps(skip=["closing"], mode="fast")) == ["opening", "results", "record"]
    assert _names(default_steps(skip=["record"], mode="fast")) == ["opening", "closing", "results"]
    assert _names(default_steps(skip=["opening", "results"], mode="fast")) == ["closing", "record"]
    # skipping everything leaves nothing to do
    assert default_steps(skip=["opening", "closing", "results", "record"], mode="fast") == []


def test_maintenance_mode_with_skip():
    assert _names(default_steps(skip=["learn"], mode="maintenance")) == ["sgo", "oddspapi"]
    assert _names(default_steps(skip=["sgo"], mode="maintenance")) == ["oddspapi", "learn"]


def test_cli_accepts_mode_and_skip_together():
    """The CLI wires both flags into the same resolver call."""
    module = _load_cli()
    # ``--skip`` takes a list of values, so the steps go in a single flag
    args = module.build_parser().parse_args(["--mode", "fast", "--skip", "closing", "record"])

    assert args.mode == "fast"
    assert args.skip == ["closing", "record"]
    assert _names(default_steps(skip=args.skip, mode=args.mode)) == ["opening", "results"]


def test_cli_mode_defaults_to_all():
    module = _load_cli()

    assert module.build_parser().parse_args([]).mode == "all"
    assert module.build_parser().parse_args(["--mode", "maintenance"]).mode == "maintenance"


def test_cli_rejects_an_unknown_mode():
    module = _load_cli()

    with pytest.raises(SystemExit):
        module.build_parser().parse_args(["--mode", "bogus"])


# --- 7. the two lanes take separate locks --------------------------------------------------------------

def test_maintenance_lock_path_is_different():
    assert MAINTENANCE_LOCK_PATH != DEFAULT_LOCK_PATH
    assert MAINTENANCE_LOCK_PATH.name == "tick-maintenance.lock"
    assert DEFAULT_LOCK_PATH.name == "tick.lock"
    assert MAINTENANCE_LOCK_PATH.parent == DEFAULT_LOCK_PATH.parent


def test_each_mode_takes_its_own_lock_file(tmp_path, monkeypatch):
    """A fast tick and a maintenance tick do not block each other."""
    fast_lock = tmp_path / "tick.lock"
    maintenance_lock = tmp_path / "tick-maintenance.lock"
    monkeypatch.setattr(tick, "DEFAULT_LOCK_PATH", fast_lock)
    monkeypatch.setattr(tick, "MAINTENANCE_LOCK_PATH", maintenance_lock)

    lock = tick.TickLock(fast_lock)
    assert lock.acquire() is True
    try:
        # the fast lane's lock does not block the maintenance lane
        other = tick.TickLock(maintenance_lock)
        assert other.acquire() is True
        other.release()
    finally:
        lock.release()


def _run_with_default_locks(db_session, tmp_path, monkeypatch, mode, steps):
    """Runs a tick with the default (non-overridden) lock paths and reports which file it used."""
    fast_lock = tmp_path / "tick.lock"
    maintenance_lock = tmp_path / "tick-maintenance.lock"
    monkeypatch.setattr(tick, "DEFAULT_LOCK_PATH", fast_lock)
    monkeypatch.setattr(tick, "MAINTENANCE_LOCK_PATH", maintenance_lock)

    def step(ctx):
        # the lock file exists while the step runs: that is how we see which one was taken
        return tick.StepResult("work", "ok", f"fast={fast_lock.exists()} maintenance={maintenance_lock.exists()}")

    summary = tick.run_tick(db_session, None, NOW, steps=[("work", step)], mode=mode, lock_path=None)

    return summary.steps[0].message


def test_maintenance_mode_actually_takes_the_maintenance_lock(db_session, tmp_path, monkeypatch):
    """``mode="maintenance"`` must use ``tick-maintenance.lock`` and not ``tick.lock``."""
    message = _run_with_default_locks(db_session, tmp_path, monkeypatch, "maintenance", None)

    assert message == "fast=False maintenance=True"


def test_fast_mode_actually_takes_the_default_lock(db_session, tmp_path, monkeypatch):
    """``mode="fast"`` must use ``tick.lock`` and not ``tick-maintenance.lock``."""
    message = _run_with_default_locks(db_session, tmp_path, monkeypatch, "fast", None)

    assert message == "fast=True maintenance=False"


def test_all_mode_actually_takes_the_default_lock(db_session, tmp_path, monkeypatch):
    """``mode="all"`` keeps the historical lock file."""
    message = _run_with_default_locks(db_session, tmp_path, monkeypatch, "all", None)

    assert message == "fast=True maintenance=False"


def test_a_fresh_fast_lock_does_not_block_the_maintenance_lane(db_session, tmp_path, monkeypatch):
    """The two lanes are independent: a held fast lock must not stop a maintenance tick."""
    fast_lock = tmp_path / "tick.lock"
    maintenance_lock = tmp_path / "tick-maintenance.lock"
    monkeypatch.setattr(tick, "DEFAULT_LOCK_PATH", fast_lock)
    monkeypatch.setattr(tick, "MAINTENANCE_LOCK_PATH", maintenance_lock)

    holder = tick.TickLock(fast_lock)
    assert holder.acquire() is True
    try:
        summary = tick.run_tick(
            db_session, None, NOW, steps=[("work", lambda ctx: tick.StepResult("work", "ok", "done"))],
            mode="maintenance", lock_path=None,
        )

        assert summary.status == "completed"
        assert [s.name for s in summary.steps] == ["work"]
    finally:
        holder.release()


def test_a_fresh_maintenance_lock_does_not_block_the_fast_lane(db_session, tmp_path, monkeypatch):
    """... and the other way round."""
    fast_lock = tmp_path / "tick.lock"
    maintenance_lock = tmp_path / "tick-maintenance.lock"
    monkeypatch.setattr(tick, "DEFAULT_LOCK_PATH", fast_lock)
    monkeypatch.setattr(tick, "MAINTENANCE_LOCK_PATH", maintenance_lock)

    holder = tick.TickLock(maintenance_lock)
    assert holder.acquire() is True
    try:
        summary = tick.run_tick(
            db_session, None, NOW, steps=[("work", lambda ctx: tick.StepResult("work", "ok", "done"))],
            mode="fast", lock_path=None,
        )

        assert summary.status == "completed"
        assert [s.name for s in summary.steps] == ["work"]
    finally:
        holder.release()


# --- 8. the blend-weight shrinkage (kappa = 200) --------------------------------------------------------

def _perfect_signal_games(n):
    """A model with perfect signal against a market that knows nothing: ``w_hat`` lands on the grid maximum."""
    p_model = [0.9] * n
    p_fair = [0.5] * n
    outcomes = [1.0] * n
    return p_model, p_fair, outcomes


def test_shrinkage_formula_with_kappa_200():
    """``w_used = w_hat * n / (n + CALIBRATION_PRIOR_GAMES)`` with ``CALIBRATION_PRIOR_GAMES == 200``."""
    assert bp.CALIBRATION_PRIOR_GAMES == 200

    cases = [
        # (n, shrinkage factor n/(n+200), w_used = w_hat * factor)
        (100, 100 / 300, 0.5 * 100 / 300),
        (300, 300 / 500, 0.5 * 300 / 500),
        (1000, 1000 / 1200, 0.5 * 1000 / 1200),
    ]

    for n, factor, expected_w_used in cases:
        p_model, p_fair, outcomes = _perfect_signal_games(n)

        w_used, w_hat, fitted_n = bp.fit_blend_weight(p_model, p_fair, outcomes)

        assert fitted_n == n
        assert w_hat == pytest.approx(0.5, abs=1e-9)  # the grid maximum: the model is perfect
        assert factor == pytest.approx(n / (n + bp.CALIBRATION_PRIOR_GAMES))
        assert w_used == pytest.approx(expected_w_used, abs=1e-9)
        # the identity that matters: w_used is the fitted weight shrunk towards zero
        assert w_used == pytest.approx(w_hat * n / (n + bp.CALIBRATION_PRIOR_GAMES), abs=1e-9)
        # more evidence => less shrinkage => a bigger weight, never above w_hat
        assert 0.0 < w_used < w_hat


def test_shrinkage_is_monotonic_in_the_number_of_games():
    """Trust grows with evidence and saturates at ``w_hat``."""
    weights = []
    for n in (100, 300, 1000):
        p_model, p_fair, outcomes = _perfect_signal_games(n)
        w_used, w_hat, _ = bp.fit_blend_weight(p_model, p_fair, outcomes)
        weights.append(w_used)

    assert weights == sorted(weights)
    assert weights[0] == pytest.approx(1 / 6, abs=1e-9)  # 0.5 * 100/300
    assert weights[1] == pytest.approx(0.3, abs=1e-9)  # 0.5 * 300/500
    assert weights[2] == pytest.approx(5 / 12, abs=1e-9)  # 0.5 * 1000/1200
    assert weights[-1] < 0.5


def test_shrinkage_keeps_the_weight_at_zero_below_the_minimum_number_of_games():
    n = bp.MIN_CALIBRATION_GAMES - 1
    p_model, p_fair, outcomes = _perfect_signal_games(n)

    w_used, w_hat, fitted_n = bp.fit_blend_weight(p_model, p_fair, outcomes)

    assert fitted_n == n
    assert w_used == 0.0
    assert w_hat == pytest.approx(0.5, abs=1e-9)


# --- the CLI runs the selected lane ---------------------------------------------------------------------

def test_cli_runs_only_the_fast_lane(db_session, tmp_path, monkeypatch):
    """``--mode fast`` executes the four fast steps and nothing else."""
    module = _load_cli()
    monkeypatch.setattr(module, "LOG_FILE", tmp_path / "logs" / "tick.log")
    monkeypatch.setattr(tick, "DEFAULT_LOCK_PATH", tmp_path / "logs" / "tick.lock")

    executed = []

    # wrap the real resolver: it decides the lane, the wrappers record what ran
    real_default_steps = module.default_steps

    def spy_default_steps(skip=(), mode="all", **kwargs):
        steps = real_default_steps(skip=skip, mode=mode, **kwargs)
        return [(name, (lambda n=name: (lambda ctx: (executed.append(n), tick.StepResult(n, "ok", "done"))[1]))()) for name, _ in steps]

    monkeypatch.setattr(module, "default_steps", spy_default_steps)

    class _Service:
        is_configured = True

        def __init__(self, *args, **kwargs):
            pass

    monkeypatch.setattr(module, "OddsApiService", lambda: _Service())
    monkeypatch.setattr(module, "NbaApiResultsProvider", lambda: object())

    exit_code = module.main(["--mode", "fast"], session_factory=lambda: nullcontext(db_session))

    assert exit_code == 0
    assert executed == ["opening", "closing", "results", "record"]


def test_cli_runs_only_the_maintenance_lane(db_session, tmp_path, monkeypatch):
    """``--mode maintenance`` executes sgo, oddspapi and learn, and never the per-game steps."""
    module = _load_cli()
    monkeypatch.setattr(module, "LOG_FILE", tmp_path / "logs" / "tick.log")
    monkeypatch.setattr(tick, "MAINTENANCE_LOCK_PATH", tmp_path / "logs" / "tick-maintenance.lock")

    executed = []

    real_default_steps = module.default_steps

    def spy_default_steps(skip=(), mode="all", **kwargs):
        steps = real_default_steps(skip=skip, mode=mode, **kwargs)
        return [(name, (lambda n=name: (lambda ctx: (executed.append(n), tick.StepResult(n, "ok", "done"))[1]))()) for name, _ in steps]

    monkeypatch.setattr(module, "default_steps", spy_default_steps)

    class _Service:
        is_configured = True

        def __init__(self, *args, **kwargs):
            pass

    monkeypatch.setattr(module, "OddsApiService", lambda: _Service())
    monkeypatch.setattr(module, "NbaApiResultsProvider", lambda: object())

    exit_code = module.main(["--mode", "maintenance"], session_factory=lambda: nullcontext(db_session))

    assert exit_code == 0
    assert executed == ["sgo", "oddspapi", "learn"]
    assert (tmp_path / "logs" / "tick-maintenance.lock").exists() is False  # released after the run
