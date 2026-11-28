"""NewsAPI provider, disabled because its Developer plan forbids production/internal use."""
import httpx

from app.services.news_providers.base import NewsItem, ProviderResult, make_item

NEWSAPI_EVERYTHING_URL = "https://newsapi.org/v2/everything"


def fetch_newsapi(api_key: str, enabled: bool, client: httpx.Client) -> ProviderResult:
    if not enabled:
        return ProviderResult("newsapi", "unavailable", reason="disabled")
    if not api_key:
        return ProviderResult("newsapi", "unavailable", reason="missing_api_key")
    try:
        response = client.get(
            NEWSAPI_EVERYTHING_URL,
            params={
                "q": "NBA",
                "language": "en",
                "pageSize": 20,
                "sortBy": "publishedAt",
                "apiKey": api_key,
            },
        )
        response.raise_for_status()
        items: list[NewsItem] = []
        for article in response.json().get("articles", []):
            if not isinstance(article, dict):
                continue
            source = article.get("source")
            source_name = source.get("name") if isinstance(source, dict) else source
            item = make_item(
                title=article.get("title"),
                url=article.get("url"),
                source=source_name or "NewsAPI",
                published_at=article.get("publishedAt"),
                provider="newsapi",
            )
            if item is not None:
                items.append(item)
        return ProviderResult("newsapi", "ok", items=items)
    except Exception as exc:  # The original exception/URL may contain the API key.
        return ProviderResult("newsapi", "error", reason=type(exc).__name__)
