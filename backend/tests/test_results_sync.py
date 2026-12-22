import zlib
from datetime import date, datetime, timedelta, timezone

import pandas as pd
import pytest
from sqlmodel import select

from app.models import Game, ModelVersion, Player, PlayerGameLog, Season, Team, TeamEloRating
from app.services.elo_service import EloRatingService
from app.services.results_sync import (
    FetchedLogs,
    GameResult,
    NbaApiResultsProvider,
    ResultsProviderError,
    find_pending_games,
    match_results,
    sync_results,
    us_game_date,
)

NOW = datetime(2026, 10, 23, 12, 0, tzinfo=timezone.utc)
TIPOFF_1 = datetime(2026, 10, 21, 23, 30, tzinfo=timezone.utc)  # 7:30 pm ET on Oct 21
TIPOFF_2 = datetime(2026, 10, 22, 2, 0, tzinfo=timezone.utc)  # 10 pm ET Oct 21 / 7 pm PT, already Oct 22 in UTC


# --- fakes ----------------------------------------------------------------------------------------------------

def log_rows(game_id, game_date, home, away, home_pts, away_pts, wl=True):
    """Player rows of one game as nba_api returns them: two players per team, points summing to the score."""
    rows = []
    for team, matchup, total in ((home, f"{home} vs. {away}", home_pts), (away, f"{away} @ {home}", away_pts)):
        won = (total > (away_pts if team == home else home_pts))
        for index, share in enumerate((total - 10, 10)):
            rows.append(
                {
                    "PLAYER_ID": 1 + zlib.crc32(f"{team}-{index}".encode()) % 1_000_000,
                    "PLAYER_NAME": f"{team} player {index}",
                    "TEAM_ID": 0,
                    "TEAM_ABBREVIATION": team,
                    "GAME_ID": game_id,
                    "GAME_DATE": f"{game_date.isoformat()}T00:00:00",
                    "MATCHUP": matchup,
                    "WL": ("W" if won else "L") if wl else None,
                    "MIN": 30.5,
                    "PTS": share,
                }
            )
    return rows


class FakeProvider:
    def __init__(self, rows=None, error=None):
        self.rows = list(rows or [])
        self.error = error
        self.calls = []

    def fetch_player_game_logs(self, season_label, date_from, date_to):
        self.calls.append((season_label, date_from, date_to))
        if self.error:
            raise self.error
        return FetchedLogs(rows=self.rows, api_calls=1)


@pytest.fixture
def world(db_session):
    old = Season(season_label="2025-26", start_date=date(2025, 10, 21), end_date=date(2026, 6, 30), is_active=False)
    new = Season(season_label="2026-27", start_date=date(2026, 10, 1), end_date=date(2027, 6, 30), is_active=True)
    db_session.add_all([old, new])
    teams = {}
    for abbr in ("BOS", "LAC", "NYK", "LAL"):
        teams[abbr] = Team(abbreviation=abbr, full_name=abbr, city="", conference="", division="")
        db_session.add(teams[abbr])
    db_session.commit()
    db_session.teams = teams
    db_session.new_season = new
    return db_session


def add_game(session, home, away, start, status="scheduled", event="e"):
    game = Game(
        provider_event_id=f"{event}-{home}-{away}-{start.isoformat()}",
        season_id=session.new_season.id,
        home_team_id=session.teams[home].id,
        away_team_id=session.teams[away].id,
        commence_time=start,
        status=status,
    )
    session.add(game)
    session.commit()
    return game


def refreshed(session, game):
    session.refresh(game)
    return game


# --- gating -----------------------------------------------------------------------------------------------------

def test_nothing_unresolved_means_no_provider_call(world):
    add_game(world, "BOS", "LAC", NOW + timedelta(hours=5))  # upcoming
    add_game(world, "NYK", "LAL", NOW - timedelta(hours=2, minutes=59))  # tipped off, inside the 3 h grace
    add_game(world, "LAC", "NYK", NOW - timedelta(days=1), status="final")
    provider = FakeProvider()

    summary = sync_results(world, provider, NOW)

    assert provider.calls == [] and summary.api_calls == 0
    assert summary.games_pending == 0 and not summary.did_work


def test_games_older_than_the_lookback_are_not_chased(world):
    add_game(world, "BOS", "LAC", NOW - timedelta(days=20))
    provider = FakeProvider()

    summary = sync_results(world, provider, NOW)

    assert provider.calls == [] and summary.games_stale == 1 and summary.games_pending == 0


def test_dry_run_only_counts_pending_games(world):
    add_game(world, "BOS", "LAC", TIPOFF_1)
    provider = FakeProvider(log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 110, 100))

    summary = sync_results(world, provider, NOW, dry_run=True)

    assert provider.calls == [] and summary.games_pending == 1
    assert world.exec(select(PlayerGameLog)).all() == []


# --- matching and scores --------------------------------------------------------------------------------------

def test_a_finished_game_gets_scores_status_and_nba_game_id(world):
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    provider = FakeProvider(log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 112, 104))

    summary = sync_results(world, provider, NOW)

    game = refreshed(world, game)
    assert (game.status, game.nba_game_id, game.home_score, game.away_score) == ("final", "0022600001", 112, 104)
    assert summary.games_finalized == 1 and summary.api_calls == 1 and summary.unmatched == []
    # the window is the US date of the tip-off +-1 day, of the season of the game
    assert provider.calls == [("2026-27", date(2026, 10, 20), date(2026, 10, 22))]
    seasons = {log.season_id for log in world.exec(select(PlayerGameLog)).all()}
    assert seasons == {world.new_season.id}
    assert world.get(Player, world.exec(select(PlayerGameLog.player_id)).first()) is not None


