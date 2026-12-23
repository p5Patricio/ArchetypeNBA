import json
import logging
import multiprocessing
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

import httpx
import pytest

try:
    import fcntl
except ImportError:  # pragma: no cover - platform dependent
    fcntl = None  # type: ignore[assignment]

from app.services.telegram_service import TelegramService

TOKEN = "secret-token-value"
CHAT = "chat-12345"


class _Response:
    def __init__(self, *, ok: bool = True):
        self._ok = ok

    def raise_for_status(self):
        return None

    def json(self):
        return {"ok": self._ok}


def _make_fake_client(calls, *, fail_get=False, fail_post=False):
    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url):
            calls.append(url)
            if fail_get:
                raise httpx.ConnectError(f"failed for {url}")
            return httpx.Response(200, json={"ok": True}, request=httpx.Request("GET", url))

        def post(self, url, json):
            calls.append(url)
            if fail_post:
                raise httpx.ConnectError(f"failed for {url}")
            return _Response()

    return FakeClient


def _assert_owner_only(path):
    if os.name == "posix":  # Windows has no mode bits; the file inherits the user profile ACL
        assert os.stat(path).st_mode & 0o077 == 0


def _record_attempts(path, count):
    service = TelegramService(TOKEN, CHAT, status_path=path)
    for _ in range(count):
        service._record_attempt(True, None)


