from types import SimpleNamespace

import pytest

from app.services.db_transfer import OperationError
from scripts import backup_db


class FakeService:
    def __init__(self, folder, *, broken=False):
        self.folder, self.broken, self.verified = folder, broken, []

    def export_database(self, source, *, out_dir):
        dump = out_dir / "nba_platform_20261223_0330.dump"
        _dump(out_dir, "20261223_0330")
        return SimpleNamespace(dump_path=dump)

    def verify_dump(self, dump):
        self.verified.append(dump.name)
        if self.broken:
            raise OperationError("sha256 mismatch")


def _dump(folder, stamp, prefix="nba_platform"):
    (folder / f"{prefix}_{stamp}.dump").write_text("d")
    (folder / f"{prefix}_{stamp}.manifest.json").write_text("{}")


def test_backup_verifies_then_keeps_only_the_newest_automatic_dumps(tmp_path):
    for day in range(10, 20):
        _dump(tmp_path, f"202612{day}_0330")
    _dump(tmp_path, "20261001_1200", prefix="before_deploy")
    service = FakeService(tmp_path)

    backup_db.run_backup(service, source=None, out_dir=tmp_path, keep=3)

    assert service.verified == ["nba_platform_20261223_0330.dump"]
    assert sorted(p.name for p in tmp_path.iterdir()) == [
        "before_deploy_20261001_1200.dump",
        "before_deploy_20261001_1200.manifest.json",
        "nba_platform_20261218_0330.dump",
        "nba_platform_20261218_0330.manifest.json",
        "nba_platform_20261219_0330.dump",
        "nba_platform_20261219_0330.manifest.json",
        "nba_platform_20261223_0330.dump",
        "nba_platform_20261223_0330.manifest.json",
    ]


def test_backup_prunes_nothing_when_the_new_dump_is_bad(tmp_path):
    for day in range(10, 20):
        _dump(tmp_path, f"202612{day}_0330")

    with pytest.raises(OperationError):
        backup_db.run_backup(FakeService(tmp_path, broken=True), source=None, out_dir=tmp_path, keep=3)

    assert len(list(tmp_path.glob("*.dump"))) == 11


def test_backup_refuses_to_keep_zero_dumps(tmp_path):
    with pytest.raises(ValueError):
        backup_db.run_backup(FakeService(tmp_path), source=None, out_dir=tmp_path, keep=0)
    assert list(tmp_path.iterdir()) == []


def test_backup_survives_an_old_dump_that_cannot_be_deleted(tmp_path, monkeypatch, capsys):
    for day in (10, 11):
        _dump(tmp_path, f"202612{day}_0330")
    real_unlink = backup_db.Path.unlink

    def unlink(self, *args, **kwargs):
        if self.name == "nba_platform_20261211_0330.dump":
            raise PermissionError("in use")
        return real_unlink(self, *args, **kwargs)

    monkeypatch.setattr(backup_db.Path, "unlink", unlink)
    backup_db.run_backup(FakeService(tmp_path), source=None, out_dir=tmp_path, keep=1)

    assert sorted(p.name for p in tmp_path.glob("*.json")) == [
        "nba_platform_20261211_0330.manifest.json",
        "nba_platform_20261223_0330.manifest.json",
    ]
    assert "WARNING" in capsys.readouterr().out


def test_empty_backup_keep_means_the_default(monkeypatch):
    monkeypatch.setenv("BACKUP_KEEP", "")
    assert backup_db.keep_from_environment() == 7
