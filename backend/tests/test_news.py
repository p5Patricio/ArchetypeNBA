import json
from datetime import datetime, timezone

import httpx
import pytest

from app.services import news
from app.services.news_providers import gnews, newsapi, rss
from app.services.news_providers.base import NewsItem, clean_headline_url, strip_html_text

RSS_FIXTURE = b"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Example NBA</title>
  <item><title>Celtics guard listed as doubtful with injury</title><link>https://example.com/injury</link><pubDate>Sat, 28 Nov 2026 10:00:00 GMT</pubDate></item>
  <item><title>Star forward traded before Lakers game</title><link>https://example.com/trade</link><pubDate>Sat, 28 Nov 2026 11:00:00 GMT</pubDate></item>
</channel></rss>"""


def test_rss_parsing_deduplication_and_keyword_tags():
    items = rss.parse_rss(RSS_FIXTURE)

    assert len(items) == 2
    assert items[0].source == "Example NBA"
    assert items[0].published_at == datetime(2026, 11, 28, 10, 0, tzinfo=timezone.utc)
    assert items[0].tags == ["injury"]
    assert items[1].tags == ["trade", "game"]

    duplicate = NewsItem(
        title="  Celtics guard listed as doubtful with injury ",
        url="https://example.com/injury?utm_source=feed",
        source="Another source",
        published_at=None,
        provider="gnews",
        tags=["injury"],
    )
    assert len(news.dedupe_news([*items, duplicate])) == 2
    assert all(hasattr(item, "tags") for item in items)
    assert not any(hasattr(item, "body") for item in items)


def test_newsapi_disabled_by_default_without_network():
    def forbidden(*args, **kwargs):
        raise AssertionError("network must not be called")

    result = newsapi.fetch_newsapi("secret", False, forbidden)

    assert result.status == "unavailable"
    assert result.reason == "disabled"
    assert result.items == []


def test_gnews_missing_key_is_unavailable_without_network():
    def forbidden(*args, **kwargs):
        raise AssertionError("network must not be called")

    result = gnews.fetch_gnews("", forbidden)

    assert result.status == "unavailable"
    assert result.reason == "missing_api_key"
    assert result.items == []


def test_provider_json_parsing_and_cache_round_trip(tmp_path):
    def handler(request):
        return httpx.Response(
            200,
            json={
                "articles": [
                    {
                        "title": "NBA team signs free agent",
                        "url": "https://example.com/signing",
                        "source": {"name": "Example"},
                        "publishedAt": "2026-11-28T12:00:00Z",
                    }
                ]
            },
        )

    client = httpx.Client(transport=httpx.MockTransport(handler))
    result = gnews.fetch_gnews("not-returned", client, max_requests=1)
    assert result.items[0].tags == ["trade"]

    cache_path = tmp_path / "news.json"
    payload = news.write_news_cache(cache_path, result.items, {"gnews": result})
    restored = news.read_news_cache(cache_path)

    assert restored == payload
    assert restored["items"][0]["title"] == "NBA team signs free agent"
    assert "not-returned" not in json.dumps(restored)
    assert "body" not in restored["items"][0]


def test_rss_titles_are_plain_text_without_html():
    feed = b"""<rss><channel><item>
      <title><![CDATA[<script>alert(1)</script><b>Celtics</b> &amp; Warriors]]></title>
      <link>https://example.com/plain</link>
    </item></channel></rss>"""

    items = rss.parse_rss(feed)

    assert items[0].title == "Celtics & Warriors"
    assert "<" not in items[0].title
    assert strip_html_text("<b>Star</b> &amp; role") == "Star & role"


@pytest.mark.parametrize(
    "payload",
    [
        b'<!DOCTYPE rss [<!ENTITY x "boom">]><rss><channel><item><title>&x;</title></item></channel></rss>',
        '<?xml version="1.0" encoding="UTF-16"?><!DOCTYPE rss [<!ENTITY x "boom">]><rss/>'.encode(
            "utf-16"
        ),
        b'<rss><!ENTITY x "boom"><channel/></rss>',
    ],
)
def test_rss_refuses_dtd_and_entity_declarations(payload):
    with pytest.raises(rss.UnsafeFeedError):
        rss.parse_rss(payload)


def test_rss_refuses_oversized_feeds_before_parsing(monkeypatch):
    monkeypatch.setattr(rss, "MAX_FEED_BYTES", 64)

    with pytest.raises(rss.FeedTooLargeError):
        rss.parse_rss(b"<rss>" + b"x" * 100 + b"</rss>")

    def handler(request):
        return httpx.Response(200, content=b"<rss>" + b"x" * 100 + b"</rss>")

    client = httpx.Client(transport=httpx.MockTransport(handler))
    result = rss.fetch_rss(["https://example.com/feed"], client)

    assert result.status == "error"
    assert result.reason == "FeedTooLargeError"


def test_rss_fetch_only_uses_http_urls_with_a_bounded_timeout(monkeypatch):
    def forbidden(*args, **kwargs):
        raise AssertionError("network must not be called")

    result = rss.fetch_rss(["file:///etc/passwd", "http://user:pass@example.com/feed"], forbidden)
    assert result.status == "unavailable"
    assert result.reason == "no_safe_feeds_configured"
    assert clean_headline_url("https://example.com/feed") == "https://example.com/feed"
    assert clean_headline_url("javascript:alert(1)") is None
    assert clean_headline_url("https://user:pass@example.com/feed") is None

    seen = {}

    def handler(request):
        return httpx.Response(200, content=RSS_FIXTURE)

    client = httpx.Client(transport=httpx.MockTransport(handler))
    original_stream = client.stream

    def stream(*args, **kwargs):
        seen.update(kwargs)
        return original_stream(*args, **kwargs)

    monkeypatch.setattr(client, "stream", stream)

    result = rss.fetch_rss(["https://example.com/feed"], client)

    assert result.status == "ok"
    assert len(result.items) == 2
    assert 0 < seen["timeout"] <= rss.FEED_TIMEOUT_SECONDS
