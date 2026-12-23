"""Telegram delivery with a credential-safe, cross-process status cache."""
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import json
import logging
import os
from pathlib import Path
import threading
import time
from typing import Callable, Iterator, Optional

import httpx

# httpx INFO logs include the full request URL, which contains the bot token.
logging.getLogger("httpx").setLevel(logging.WARNING)

try:
    import fcntl
except ImportError:  # Windows
    fcntl = None  # type: ignore[assignment]
    import msvcrt

from app.config import settings

logger = logging.getLogger(__name__)


LOCK_TIMEOUT_SECONDS = 10.0


def _lock_file(handle: int) -> None:
    """Exclusive lock between processes; raises OSError when it cannot be taken."""
    if fcntl is not None:
        fcntl.flock(handle, fcntl.LOCK_EX)
        return
    deadline = time.monotonic() + LOCK_TIMEOUT_SECONDS
    while True:
        try:
            msvcrt.locking(handle, msvcrt.LK_NBLCK, 1)
            return
        except OSError:
            if time.monotonic() >= deadline:
                raise
            time.sleep(0.05)


def _unlock_file(handle: int) -> None:
    if fcntl is not None:
        fcntl.flock(handle, fcntl.LOCK_UN)
    else:
        os.lseek(handle, 0, os.SEEK_SET)
        msvcrt.locking(handle, msvcrt.LK_UNLCK, 1)


def _parse_iso_epoch(value: object) -> Optional[float]:
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return datetime.fromisoformat(value.strip()).timestamp()
    except (ValueError, OverflowError):
        return None