def test_scores_follow_the_game_rows_home_and_away_whatever_the_matchup_says(world):
    game = add_game(world, "LAC", "BOS", TIPOFF_1)  # the odds feed lists LAC as home
    provider = FakeProvider(log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 99, 120))  # NBA says BOS is home

    sync_results(world, provider, NOW)

    game = refreshed(world, game)
    assert (game.home_score, game.away_score) == (120, 99)


@pytest.mark.parametrize("offset_days", [-1, 0, 1])
def test_dates_within_one_day_match(world, offset_days):
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    provider = FakeProvider(log_rows("0022600001", date(2026, 10, 21) + timedelta(days=offset_days), "BOS", "LAC", 100, 90))

    sync_results(world, provider, NOW)

    assert refreshed(world, game).status == "final"


def test_a_result_two_days_away_does_not_match(world):
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    provider = FakeProvider(log_rows("0022600001", date(2026, 10, 19), "BOS", "LAC", 100, 90))

    summary = sync_results(world, provider, NOW)

    game = refreshed(world, game)
    assert game.status == "scheduled" and game.home_score is None and game.nba_game_id is None
    assert summary.unmatched == ["LAC @ BOS 2026-10-21"]


def test_other_teams_do_not_match(world):
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    provider = FakeProvider(log_rows("0022600001", date(2026, 10, 21), "NYK", "LAL", 100, 90))

    summary = sync_results(world, provider, NOW)

    assert refreshed(world, game).status == "scheduled" and summary.games_finalized == 0
    assert summary.logs_inserted > 0  # the other game is stored anyway: player_game_log is the source of truth


def test_a_series_with_two_games_a_few_days_apart_never_swaps_results(world):
    first = add_game(world, "BOS", "LAC", datetime(2026, 10, 21, 23, 30, tzinfo=timezone.utc))
    second = add_game(world, "BOS", "LAC", datetime(2026, 10, 22, 23, 30, tzinfo=timezone.utc))
    rows = log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 100, 90) + log_rows(
        "0022600002", date(2026, 10, 22), "BOS", "LAC", 95, 105
    )

    sync_results(world, FakeProvider(rows), NOW)

    first, second = refreshed(world, first), refreshed(world, second)
    assert (first.nba_game_id, first.home_score) == ("0022600001", 100)
    assert (second.nba_game_id, second.home_score) == ("0022600002", 95)


def test_the_closest_date_wins_when_two_results_could_match(world):
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    rows = log_rows("0022600009", date(2026, 10, 22), "BOS", "LAC", 80, 70) + log_rows(
        "0022600001", date(2026, 10, 21), "BOS", "LAC", 100, 90
    )

    sync_results(world, FakeProvider(rows), NOW)

    assert refreshed(world, game).nba_game_id == "0022600001"


def test_a_late_west_coast_tipoff_uses_the_us_date(world):
    assert us_game_date(TIPOFF_2) == date(2026, 10, 21)
    game = add_game(world, "LAL", "NYK", TIPOFF_2)

    sync_results(world, FakeProvider(log_rows("0022600003", date(2026, 10, 21), "LAL", "NYK", 101, 99)), NOW)

    assert refreshed(world, game).status == "final"


def test_rows_without_a_result_or_with_unknown_teams_are_ignored(world):
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    in_progress = log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 60, 55, wl=False)  # still being played
    junk = log_rows("0012600005", date(2026, 10, 21), "EST", "WST", 70, 60)  # not NBA teams

    summary = sync_results(world, FakeProvider(in_progress + junk), NOW)

    assert refreshed(world, game).status == "scheduled"
    assert world.exec(select(PlayerGameLog)).all() == []
    assert summary.rows_skipped == len(in_progress) + len(junk)
    assert world.exec(select(Team).where(Team.abbreviation == "EST")).all() == []


def test_a_postponed_game_stays_scheduled_and_the_others_are_finalized(world):
    done = add_game(world, "BOS", "LAC", TIPOFF_1)
    postponed = add_game(world, "NYK", "LAL", TIPOFF_1, event="pp")
    provider = FakeProvider(log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 110, 100))

    summary = sync_results(world, provider, NOW)

    assert refreshed(world, done).status == "final"
    postponed = refreshed(world, postponed)
    assert postponed.status == "scheduled" and postponed.home_score is None
    assert summary.unmatched == ["LAL @ NYK 2026-10-21"] and summary.games_finalized == 1


def test_existing_nba_game_ids_are_never_assigned_twice(world):
    add_game(world, "BOS", "LAC", datetime(2026, 10, 10, 23, 30, tzinfo=timezone.utc), status="final")
    taken = world.exec(select(Game)).first()
    taken.nba_game_id = "0022600001"
    world.add(taken)
    world.commit()
    pending = add_game(world, "BOS", "LAC", TIPOFF_1)

    sync_results(world, FakeProvider(log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 100, 90)), NOW)

    assert refreshed(world, pending).status == "scheduled"


def test_match_results_is_a_pure_function_over_games_and_results(world):
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    ids = (world.teams["BOS"].id, world.teams["LAC"].id)
    result = GameResult("0022600001", date(2026, 10, 21), {ids[0]: 100, ids[1]: 90})

    assert match_results([game], {result.nba_game_id: result}, taken=set()) == {game.id: result}
    assert match_results([game], {result.nba_game_id: result}, taken={"0022600001"}) == {}


