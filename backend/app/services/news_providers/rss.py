"""RSS and Atom headlines parsed without adding a feed-parser dependency."""
from typing import Sequence
from urllib.parse import urlsplit

import httpx

try:
    from defusedxml import ElementTree as SafeElementTree
except ImportError:  # The standard library fallback refuses DTD/entity declarations below.
    import xml.etree.ElementTree as SafeElementTree

from app.services.news_providers.base import NewsItem, ProviderResult, clean_headline_url, make_item

MAX_FEED_BYTES = 2_000_000
FEED_TIMEOUT_SECONDS = 10.0


class FeedTooLargeError(ValueError):
    """The feed exceeded the bounded read limit."""


class UnsafeFeedError(ValueError):
    """The feed used a disallowed URL scheme, redirect or XML declaration."""


def _local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _children(element, name: str):
    return [child for child in list(element) if _local_name(child.tag) == name]


def _child_text(element, names: Sequence[str]) -> str:
    for name in names:
        for child in _children(element, name):
            if child.text and child.text.strip():
                return child.text.strip()
    return ""


def _channel_source(root, fallback: str) -> str:
    for child in list(root):
        if _local_name(child.tag) == "channel":
            title = _child_text(child, ("title",))
            if title:
                return title
    if _local_name(root.tag) == "feed":
        title = _child_text(root, ("title",))
        if title:
            return title
    return fallback


def _reject_unsafe_xml(content: bytes) -> None:
    """Block DTD/entity declarations, including common UTF-16/UTF-32 encodings."""
    variants = [content.decode("latin-1", errors="ignore").upper()]
    for encoding in ("utf-16-le", "utf-16-be", "utf-32-le", "utf-32-be"):
        try:
            variants.append(content.decode(encoding, errors="ignore").upper())
        except LookupError:  # pragma: no cover - encodings are built into Python
            continue
    for declaration in ("<!DOCTYPE", "<!ENTITY"):
        if any(declaration in variant for variant in variants):
            raise UnsafeFeedError("DTD and entity declarations are not allowed")


def parse_rss(content: bytes | str, source: str = "") -> list[NewsItem]:
    """Parse headline/title, link, source and date only from an untrusted feed."""
    if isinstance(content, str):
        content = content.encode("utf-8")
    if len(content) > MAX_FEED_BYTES:
        raise FeedTooLargeError("feed exceeds size limit")
    # Without defusedxml, ElementTree expands internal entities; reject declarations first.
    _reject_unsafe_xml(content)
    root = SafeElementTree.fromstring(content)
    fallback = source or urlsplit("").netloc
    channel_title = _channel_source(root, fallback)
    entries = [element for element in root.iter() if _local_name(element.tag) in {"item", "entry"}]
    items = []
    for entry in entries:
        links = _children(entry, "link")
        link = _child_text(entry, ("link",))
        if not link:
            for element in links:
                href = element.attrib.get("href", "")
                rel = element.attrib.get("rel", "alternate")
                if href and rel in {"alternate", ""}:
                    link = href
                    break
        entry_source = _child_text(entry, ("source",)) or channel_title or source or "RSS"
        item = make_item(
            title=_child_text(entry, ("title",)),
            url=link,
            source=entry_source,
            published_at=_child_text(entry, ("pubDate", "published", "updated", "date")),
            provider="rss",
        )
        if item is not None:
            items.append(item)
    return items


def fetch_rss(feed_urls: Sequence[str], client: httpx.Client) -> ProviderResult:
    """Stream bounded HTTP(S) feeds only; article bodies are never requested."""
    urls = [url.strip() for url in feed_urls if url.strip()]
    if not urls:
        return ProviderResult("rss", "unavailable", reason="no_feeds_configured")
    safe_urls = [url for url in urls if clean_headline_url(url)]
    if not safe_urls:
        return ProviderResult("rss", "unavailable", reason="no_safe_feeds_configured")

    items: list[NewsItem] = []
    errors = []
    headers = {
        "Accept": "application/rss+xml, application/atom+xml, application/xml",
        # Honest, generic client name (no personal contact details); polled every 2 h.
        "User-Agent": "ArchetypeNBA-personal-dashboard/1.0 (headline reader)",
    }
    for url in safe_urls:
        try:
            with client.stream("GET", url, headers=headers, timeout=FEED_TIMEOUT_SECONDS) as response:
                response.raise_for_status()
                if not clean_headline_url(str(response.url)):
                    raise UnsafeFeedError("redirect scheme is not allowed")
                content = bytearray()
                for chunk in response.iter_bytes():
                    content.extend(chunk)
                    if len(content) > MAX_FEED_BYTES:
                        raise FeedTooLargeError("feed exceeds size limit")
                items.extend(parse_rss(bytes(content), source=urlsplit(str(response.url)).netloc))
        except Exception as exc:  # Error text can contain a feed URL, so retain only its class.
            errors.append(type(exc).__name__)
    if errors and not items:
        return ProviderResult("rss", "error", reason=errors[-1])
    return ProviderResult("rss", "ok", items=items, reason="partial" if errors else None)
