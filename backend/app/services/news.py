"""Fetch, deduplicate and read headline-only news from a local JSON cache."""
from datetime import datetime, timezone
import json
import logging
from pathlib import Path
from typing import Iterable, Optional

import httpx

from app.config import settings
from app.services.news_providers.base import NewsItem, ProviderResult, normalized_title, normalized_url
from app.services.news_providers.gnews import fetch_gnews
from app.services.news_providers.newsapi import fetch_newsapi
from app.services.news_providers.rss import fetch_rss

logger = logging.getLogger(__name__)


def _cache_path(path: Optional[str | Path] = None) -> Path:
    return Path(path or settings.NEWS_CACHE_PATH).expanduser()


def dedupe_news(items: Iterable[NewsItem]) -> list[NewsItem]:
    """Deduplicate by normalized headline or URL, keeping the first provider's item."""
    seen_titles = set()
    seen_urls = set()
    result = []
    for item in items:
        title_key = normalized_title(item.title)
        url_key = normalized_url(item.url)
        if not title_key or title_key in seen_titles or url_key in seen_urls:
            continue
        seen_titles.add(title_key)
        seen_urls.add(url_key)
        result.append(item)
    minimum = datetime.min.replace(tzinfo=timezone.utc)
    return sorted(result, key=lambda item: item.published_at or minimum, reverse=True)


def write_news_cache(
    path: str | Path,
    items: Iterable[NewsItem],
    providers: dict[str, ProviderResult],
    *,
    now: Optional[datetime] = None,
) -> dict:
    """Atomically write safe headline metadata; provider credentials are never serialized."""
    destination = Path(path).expanduser()
    deduped = dedupe_news(items)
    payload = {
        "fetched_at": (now or datetime.now(timezone.utc)).isoformat(),
        "items": [item.as_dict() for item in deduped],
        "providers": {
            name: {"status": result.status, "reason": result.reason, "count": len(result.items)}
            for name, result in providers.items()
        },
    }
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_name(destination.name + ".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(destination)
    return payload


def read_news_cache(path: Optional[str | Path] = None) -> dict:
    """Read only validated cache fields, ignoring any unexpected legacy payload fields."""
    source = _cache_path(path)
    raw = json.loads(source.read_text(encoding="utf-8"))
    raw_items = raw.get("items")
    if not isinstance(raw_items, list):
        raise ValueError("news cache items must be a list")
    items = []
    for entry in raw_items:
        if not isinstance(entry, dict):
            continue
        items.append(
            {
                "title": entry.get("title"),
                "url": entry.get("url"),
                "source": entry.get("source"),
                "published_at": entry.get("published_at"),
                "provider": entry.get("provider"),
                "tags": entry.get("tags") if isinstance(entry.get("tags"), list) else [],
            }
        )
    return {
        "fetched_at": raw.get("fetched_at"),
        "items": items,
        "providers": raw.get("providers") if isinstance(raw.get("providers"), dict) else {},
    }


def fetch_and_cache(
    *,
    cache_path: Optional[str | Path] = None,
    client: Optional[httpx.Client] = None,
) -> dict:
    """Run every configured provider and persist the combined cache without logging secrets."""
    owns_client = client is None
    http_client = client or httpx.Client(
        timeout=httpx.Timeout(15.0, connect=5.0), follow_redirects=True
    )
    try:
        feeds = [feed.strip() for feed in settings.NEWS_RSS_FEEDS.split(",") if feed.strip()]
        results = {
            "rss": fetch_rss(feeds, http_client),
            "gnews": fetch_gnews(settings.GNEWS_API_KEY, http_client),
            "newsapi": fetch_newsapi(settings.NEWSAPI_API_KEY, settings.NEWSAPI_ENABLED, http_client),
        }
        items = [item for result in results.values() for item in result.items]
        return write_news_cache(_cache_path(cache_path), items, results)
    finally:
        if owns_client:
            http_client.close()