# --- idempotency and Elo -------------------------------------------------------------------------------------

def test_a_second_sync_changes_nothing_and_skips_the_provider(world):
    add_game(world, "BOS", "LAC", TIPOFF_1)
    provider = FakeProvider(log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 112, 104))
    sync_results(world, provider, NOW)
    logs_before = len(world.exec(select(PlayerGameLog)).all())
    ratings_before = len(world.exec(select(TeamEloRating)).all())

    again = sync_results(world, provider, NOW + timedelta(minutes=15))

    assert len(provider.calls) == 1
    assert not again.did_work and again.api_calls == 0
    assert len(world.exec(select(PlayerGameLog)).all()) == logs_before
    assert len(world.exec(select(TeamEloRating)).all()) == ratings_before


def test_elo_is_updated_after_the_sync_and_equals_a_full_rebuild(world):
    add_game(world, "BOS", "LAC", TIPOFF_1)
    add_game(world, "NYK", "LAL", TIPOFF_2)
    rows = log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 112, 104) + log_rows(
        "0022600002", date(2026, 10, 21), "NYK", "LAL", 99, 108
    )

    summary = sync_results(world, FakeProvider(rows), NOW)

    assert summary.rating_rows_added == 4 and not summary.elo_rebuilt
    incremental = {
        (r.team_id, r.game_id): (r.rating_before, r.rating_after) for r in world.exec(select(TeamEloRating)).all()
    }
    assert len(incremental) == 4
    EloRatingService(world).rebuild_all()
    rebuilt = {(r.team_id, r.game_id): (r.rating_before, r.rating_after) for r in world.exec(select(TeamEloRating)).all()}
    assert incremental.keys() == rebuilt.keys()
    for key, values in incremental.items():
        assert values == pytest.approx(rebuilt[key])
    boston = world.teams["BOS"].id
    assert incremental[(boston, "0022600001")][1] > 1500  # the winner moved up


def test_the_sync_rates_the_champion_and_every_active_elo_challenger(world):
    champion = ModelVersion(name="elo_538", version="1.1", role="champion", params={"sigma": 14.0})
    challenger = ModelVersion(name="elo_538", version="2.0", params={"sigma": 13.0, "K": 40.0})
    world.add_all([champion, challenger])
    world.commit()
    add_game(world, "BOS", "LAC", TIPOFF_1)

    summary = sync_results(world, FakeProvider(log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 112, 104)), NOW)

    assert summary.rating_rows_added == 4  # two rows per model
    boston = world.teams["BOS"].id
    after = {
        r.model_version_id: r.rating_after
        for r in world.exec(select(TeamEloRating).where(TeamEloRating.team_id == boston)).all()
    }
    assert set(after) == {champion.id, challenger.id}
    assert after[challenger.id] > after[champion.id] > 1500  # K=40 moves further than K=20


def test_a_final_game_waiting_for_its_rating_is_rated_without_any_network_call(world):
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    sync_results(world, FakeProvider(log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 112, 104)), NOW)
    for rating in world.exec(select(TeamEloRating)).all():  # simulate an Elo update that failed after the commit
        world.delete(rating)
    world.commit()
    provider = FakeProvider()

    summary = sync_results(world, provider, NOW + timedelta(minutes=15))

    assert provider.calls == [] and summary.elo_catch_up_games == 1 and summary.rating_rows_added == 2
    assert refreshed(world, game).status == "final"


# --- failures -------------------------------------------------------------------------------------------------

def test_a_provider_failure_leaves_games_and_logs_untouched(world):
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    provider = FakeProvider(error=ResultsProviderError("nba_api is down"))

    with pytest.raises(ResultsProviderError):
        sync_results(world, provider, NOW)

    game = refreshed(world, game)
    assert (game.status, game.home_score, game.nba_game_id) == ("scheduled", None, None)
    assert world.exec(select(PlayerGameLog)).all() == []


def test_a_write_failure_rolls_the_whole_sync_back(world, monkeypatch):
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    provider = FakeProvider(log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 112, 104))

    def boom(*args, **kwargs):
        raise RuntimeError("disk full")

    monkeypatch.setattr("app.services.results_sync.load_results", boom)

    with pytest.raises(RuntimeError):
        sync_results(world, provider, NOW)

    assert refreshed(world, game).status == "scheduled"
    assert world.exec(select(PlayerGameLog)).all() == []


# --- pending query ----------------------------------------------------------------------------------------------

def test_find_pending_games_respects_grace_and_lookback(world):
    inside = add_game(world, "BOS", "LAC", NOW - timedelta(hours=3, minutes=1))
    add_game(world, "NYK", "LAL", NOW - timedelta(hours=3))  # exactly at the grace limit: not yet
    add_game(world, "LAC", "BOS", NOW - timedelta(days=15))

    pending, stale = find_pending_games(world, NOW)

    assert [g.id for g in pending] == [inside.id] and stale == 1


# --- the nba_api provider (no network) --------------------------------------------------------------------------

class FakeEndpoint:
    def __init__(self, outcomes):
        self.outcomes = list(outcomes)
        self.kwargs = []

    def __call__(self, **kwargs):
        self.kwargs.append(kwargs)
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        frame = pd.DataFrame(outcome)
        return type("Response", (), {"get_data_frames": lambda self: [frame]})()


