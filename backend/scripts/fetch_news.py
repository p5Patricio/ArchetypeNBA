#!/usr/bin/env python3
"""Refresh the local headline cache from configured low-frequency providers."""
import argparse
from pathlib import Path
import logging
import sys

backend_dir = Path(__file__).resolve().parents[1]
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from app.services.news import fetch_and_cache

logger = logging.getLogger("fetch_news")


def main() -> None:
    parser = argparse.ArgumentParser(description="Refresh the local NBA headline cache.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Parse arguments and exit without fetching providers or writing files.",
    )
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
    # Provider keys travel as query parameters; INFO request URLs must never be emitted.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    if args.dry_run:
        logger.info("Dry run: no provider was contacted and no cache was written.")
        return
    try:
        payload = fetch_and_cache()
    except Exception as exc:
        logger.error("News refresh failed: %s", type(exc).__name__)
        raise SystemExit(1) from None
    logger.info("News cache refreshed with %d deduplicated headlines.", len(payload["items"]))
    for name, provider in payload["providers"].items():
        logger.info("Provider %s: %s (%d headlines)", name, provider["status"], provider["count"])


if __name__ == "__main__":
    main()