class TelegramService:
    """Dispatch reports and expose credential-safe delivery/reachability status."""

    TELEGRAM_API_BASE = "https://api.telegram.org/bot"
    REACHABILITY_TTL_SECONDS = 600.0

    def __init__(
        self,
        bot_token: Optional[str] = None,
        chat_id: Optional[str] = None,
        *,
        status_path: Optional[str | Path] = None,
        clock: Optional[Callable[[], float]] = None,
    ):
        self.bot_token = bot_token if bot_token is not None else settings.TELEGRAM_BOT_TOKEN
        self.chat_id = chat_id if chat_id is not None else settings.TELEGRAM_CHAT_ID
        self.status_path = (
            Path(status_path)
            if status_path is not None
            else Path(__file__).resolve().parents[3] / "logs" / "telegram_status.json"
        )
        self._clock = clock or time.time
        self._status_lock = threading.Lock()

    @property
    def is_configured(self) -> bool:
        return bool(
            self.bot_token
            and self.chat_id
            and "your_" not in self.bot_token
            and "your_" not in self.chat_id
        )

    @property
    def _config_fingerprint(self) -> str:
        """Identify a credential set without writing either credential to disk."""
        payload = f"{self.bot_token}\n{self.chat_id}".encode("utf-8")
        return hashlib.sha256(payload).hexdigest()[:16]

    @contextmanager
    def _status_transaction(self) -> Iterator[None]:
        """Serialize status read-modify-write across threads and local processes."""
        with self._status_lock:
            handle: Optional[int] = None
            lock_path = self.status_path.with_name(self.status_path.name + ".lock")
            try:
                self.status_path.parent.mkdir(parents=True, exist_ok=True)
                handle = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o600)
                _lock_file(handle)
            except OSError:
                if handle is not None:
                    os.close(handle)
                handle = None
            try:
                yield
            finally:
                if handle is not None:
                    try:
                        _unlock_file(handle)
                    finally:
                        os.close(handle)

    def _read_status(self) -> dict:
        try:
            payload = json.loads(self.status_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        return payload if isinstance(payload, dict) else {}

    def _write_status(self, payload: dict) -> None:
        """Write atomically with owner-only permissions; never store message text or credentials."""
        temporary = self.status_path.with_name(f"{self.status_path.name}.{os.getpid()}.tmp")
        descriptor: Optional[int] = None
        try:
            self.status_path.parent.mkdir(parents=True, exist_ok=True)
            descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
                descriptor = None
                json.dump(payload, handle, indent=2)
                handle.write("\n")
            os.replace(temporary, self.status_path)
        except OSError as exc:
            logger.warning("TelegramService: Could not record status: %s", type(exc).__name__)
        finally:
            if descriptor is not None:
                os.close(descriptor)
            try:
                temporary.unlink(missing_ok=True)
            except OSError:
                pass

    def _record_attempt(self, ok: bool, error_class: Optional[str]) -> None:
        """Persist metadata only: no message text, token, chat id, URL or exception payload."""
        with self._status_transaction():
            payload = self._read_status()
            attempted_at = datetime.now(timezone.utc).isoformat()
            payload.update(
                {
                    "last_attempt_at": attempted_at,
                    "ok": bool(ok),
                    "last_sent_at": attempted_at if ok else payload.get("last_sent_at"),
                    "last_error": None if ok else (error_class or "send_failed"),
                }
            )
            self._write_status(payload)

    def _check_reachability(self) -> tuple[bool, Optional[str]]:
        if not self.is_configured:
            return False, None
        now = self._clock()
        fingerprint = self._config_fingerprint
        with self._status_transaction():
            payload = self._read_status()
            if payload.get("config_fingerprint") == fingerprint:
                # The lease prevents concurrent processes from repeating getMe while one is running.
                last_check = _parse_iso_epoch(payload.get("reachability_check_started_at")) or _parse_iso_epoch(
                    payload.get("reachability_checked_at")
                )
                if last_check is not None and 0 <= now - last_check < self.REACHABILITY_TTL_SECONDS:
                    return bool(payload.get("reachable")), payload.get("reachability_error")
            payload.update(
                {
                    "config_fingerprint": fingerprint,
                    "reachability_check_started_at": datetime.fromtimestamp(now, timezone.utc).isoformat(),
                }
            )
            self._write_status(payload)

        reachable = False
        error_class: Optional[str] = None
        url = f"{self.TELEGRAM_API_BASE}{self.bot_token}/getMe"
        try:
            with httpx.Client(timeout=5.0) as client:
                response = client.get(url)
                response.raise_for_status()
                reachable = bool(response.json().get("ok"))
                if not reachable:
                    error_class = "TelegramAPIError"
        except Exception as exc:
            # The URL embedded in an httpx error contains the token; class only is safe.
            error_class = type(exc).__name__
            logger.warning("TelegramService: getMe failed: %s", error_class)

        with self._status_transaction():
            payload = self._read_status()
            payload.update(
                {
                    "reachable": reachable,
                    "reachability_error": error_class,
                    "reachability_checked_at": datetime.fromtimestamp(now, timezone.utc).isoformat(),
                    "reachability_check_started_at": None,
                }
            )
            self._write_status(payload)
        return reachable, error_class

    def get_status(self) -> dict:
        """Return send history and a getMe result cached across processes for ten minutes."""
        if not self.is_configured:
            # A stale file from a previous configuration must not be shown as current status.
            return {
                "configured": False,
                "last_attempt_at": None,
                "last_sent_at": None,
                "last_error": None,
                "last_ok": None,
                "reachable": False,
                "reachability_error": None,
                "reachability_checked_at": None,
            }
        reachable, reachability_error = self._check_reachability()
        with self._status_transaction():
            attempt = self._read_status()
            return {
                "configured": True,
                "last_attempt_at": attempt.get("last_attempt_at"),
                "last_sent_at": attempt.get("last_sent_at"),
                "last_error": attempt.get("last_error"),
                "last_ok": attempt.get("ok"),
                "reachable": reachable,
                "reachability_error": reachability_error,
                "reachability_checked_at": attempt.get("reachability_checked_at"),
            }

    def _split_message(self, text: str, max_length: int = 4000) -> list[str]:
        """Splits text into chunks under Telegram's 4096 character limit."""
        if len(text) <= max_length:
            return [text]

        chunks = []
        lines = text.split("\n")
        current_chunk = []
        current_len = 0

        for line in lines:
            if current_len + len(line) + 1 > max_length:
                chunks.append("\n".join(current_chunk))
                current_chunk = [line]
                current_len = len(line) + 1
            else:
                current_chunk.append(line)
                current_len += len(line) + 1

        if current_chunk:
            chunks.append("\n".join(current_chunk))

        return chunks

    def send_message_sync(self, text: str, parse_mode: str = "Markdown") -> bool:
        """Synchronously send a message and record a credential-safe attempt result."""
        if not self.is_configured:
            logger.warning("TelegramService: Bot token or Chat ID not configured. Message skipped.")
            return False

        url = f"{self.TELEGRAM_API_BASE}{self.bot_token}/sendMessage"
        chunks = self._split_message(text)
        success = True
        attempt_error = None

        try:
            with httpx.Client(timeout=15.0) as client:
                for chunk in chunks:
                    try:
                        payload = {
                            "chat_id": self.chat_id,
                            "text": chunk,
                            "parse_mode": parse_mode,
                            "disable_web_page_preview": True,
                        }
                        response = client.post(url, json=payload)
                        response.raise_for_status()
                    except Exception as exc:
                        attempt_error = type(exc).__name__
                        logger.error("TelegramService: Failed to send message chunk: %s", attempt_error)
                        try:
                            payload["parse_mode"] = None
                            fallback = client.post(url, json=payload)
                            fallback.raise_for_status()
                        except Exception as fallback_exc:
                            success = False
                            attempt_error = type(fallback_exc).__name__
        except Exception as exc:
            success = False
            attempt_error = type(exc).__name__
            logger.error("TelegramService: Sync send failed: %s", attempt_error)
        finally:
            self._record_attempt(success, attempt_error)

        return success

    def send_plain_text_sync(self, text: str) -> bool:
        """Synchronously send a plain-text message without Markdown parsing."""
        return self.send_message_sync(text, parse_mode=None)

    async def send_message_async(self, text: str, parse_mode: str = "Markdown") -> bool:
        """Asynchronously send a message and record a credential-safe attempt result."""
        if not self.is_configured:
            logger.warning("TelegramService: Bot token or Chat ID not configured. Message skipped.")
            return False

        url = f"{self.TELEGRAM_API_BASE}{self.bot_token}/sendMessage"
        chunks = self._split_message(text)
        success = True
        attempt_error = None

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                for chunk in chunks:
                    payload = {
                        "chat_id": self.chat_id,
                        "text": chunk,
                        "parse_mode": parse_mode,
                        "disable_web_page_preview": True,
                    }
                    try:
                        response = await client.post(url, json=payload)
                        response.raise_for_status()
                    except Exception as exc:
                        attempt_error = type(exc).__name__
                        logger.error("TelegramService: Async send error: %s", attempt_error)
                        try:
                            payload["parse_mode"] = None
                            fallback = await client.post(url, json=payload)
                            fallback.raise_for_status()
                        except Exception as fallback_exc:
                            success = False
                            attempt_error = type(fallback_exc).__name__
        except Exception as exc:
            success = False
            attempt_error = type(exc).__name__
            logger.error("TelegramService: Async send failed: %s", attempt_error)
        finally:
            self._record_attempt(success, attempt_error)

        return success