def test_provider_formats_the_window_and_returns_plain_rows():
    endpoint = FakeEndpoint([log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 100, 90)])
    provider = NbaApiResultsProvider(endpoint=endpoint, sleep=lambda s: None)

    fetched = provider.fetch_player_game_logs("2026-27", date(2026, 10, 20), date(2026, 10, 22))

    assert fetched.api_calls == 1 and len(fetched.rows) == 4 and fetched.rows[0]["GAME_ID"] == "0022600001"
    assert endpoint.kwargs[0] == {
        "season_nullable": "2026-27",
        "date_from_nullable": "10/20/2026",
        "date_to_nullable": "10/22/2026",
        "timeout": 40,
    }


def test_provider_retries_twice_with_backoff_then_succeeds():
    sleeps = []
    endpoint = FakeEndpoint([TimeoutError("slow"), ConnectionError("reset"), []])
    provider = NbaApiResultsProvider(endpoint=endpoint, sleep=sleeps.append)

    fetched = provider.fetch_player_game_logs("2026-27", date(2026, 10, 20), date(2026, 10, 22))

    assert fetched.rows == [] and fetched.api_calls == 3
    assert sleeps == [2.0, 4.0]


def test_provider_raises_a_clear_error_after_the_last_retry():
    endpoint = FakeEndpoint([TimeoutError("a"), TimeoutError("b"), TimeoutError("c")])
    provider = NbaApiResultsProvider(endpoint=endpoint, sleep=lambda s: None)

    with pytest.raises(ResultsProviderError, match="failed after 3 attempt.*TimeoutError: c"):
        provider.fetch_player_game_logs("2026-27", date(2026, 10, 20), date(2026, 10, 22))


def test_provider_rejects_an_unexpected_payload():
    endpoint = FakeEndpoint([[{"SOMETHING": 1}]])
    provider = NbaApiResultsProvider(endpoint=endpoint, sleep=lambda s: None)

    with pytest.raises(ResultsProviderError, match="lacks column"):
        provider.fetch_player_game_logs("2026-27", date(2026, 10, 20), date(2026, 10, 22))


def test_elo_catch_up_ignores_game_types_elo_never_rates(db_session):
    from app.services.results_sync import count_final_games_without_ratings

    season = Season(season_label="2026-27", is_active=False)
    home = Team(abbreviation="HHH", full_name="Home Team", city="H", conference="East", division="Atlantic")
    away = Team(abbreviation="AAA", full_name="Away Team", city="A", conference="West", division="Pacific")
    db_session.add_all([season, home, away])
    db_session.commit()
    tip = datetime(2026, 10, 20, 23, 0, tzinfo=timezone.utc)
    for index, nba_id in enumerate(("0012600001", "0032600001", "0022600001")):  # preseason, all-star, regular
        db_session.add(Game(
            nba_game_id=nba_id, provider_event_id=f"ev{index}", season_id=season.id,
            home_team_id=home.id, away_team_id=away.id, commence_time=tip + timedelta(days=index),
            status="final", home_score=100, away_score=90,
        ))
    db_session.commit()

    # only the regular-season game is waiting for ratings
    assert count_final_games_without_ratings(db_session) == 1


# --- postponed game handling ----------------------------------------------------------------------------------

def test_merely_late_game_stays_scheduled(world):
    # Tipped off 10 hours ago: past the 3h grace, but well before the 48h postponed threshold
    game = add_game(world, "BOS", "LAC", NOW - timedelta(hours=10))
    provider = FakeProvider()

    summary = sync_results(world, provider, NOW)

    game = refreshed(world, game)
    assert game.status == "scheduled"
    assert summary.games_pending == 1
    assert summary.games_postponed == 0
    assert summary.games_finalized == 0
    assert summary.unmatched != []


def test_stale_game_without_result_becomes_postponed(world):
    # Tipped off 50 hours ago: past the 48h POSTPONED_AGE threshold, inside 14d lookback
    game = add_game(world, "BOS", "LAC", NOW - timedelta(hours=50))
    provider = FakeProvider()

    summary = sync_results(world, provider, NOW)

    game = refreshed(world, game)
    assert game.status == "postponed"
    assert summary.games_postponed == 1
    assert summary.did_work is True

    # Next call: the game is postponed, so it is no longer chased (pending is 0, 0 provider calls)
    provider_next = FakeProvider()
    summary_next = sync_results(world, provider_next, NOW)
    assert summary_next.games_pending == 0
    assert provider_next.calls == []


def test_rescheduled_game_returns_to_scheduled_and_is_chased_again(world):
    from app.services.odds_ingestion import OddsIngestionService

    past_tip = NOW - timedelta(hours=50)
    game = add_game(world, "BOS", "LAC", past_tip, status="postponed", event="resched-event")

    ingestion = OddsIngestionService(world)
    new_tip = NOW + timedelta(hours=24)
    upserted = ingestion.upsert_game("resched-event-BOS-LAC-" + past_tip.isoformat(), new_tip, "BOS", "LAC")

    assert upserted is not None
    assert upserted.id == game.id
    assert upserted.status == "scheduled"
    assert upserted.commence_time == new_tip

    # When time advances past the new tip-off + grace, it is in pending again
    future_now = new_tip + timedelta(hours=4)
    pending, _ = find_pending_games(world, future_now)
    assert any(g.id == game.id for g in pending)


