from pathlib import Path
from typing import List
from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

# Ensure backend/.env overrides stale machine-level environment variables
for env_file in [
    Path(__file__).resolve().parent.parent / ".env",
    Path(__file__).resolve().parent.parent.parent / ".env",
]:
    if env_file.exists():
        load_dotenv(dotenv_path=env_file, override=True)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../.env", "backend/.env"), extra="ignore")

    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/nba_platform"
    REDIS_URL: str = "redis://localhost:6379/0"
    CORS_ORIGINS: List[str] = [
        "http://localhost:38920",
        "http://127.0.0.1:38920",
        "http://localhost:38921",
        "http://127.0.0.1:38921",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost:8001",
        "http://127.0.0.1:8001",
    ]
    DEBUG: bool = False
    ETL_BATCH_SIZE: int = 100

    # AI & Notifications
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.8-flash"
    GEMINI_FALLBACK_MODEL: str = "gemini-3.6-flash"
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_CHAT_ID: str = ""
    THE_ODDS_API_KEY: str = ""
    PROPS_SIMULATION_RUNS: int = 10000

    # Second odds feed: SportsGameOdds (free Amateur tier; disabled until owner sets key)
    SPORTSGAMEODDS_API_KEY: str = ""
    SPORTSGAMEODDS_BASE_URL: str = "https://api.sportsgameodds.com/v2"
    SPORTSGAMEODDS_MIN_REMAINING_OBJECTS: int = 100
    SGO_DAILY_OBJECT_BUDGET: int = 30
    SGO_CAPTURE_ENABLED: bool = True

    # OddsPapi free tier (timestamped Pinnacle price paths of finished games; D-70). Disabled unless enabled in .env.
    # Only listing endpoints are billed (historical odds and /v4/account are free, verified 2026-11-07); the budget
    # counts billed requests per UTC month in `oddspapi_request` and stays below the vendor's 250.
    ODDSPAPI_API_KEY: str = ""
    ODDSPAPI_BASE_URL: str = "https://api.oddspapi.io"
    ODDSPAPI_ENABLED: bool = False
    ODDSPAPI_MONTHLY_BUDGET: int = 200
    ODDSPAPI_MIN_REMAINING: int = 25  # vendor quota floor read from /v4/account; below it no billed call is made
    ODDSPAPI_BOOKMAKERS: str = "pinnacle"  # max 3; draftkings,fanduel multiply the payload ~10x (164 MB per game)
    ODDSPAPI_MAX_PATHS_PER_RUN: int = 20  # historical-odds calls per tick run (5 s cooldown each)
    ODDSPAPI_HISTORICAL_BILLABLE: bool = False  # set true if the vendor starts billing /v4/historical-odds

    # Low-frequency headline cache. API keys are read from env and are never written to the cache or logs.
    # Comma-separated RSS/Atom feeds whose publishers allow personal, non-commercial
    # headline readers (terms checked 2026-11-28: theguardian.com/help/feeds,
    # Yahoo ToS "RSS Feeds" section, rotowire.com/rss). Headline + link + source only.
    NEWS_RSS_FEEDS: str = (
        "https://www.theguardian.com/sport/nba/rss,"
        "https://sports.yahoo.com/nba/rss/,"
        "https://www.rotowire.com/rss/news.php?sport=NBA"
    )
    NEWS_CACHE_PATH: str = "~/ArchetypeNBA-data/cache/news.json"
    GNEWS_API_KEY: str = ""
    NEWSAPI_API_KEY: str = ""
    # NewsAPI Developer terms: "for development and testing in a development environment only" and
    # "cannot be used in a staging or production environment (including internally)". Keep disabled in production.
    NEWSAPI_ENABLED: bool = False

    # Daily active-player snapshots are JSON files outside git; no schema migration is needed.
    ROSTER_CACHE_DIR: str = "~/ArchetypeNBA-data/cache/rosters"

    # Official NBA Injury Report PDF automated download (disabled until owner clears NBA terms)
    INJURY_PDF_ENABLED: bool = False
    INJURY_MAX_DOWNLOADS_PER_DAY: int = 3
    INJURY_USER_AGENT: str = "ArchetypeNBA-research/1.0 (personal, low frequency)"

    # Model learning loop (app.services.model_evaluation / model_promotion). The defaults mirror the module
    # constants in model_evaluation; LEARNING_AUTOPROMOTE is the kill switch (off = evaluate and report only).
    LEARNING_MIN_GAMES: int = 150
    LEARNING_MIN_DAYS_LIVE: int = 14
    LEARNING_COOLDOWN_DAYS: int = 30
    LEARNING_AUTOPROMOTE: bool = True
    LEARNING_PROPOSAL_DAYS: int = 7
    LEARNING_MAX_CHALLENGERS: int = 3
    # Look budget: at most one decision-grade look per challenger every LOOK_INTERVAL_DAYS and MAX_LOOKS per pairing;
    # a challenger whose budget is spent without a promotion leaves once older than MAX_AGE_DAYS (with >= 300 games).
    LEARNING_LOOK_INTERVAL_DAYS: int = 7
    LEARNING_MAX_LOOKS: int = 12
    LEARNING_MAX_AGE_DAYS: int = 150

    # Candidate lab multiple-testing control (app.analytics.multiple_testing).
    # When True, a candidate must also pass the SPA multiple-testing gate (selection_pvalue_spa < 0.2)
    # on the selection window to be eligible for registration as a challenger. Default False (report only).
    LAB_MULTITEST_GATE: bool = False


settings = Settings()
