"""GNews API provider. Credentials are accepted only through configuration."""
from typing import Sequence

import httpx

from app.services.news_providers.base import NewsItem, ProviderResult, make_item

GNEWS_SEARCH_URL = "https://gnews.io/api/v4/search"
DEFAULT_QUERIES = ("NBA", "NBA injury trade")


def fetch_gnews(
    api_key: str,
    client: httpx.Client,
    *,
    queries: Sequence[str] = DEFAULT_QUERIES,
    max_requests: int = 2,
) -> ProviderResult:
    """Fetch at most two English NBA search pages; never expose the key in errors."""
    if not api_key:
        return ProviderResult("gnews", "unavailable", reason="missing_api_key")
    items: list[NewsItem] = []
    errors = []
    request_count = max(0, min(int(max_requests), len(queries), 2))
    for query in queries[:request_count]:
        try:
            response = client.get(
                GNEWS_SEARCH_URL,
                params={"q": query, "lang": "en", "max": 10, "apikey": api_key},
            )
            response.raise_for_status()
            for article in response.json().get("articles", []):
                if not isinstance(article, dict):
                    continue
                source = article.get("source")
                source_name = source.get("name") if isinstance(source, dict) else source
                item = make_item(
                    title=article.get("title"),
                    url=article.get("url"),
                    source=source_name or "GNews",
                    published_at=article.get("publishedAt"),
                    provider="gnews",
                )
                if item is not None:
                    items.append(item)
        except Exception as exc:  # httpx exception strings include the credential-bearing URL.
            errors.append(type(exc).__name__)
    if errors and not items:
        return ProviderResult("gnews", "error", reason=errors[-1])
    return ProviderResult("gnews", "ok", items=items)