def test_settlement_never_touches_postponed_game(world):
    from decimal import Decimal
    from app.models import (
        BetSide,
        BetStatus,
        MarketType,
        ModelPrediction,
        ModelVersion,
        OddsHistory,
        SimulatedBet,
        Sportsbook,
        StakingStrategy,
    )
    from app.services.settlement import settle_bets

    book = Sportsbook(key="draftkings", name="DraftKings", region="us", is_sharp=False)
    model = ModelVersion(name="test_model", version="1.0", params={})
    world.add_all([book, model])
    world.commit()

    game = add_game(world, "BOS", "LAC", NOW - timedelta(hours=50), status="postponed")
    quote = OddsHistory(
        game_id=game.id,
        sportsbook_id=book.id,
        market=MarketType.h2h,
        side=BetSide.home,
        price_american=-110,
        book_last_update=NOW - timedelta(hours=52),
        captured_at=NOW - timedelta(hours=52),
    )
    prediction = ModelPrediction(
        model_version_id=model.id,
        game_id=game.id,
        market=MarketType.h2h,
        side=BetSide.home,
        model_prob=Decimal("0.60000"),
    )
    world.add_all([quote, prediction])
    world.commit()

    bet = SimulatedBet(
        prediction_id=prediction.id,
        odds_taken_id=quote.id,
        strategy=StakingStrategy.flat,
        price_taken=Decimal("1.909"),
        stake_units=Decimal("1.0"),
        bankroll_before=Decimal("100.0"),
        ev_per_unit=Decimal("0.05"),
        status=BetStatus.pending,
        placed_at=NOW - timedelta(hours=52),
    )
    world.add(bet)
    world.commit()

    settled_summary = settle_bets(world, NOW)
    assert settled_summary.total_settled == 0

    world.refresh(bet)
    assert bet.status == BetStatus.pending


# --- preset nba_game_id & stored-logs backlog (defect 1) -----------------------------------------------------

def test_scheduled_game_with_preset_nba_game_id_and_stored_logs_finalizes(world):
    """Logs already stored from an earlier run while game is still scheduled with nba_game_id pre-set."""
    from app.services.results_sync import ingest_player_game_logs

    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    game.nba_game_id = "0022600414"  # e.g. pre-populated by scripts/log_lineups.py before tip-off
    world.add(game)
    ingest_player_game_logs(
        world,
        log_rows("0022600414", date(2026, 10, 21), "BOS", "LAC", 112, 104),
        world.new_season.id,
    )
    world.commit()

    provider = FakeProvider()
    summary = sync_results(world, provider, NOW)

    game = refreshed(world, game)
    assert (game.status, game.nba_game_id, game.home_score, game.away_score) == ("final", "0022600414", 112, 104)
    assert summary.games_finalized == 1
    assert summary.api_calls == 0 and provider.calls == []
    assert summary.rating_rows_added == 2

    # Idempotent on the next tick: no double Elo, no network, no work.
    again = sync_results(world, provider, NOW + timedelta(minutes=15))
    assert not again.did_work and again.games_finalized == 0 and again.rating_rows_added == 0
    assert provider.calls == []


def test_scheduled_game_with_preset_nba_game_id_finalizes_on_fresh_fetch(world):
    """A scheduled game with nba_game_id pre-set still finalizes when logs arrive from nba_api."""
    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    game.nba_game_id = "0022600500"
    world.add(game)
    world.commit()

    provider = FakeProvider(log_rows("0022600500", date(2026, 10, 21), "BOS", "LAC", 108, 99))
    summary = sync_results(world, provider, NOW)

    game = refreshed(world, game)
    assert (game.status, game.nba_game_id, game.home_score, game.away_score) == ("final", "0022600500", 108, 99)
    assert summary.games_finalized == 1 and summary.api_calls == 1