def test_telegram_status_has_no_token_and_caches_getme(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr("app.services.telegram_service.httpx.Client", _make_fake_client(calls))
    service = TelegramService(TOKEN, CHAT, status_path=tmp_path / "telegram.json")

    first = service.get_status()
    second = service.get_status()

    assert first == second
    assert first["configured"] is True
    assert first["reachable"] is True
    assert len(calls) == 1
    assert TOKEN not in json.dumps(first)
    assert CHAT not in json.dumps(first)


def test_successful_send_records_attempt_without_message_or_token(tmp_path, monkeypatch):
    calls = []
    status_path = tmp_path / "telegram.json"
    monkeypatch.setattr("app.services.telegram_service.httpx.Client", _make_fake_client(calls))
    service = TelegramService(TOKEN, CHAT, status_path=status_path)

    assert service.send_message_sync("private message body") is True
    stored = json.loads(status_path.read_text(encoding="utf-8"))
    status = service.get_status()

    assert stored["ok"] is True
    assert stored["last_sent_at"]
    assert stored["last_error"] is None
    serialized = json.dumps(stored) + json.dumps(status)
    assert TOKEN not in serialized
    assert CHAT not in serialized
    assert "private message body" not in serialized
    _assert_owner_only(status_path)


def test_failed_getme_returns_error_class_without_leaking_token(tmp_path, monkeypatch, caplog):
    calls = []
    monkeypatch.setattr(
        "app.services.telegram_service.httpx.Client", _make_fake_client(calls, fail_get=True)
    )
    service = TelegramService(TOKEN, CHAT, status_path=tmp_path / "telegram.json")

    status = service.get_status()

    assert status["reachable"] is False
    assert status["reachability_error"] == "ConnectError"
    assert TOKEN not in json.dumps(status)
    assert TOKEN not in caplog.text
    assert "ConnectError" in caplog.text


def test_failed_send_logs_only_the_error_class(tmp_path, monkeypatch, caplog):
    calls = []
    monkeypatch.setattr(
        "app.services.telegram_service.httpx.Client", _make_fake_client(calls, fail_post=True)
    )
    service = TelegramService(TOKEN, CHAT, status_path=tmp_path / "telegram.json")

    with caplog.at_level(logging.ERROR):
        assert service.send_message_sync("private body") is False

    assert TOKEN not in caplog.text
    assert CHAT not in caplog.text
    assert "ConnectError" in caplog.text
    assert logging.getLogger("httpx").level >= logging.WARNING


def test_unconfigured_service_does_not_call_getme_or_expose_stale_status(tmp_path, monkeypatch):
    path = tmp_path / "telegram.json"
    path.write_text(
        json.dumps({"last_sent_at": "old", "reachable": True, "token": TOKEN}), encoding="utf-8"
    )

    def forbidden(*args, **kwargs):
        raise AssertionError("network must not be called")

    monkeypatch.setattr("app.services.telegram_service.httpx.Client", forbidden)
    status = TelegramService("", "", status_path=path).get_status()

    assert status == {
        "configured": False,
        "last_attempt_at": None,
        "last_sent_at": None,
        "last_error": None,
        "last_ok": None,
        "reachable": False,
        "reachability_error": None,
        "reachability_checked_at": None,
    }
    assert TOKEN not in json.dumps(status)


def test_reachability_cache_is_shared_between_instances_and_expires(tmp_path, monkeypatch):
    calls = []
    now = [1_000_000.0]
    monkeypatch.setattr("app.services.telegram_service.httpx.Client", _make_fake_client(calls))
    path = tmp_path / "telegram.json"

    first = TelegramService(TOKEN, CHAT, status_path=path, clock=lambda: now[0]).get_status()
    second = TelegramService(TOKEN, CHAT, status_path=path, clock=lambda: now[0]).get_status()

    assert first["reachable"] is True
    assert second["reachable"] is True
    assert len(calls) == 1

    now[0] += 601
    third = TelegramService(TOKEN, CHAT, status_path=path, clock=lambda: now[0]).get_status()
    assert third["reachable"] is True
    assert len(calls) == 2

    stored = path.read_text(encoding="utf-8")
    assert TOKEN not in stored
    assert CHAT not in stored


def test_concurrent_status_writes_keep_the_file_valid(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr("app.services.telegram_service.httpx.Client", _make_fake_client(calls))
    path = tmp_path / "telegram.json"
    services = [TelegramService(TOKEN, CHAT, status_path=path) for _ in range(4)]

    def send(service):
        for _ in range(5):
            assert service.send_message_sync("concurrent body") is True

    threads = [threading.Thread(target=send, args=(service,)) for service in services]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=10)
        assert not thread.is_alive()

    payload = json.loads(path.read_text(encoding="utf-8"))
    assert payload["ok"] is True
    assert payload["last_sent_at"]
    assert TOKEN not in path.read_text(encoding="utf-8")
    _assert_owner_only(path)


def test_cross_process_status_writes_keep_the_file_valid(tmp_path):
    if fcntl is None:
        pytest.skip("fcntl is unavailable on this platform")
    ctx = multiprocessing.get_context("fork")
    path = tmp_path / "telegram.json"
    processes = [ctx.Process(target=_record_attempts, args=(str(path), 20)) for _ in range(2)]
    for process in processes:
        process.start()
    for process in processes:
        process.join(timeout=20)
        assert process.exitcode == 0

    payload = json.loads(path.read_text(encoding="utf-8"))
    assert payload["ok"] is True
    assert TOKEN not in path.read_text(encoding="utf-8")
    assert CHAT not in path.read_text(encoding="utf-8")
    _assert_owner_only(path)


HOLDER = """
import sys, time
from pathlib import Path
from app.services.telegram_service import TelegramService

service = TelegramService("t", "c", status_path=sys.argv[1])
with service._status_transaction():
    Path(sys.argv[2]).write_text("locked")
    time.sleep(2)
    Path(sys.argv[3]).write_text("done")
"""


def test_status_transaction_excludes_other_processes(tmp_path):
    path, locked, done = tmp_path / "telegram.json", tmp_path / "locked", tmp_path / "done"
    holder = subprocess.Popen(
        [sys.executable, "-c", HOLDER, str(path), str(locked), str(done)], cwd=Path(__file__).resolve().parents[1]
    )
    try:
        deadline = time.monotonic() + 30
        while not locked.exists():
            assert holder.poll() is None and time.monotonic() < deadline
            time.sleep(0.02)
        with TelegramService(TOKEN, CHAT, status_path=path)._status_transaction():
            assert done.exists()
    finally:
        assert holder.wait(timeout=30) == 0
