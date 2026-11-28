"""Shared, provider-agnostic news types and normalization helpers."""
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import html
import re
from typing import Optional
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

_TAG_RE = re.compile(r"<[^>]*>")
_SCRIPT_RE = re.compile(r"(?is)<(script|style)\b[^>]*>.*?</\1\s*>")


@dataclass
class NewsItem:
    """A headline only. Article bodies are deliberately never fetched or stored."""

    title: str
    url: str
    source: str
    published_at: Optional[datetime]
    provider: str
    tags: list[str] = field(default_factory=list)

    def as_dict(self) -> dict:
        return {
            "title": self.title,
            "url": self.url,
            "source": self.source,
            "published_at": self.published_at.isoformat() if self.published_at else None,
            "provider": self.provider,
            "tags": list(self.tags),
        }


@dataclass
class ProviderResult:
    provider: str
    status: str
    items: list[NewsItem] = field(default_factory=list)
    reason: Optional[str] = None


def parse_news_datetime(value: object) -> Optional[datetime]:
    """Parse an RFC 2822 or ISO timestamp, preserving a missing value as None."""
    if not isinstance(value, str) or not value.strip():
        return None
    text = value.strip()
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        try:
            parsed = parsedate_to_datetime(text)
        except (TypeError, ValueError, OverflowError):
            return None
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def classify_tags(title: str) -> list[str]:
    """Apply the deliberately small, explainable headline keyword classifier."""
    text = title.casefold()
    tags = []
    if re.search(r"\b(injury|injuries|injured|doubtful|questionable)\b", text):
        tags.append("injury")
    if re.search(r"\b(trade|traded|waived|signs|released)\b", text):
        tags.append("trade")
    if re.search(r"\b(games?|vs\.?|wins?|loss(?:es)?|lost|scores?)\b", text):
        tags.append("game")
    return tags


def clean_headline_url(value: object) -> Optional[str]:
    """Allow only browser-safe HTTP(S) links from untrusted provider payloads."""
    if not isinstance(value, str):
        return None
    url = value.strip()
    try:
        parts = urlsplit(url)
    except ValueError:
        return None
    if parts.scheme.lower() not in {"http", "https"} or not parts.netloc:
        return None
    if parts.username or parts.password:
        return None
    return url


def strip_html_text(value: object, limit: int = 500) -> str:
    """Reduce untrusted provider text to plain, single-line text."""
    if not isinstance(value, str):
        return ""
    text = html.unescape(value)
    text = _SCRIPT_RE.sub(" ", text)
    text = _TAG_RE.sub(" ", text)
    return " ".join(text.split())[:limit]


def normalized_title(value: str) -> str:
    return " ".join(re.sub(r"[^a-z0-9]+", " ", value.casefold()).split())


def normalized_url(value: str) -> str:
    parts = urlsplit(value.strip())
    query = [
        (key, item)
        for key, item in parse_qsl(parts.query, keep_blank_values=True)
        if not key.casefold().startswith("utm_") and key.casefold() not in {"fbclid", "gclid"}
    ]
    path = parts.path.rstrip("/") or "/"
    return urlunsplit(
        (parts.scheme.casefold(), parts.netloc.casefold(), path, urlencode(query), "")
    )


def make_item(
    *,
    title: object,
    url: object,
    source: object,
    published_at: object,
    provider: str,
) -> Optional[NewsItem]:
    """Validate and normalize one provider payload item without inventing fields."""
    if not isinstance(title, str) or not title.strip():
        return None
    clean_url = clean_headline_url(url)
    if clean_url is None:
        return None
    clean_title = strip_html_text(title)
    if not clean_title:
        return None
    published = published_at if isinstance(published_at, datetime) else parse_news_datetime(published_at)
    return NewsItem(
        title=clean_title,
        url=clean_url,
        source=strip_html_text(source, 120) or provider,
        published_at=published,
        provider=provider,
        tags=classify_tags(clean_title),
    )