def test_backlog_of_postponed_and_old_games_with_stored_logs_finalizes_chronologically_and_idempotently(world):
    """Reproduces the 24-day backlog: postponed/stale/scheduled games with stored logs finalize in one run,
    Elo is applied chronologically without double-applying, bets settle once, genuine postponed stays postponed."""
    from decimal import Decimal
    from app.models import (
        BetSide,
        BetStatus,
        MarketType,
        ModelPrediction,
        OddsHistory,
        SimulatedBet,
        Sportsbook,
        StakingStrategy,
    )
    from app.services.results_sync import ingest_player_game_logs
    from app.services.settlement import settle_bets

    now = datetime(2026, 12, 22, 18, 0, tzinfo=timezone.utc)
    book = Sportsbook(key="pinnacle", name="Pinnacle", region="eu", is_sharp=True)
    model = ModelVersion(name="elo_538", version="1.1", role="champion", params={"sigma": 14.0})
    world.add_all([book, model])
    world.commit()

    def _add_bet(game, status=BetStatus.pending, profit=None):
        q = OddsHistory(
            game_id=game.id,
            sportsbook_id=book.id,
            market=MarketType.h2h,
            side=BetSide.home,
            price_american=100,
            book_last_update=game.commence_time - timedelta(hours=2),
            captured_at=game.commence_time - timedelta(hours=2),
        )
        p = ModelPrediction(
            model_version_id=model.id,
            game_id=game.id,
            market=MarketType.h2h,
            side=BetSide.home,
            model_prob=Decimal("0.60000"),
        )
        world.add_all([q, p])
        world.commit()
        b = SimulatedBet(
            prediction_id=p.id,
            odds_taken_id=q.id,
            strategy=StakingStrategy.flat,
            price_taken=Decimal("2.0000"),
            stake_units=Decimal("1.000"),
            bankroll_before=Decimal("100.000"),
            ev_per_unit=Decimal("0.05000"),
            status=status,
            profit_units=profit,
            placed_at=game.commence_time - timedelta(hours=2),
            settled_at=now - timedelta(days=9) if status != BetStatus.pending else None,
        )
        world.add(b)
        world.commit()
        return b

    # 1) 22 days old (older than 14d LOOKBACK), marked postponed, logs stored, NOT yet rated
    g_old = add_game(world, "BOS", "LAC", datetime(2026, 11, 30, 0, 30, tzinfo=timezone.utc), status="postponed", event="g1")
    g_old.nba_game_id = "0022600201"
    # 2) 10 days old, already final + rated + settled
    g_mid = add_game(world, "BOS", "NYK", datetime(2026, 12, 12, 0, 30, tzinfo=timezone.utc), status="final", event="g2")
    g_mid.nba_game_id = "0022600301"
    g_mid.home_score, g_mid.away_score = 115, 102
    # 3) 4 days old, marked postponed, logs stored AND already rated in an earlier tick
    g_post = add_game(world, "LAC", "LAL", datetime(2026, 12, 18, 3, 0, tzinfo=timezone.utc), status="postponed", event="g3")
    g_post.nba_game_id = "0022600351"
    # 4) 10 hours old, still scheduled, logs stored, NOT yet rated
    g_sched = add_game(world, "BOS", "LAL", datetime(2026, 12, 22, 1, 0, tzinfo=timezone.utc), status="scheduled", event="g4")
    g_sched.nba_game_id = "0022600414"
    # 5) Genuinely postponed (no logs in player_game_log)
    g_real_pp = add_game(world, "NYK", "LAL", datetime(2026, 12, 17, 0, 30, tzinfo=timezone.utc), status="postponed", event="g5")
    g_real_pp.nba_game_id = "0022600360"
    world.add_all([g_old, g_mid, g_post, g_sched, g_real_pp])
    world.commit()

    # Ingest g_mid and g_post first and rate them (so g_old predates the newest rated game).
    ingest_player_game_logs(
        world,
        log_rows("0022600301", date(2026, 12, 11), "BOS", "NYK", 115, 102)
        + log_rows("0022600351", date(2026, 12, 17), "LAC", "LAL", 98, 105),
        world.new_season.id,
    )
    world.commit()
    EloRatingService(world, model_version_id=model.id).update_new_games()

    # Now store logs for g_old and g_sched without rating them yet.
    ingest_player_game_logs(
        world,
        log_rows("0022600201", date(2026, 11, 29), "BOS", "LAC", 110, 100)
        + log_rows("0022600414", date(2026, 12, 21), "BOS", "LAL", 120, 112),
        world.new_season.id,
    )
    world.commit()

    bet_old = _add_bet(g_old)
    bet_mid = _add_bet(g_mid, status=BetStatus.won, profit=Decimal("1.000"))
    bet_sched = _add_bet(g_sched)

    provider = FakeProvider()
    summary = sync_results(world, provider, now)
    settled = settle_bets(world, now)

    assert provider.calls == []
    assert summary.games_finalized == 3
    assert summary.elo_rebuilt is True  # g_old predated the newest rated game -> chronological rebuild
    assert (refreshed(world, g_old).status, g_old.home_score, g_old.away_score) == ("final", 110, 100)
    assert (refreshed(world, g_post).status, g_post.home_score, g_post.away_score) == ("final", 98, 105)
    assert (refreshed(world, g_sched).status, g_sched.home_score, g_sched.away_score) == ("final", 120, 112)
    assert refreshed(world, g_real_pp).status == "postponed" and g_real_pp.home_score is None

    # Elo rows match a clean chronological full rebuild exactly, with no duplicates.
    actual_ratings = {
        (r.team_id, r.game_id): (r.rating_before, r.rating_after)
        for r in world.exec(select(TeamEloRating).where(TeamEloRating.model_version_id == model.id)).all()
    }
    assert len(actual_ratings) == 8  # 4 played games x 2 teams
    EloRatingService(world, model_version_id=model.id).rebuild_all()
    rebuilt_ratings = {
        (r.team_id, r.game_id): (r.rating_before, r.rating_after)
        for r in world.exec(select(TeamEloRating).where(TeamEloRating.model_version_id == model.id)).all()
    }
    assert actual_ratings.keys() == rebuilt_ratings.keys()
    for key, values in actual_ratings.items():
        assert values == pytest.approx(rebuilt_ratings[key])

    # Only the two pending bets settled; the already-settled bet was not touched.
    assert settled.total_settled == 2
    assert refreshed(world, bet_old).status == BetStatus.won
    assert refreshed(world, bet_sched).status == BetStatus.won
    assert refreshed(world, bet_mid).status == BetStatus.won

    # Second tick: completely idempotent.
    summary_2 = sync_results(world, provider, now + timedelta(minutes=15))
    settled_2 = settle_bets(world, now + timedelta(minutes=15))
    assert not summary_2.did_work and summary_2.games_finalized == 0 and summary_2.rating_rows_added == 0
    assert settled_2.total_settled == 0 and provider.calls == []


def test_scheduled_unlinked_game_with_stored_logs_finalizes_without_network(world):
    """Scheduled game without nba_game_id whose logs are already in player_game_log finalizes locally."""
    from app.services.results_sync import ingest_player_game_logs

    game = add_game(world, "BOS", "LAC", TIPOFF_1)
    ingest_player_game_logs(
        world,
        log_rows("0022600001", date(2026, 10, 21), "BOS", "LAC", 112, 104),
        world.new_season.id,
    )
    world.commit()

    provider = FakeProvider()
    summary = sync_results(world, provider, NOW)

    game = refreshed(world, game)
    assert (game.status, game.nba_game_id, game.home_score, game.away_score) == ("final", "0022600001", 112, 104)
    assert summary.games_finalized == 1 and provider.calls == []


def test_dry_run_reports_games_ready_from_stored_logs(world):
    """Dry run counts locally-finalizable games without claiming a network lookup."""
    from app.services.results_sync import ingest_player_game_logs

    game = add_game(world, "BOS", "LAC", NOW - timedelta(days=20), status="postponed")
    game.nba_game_id = "0022600101"
    world.add(game)
    ingest_player_game_logs(
        world,
        log_rows("0022600101", date(2026, 10, 3), "BOS", "LAC", 105, 97),
        world.new_season.id,
    )
    world.commit()

    summary = sync_results(world, None, NOW, dry_run=True)

    assert summary.games_ready_from_logs == 1
    assert summary.games_pending == 0
    assert refreshed(world, game).status == "postponed"


# --- verifier regressions: date tolerance, game types, neutral-site Elo catch-up ------------------------------

def test_replayed_postponed_game_never_finalizes_old_row_and_matches_new_row(world):
    """Probe 2: a postponed game with pre-set nba_game_id replayed weeks later under a new Odds API event
    must NOT finalize the stale Dec 1 row; the replay logs must match and finalize the new Dec 20 row."""
    g_old = add_game(
        world, "BOS", "LAC", datetime(2026, 12, 2, 0, 30, tzinfo=timezone.utc), status="postponed", event="old"
    )
    g_old.nba_game_id = "0022600300"
    g_new = add_game(
        world, "BOS", "LAC", datetime(2026, 12, 21, 0, 30, tzinfo=timezone.utc), status="scheduled", event="new"
    )
    world.add_all([g_old, g_new])
    world.commit()

    now = datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)
    replay_logs = log_rows("0022600300", date(2026, 12, 20), "BOS", "LAC", 115, 108)

    # Tick 1: fetches Dec 20 replay logs -> must finalize g_new, NOT g_old.
    s1 = sync_results(world, FakeProvider(replay_logs), now)
    g_old, g_new = refreshed(world, g_old), refreshed(world, g_new)
    assert s1.games_finalized == 1
    assert (g_new.status, g_new.nba_game_id, g_new.home_score, g_new.away_score) == ("final", "0022600300", 115, 108)
    assert (g_old.status, g_old.home_score, g_old.away_score, g_old.nba_game_id) == ("postponed", None, None, None)

    # Tick 2: stored logs exist -> must remain a no-op and leave g_old postponed.
    provider_2 = FakeProvider()
    s2 = sync_results(world, provider_2, now + timedelta(minutes=15))
    g_old, g_new = refreshed(world, g_old), refreshed(world, g_new)
    assert not s2.did_work and provider_2.calls == []
    assert (g_old.status, g_old.home_score, g_old.away_score) == ("postponed", None, None)
    assert g_new.status == "final"


def test_replayed_postponed_game_with_prestored_logs_matches_new_row_and_spares_old_row(world):
    """Same Probe 2 scenario when replay logs are already stored before the tick (stored-log path)."""
    from app.services.results_sync import ingest_player_game_logs

    g_old = add_game(
        world, "BOS", "LAC", datetime(2026, 12, 2, 0, 30, tzinfo=timezone.utc), status="postponed", event="old-stored"
    )
    g_old.nba_game_id = "0022600301"
    g_new = add_game(
        world, "BOS", "LAC", datetime(2026, 12, 21, 0, 30, tzinfo=timezone.utc), status="scheduled", event="new-stored"
    )
    world.add_all([g_old, g_new])
    ingest_player_game_logs(
        world,
        log_rows("0022600301", date(2026, 12, 20), "BOS", "LAC", 115, 108),
        world.new_season.id,
    )
    world.commit()

    now = datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)
    dry = sync_results(world, FakeProvider(), now, dry_run=True)
    assert dry.games_ready_from_logs == 1 and dry.games_pending == 0

    provider = FakeProvider()
    s1 = sync_results(world, provider, now)
    g_old, g_new = refreshed(world, g_old), refreshed(world, g_new)
    assert provider.calls == [] and s1.games_finalized == 1
    assert (g_new.status, g_new.nba_game_id, g_new.home_score, g_new.away_score) == ("final", "0022600301", 115, 108)
    assert (g_old.status, g_old.home_score, g_old.away_score, g_old.nba_game_id) == ("postponed", None, None, None)


def test_postponed_game_without_new_row_is_never_finalized_by_later_replay_logs(world):
    """Even if g_new does not exist yet, replay logs weeks later must never finalize the stale postponed row."""
    from app.services.results_sync import ingest_player_game_logs

    g_old = add_game(
        world, "BOS", "LAC", datetime(2026, 12, 2, 0, 30, tzinfo=timezone.utc), status="postponed", event="solo-old"
    )
    g_old.nba_game_id = "0022600302"
    world.add(g_old)
    ingest_player_game_logs(
        world,
        log_rows("0022600302", date(2026, 12, 20), "BOS", "LAC", 115, 108),
        world.new_season.id,
    )
    world.commit()

    now = datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)
    summary = sync_results(world, FakeProvider(), now)
    g_old = refreshed(world, g_old)
    assert summary.games_finalized == 0
    assert (g_old.status, g_old.home_score, g_old.away_score) == ("postponed", None, None)


def test_linked_match_results_enforces_date_tolerance(world):
    """match_results must reject a linked nba_game_id match outside MATCH_TOLERANCE_DAYS and let an unlinked
    game on the replay's date claim it instead."""
    g_old = add_game(
        world, "BOS", "LAC", datetime(2026, 12, 2, 0, 30, tzinfo=timezone.utc), status="scheduled", event="old-m"
    )
    g_old.nba_game_id = "0022600303"
    g_new = add_game(
        world, "BOS", "LAC", datetime(2026, 12, 21, 0, 30, tzinfo=timezone.utc), status="scheduled", event="new-m"
    )
    world.add_all([g_old, g_new])
    world.commit()

    ids = (world.teams["BOS"].id, world.teams["LAC"].id)
    replay = GameResult("0022600303", date(2026, 12, 20), {ids[0]: 115, ids[1]: 108})

    assert match_results([g_old], {replay.nba_game_id: replay}, taken=set()) == {}
    assert match_results([g_old, g_new], {replay.nba_game_id: replay}, taken=set()) == {g_new.id: replay}


def test_stored_logs_only_finalize_included_nba_game_types(world):
    """Stored logs finalize types 2, 4, 5, 6 (regular, playoffs, play-in, NBA Cup final) and leave
    preseason (001) and All-Star (003) rows unfinalized."""
    from app.services.results_sync import ingest_player_game_logs

    base_tip = datetime(2026, 10, 21, 23, 30, tzinfo=timezone.utc)
    cases = [
        ("0012600001", "postponed", True, False),   # preseason, linked -> excluded
        ("0032600001", "postponed", True, False),   # all-star, linked -> excluded
        ("0012600002", "scheduled", False, False),  # preseason, unlinked -> excluded
        ("0022600010", "postponed", True, True),    # regular season -> included
        ("0042600010", "postponed", True, True),    # playoffs -> included
        ("0052600010", "postponed", True, True),    # play-in -> included
        ("0062600010", "postponed", True, True),    # NBA Cup final -> included
    ]
    games = {}
    all_rows = []
    for idx, (nba_id, status, linked, _should_finalize) in enumerate(cases):
        tip = base_tip + timedelta(days=idx)
        g = add_game(world, "BOS", "LAC", tip, status=status, event=f"gt-{idx}")
        if linked:
            g.nba_game_id = nba_id
            world.add(g)
        games[nba_id] = g
        all_rows.extend(log_rows(nba_id, date(2026, 10, 21) + timedelta(days=idx), "BOS", "LAC", 110, 100))
    ingest_player_game_logs(world, all_rows, world.new_season.id)
    world.commit()

    now = base_tip + timedelta(days=len(cases) + 1)
    summary = sync_results(world, FakeProvider(), now)

    assert summary.games_finalized == 4
    for nba_id, orig_status, _linked, should_finalize in cases:
        g = refreshed(world, games[nba_id])
        if should_finalize:
            assert (g.status, g.home_score, g.away_score) == ("final", 110, 100)
        else:
            assert g.status != "final" and g.home_score is None


def test_neutral_site_two_away_row_game_does_not_loop_elo_catch_up(world, monkeypatch):
    """Neutral-site games where both teams carry ' @ ' matchups are skipped by EloRatingService.load_games;
    count_final_games_without_ratings must ignore them so subsequent ticks short-circuit cleanly."""
    from app.services.results_sync import count_final_games_without_ratings, ingest_player_game_logs

    game = add_game(world, "BOS", "LAC", TIPOFF_1, event="neutral-cup")
    game.nba_game_id = "0022600399"
    world.add(game)

    rows = log_rows("0022600399", date(2026, 10, 21), "BOS", "LAC", 115, 108)
    # Neutral-site format: both teams appear with ' @ ' (neither has ' vs. ').
    for row in rows:
        if row["TEAM_ABBREVIATION"] == "BOS":
            row["MATCHUP"] = "BOS @ LAC"
        else:
            row["MATCHUP"] = "LAC @ BOS"
    ingest_player_game_logs(world, rows, world.new_season.id)
    world.commit()

    # Tick 1: finalizes with accurate scores, Elo skips the two-away-row game.
    s1 = sync_results(world, FakeProvider(), NOW)
    game = refreshed(world, game)
    assert (game.status, game.home_score, game.away_score) == ("final", 115, 108)
    assert s1.games_finalized == 1 and s1.rating_rows_added == 0

    # Must NOT appear as needing Elo catch-up.
    assert count_final_games_without_ratings(world) == 0

    # Tick 2: short-circuits completely without invoking update_active_models.
    called = []
    monkeypatch.setattr(
        "app.services.results_sync.update_active_models",
        lambda *a, **k: called.append(True) or [],
    )
    provider_2 = FakeProvider()
    s2 = sync_results(world, provider_2, NOW + timedelta(minutes=15))
    assert s2.elo_catch_up_games == 0 and not s2.did_work
    assert provider_2.calls == [] and called == []



