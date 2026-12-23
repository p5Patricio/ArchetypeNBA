"""
Daily database backup, cross-platform counterpart of scripts/backup_db_wsl.sh.

    python scripts/backup_db.py

Exports the database with app/services/db_transfer.py, verifies the new dump and keeps only the newest BACKUP_KEEP
(default 7) automatic dumps, named nba_platform_YYYYmmdd_HHMM; hand-named dumps are never deleted. BACKUP_DIR
overrides the output folder (default: ~/ArchetypeNBA-backups). Nothing is deleted when the export or the check fails.
"""
import argparse
import os
import re
import sys
from pathlib import Path

# Add backend directory to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.services.db_transfer import DbTarget, TransferError, manifest_path_for  # noqa: E402

DEFAULT_KEEP = 7
AUTOMATIC_DUMP = re.compile(r"^nba_platform_\d{8}_\d{4}\.dump$")


def keep_from_environment() -> int:
    return int(os.environ.get("BACKUP_KEEP") or DEFAULT_KEEP)


def run_backup(service, source, *, out_dir: Path, keep: int) -> None:
    if keep < 1:
        raise ValueError("BACKUP_KEEP must be at least 1")
    service.verify_dump(service.export_database(source, out_dir=out_dir).dump_path)
    # The timestamp in the name sorts chronologically.
    dumps = sorted((p for p in out_dir.iterdir() if AUTOMATIC_DUMP.match(p.name)), key=lambda p: p.name, reverse=True)
    for old in dumps[keep:]:
        print(f"Pruning {old}", flush=True)
        try:
            old.unlink()
            manifest_path_for(old).unlink(missing_ok=True)
        except OSError as exc:  # the new backup is already verified; the next run retries
            print(f"WARNING: could not delete {old}: {exc}", flush=True)


def main() -> int:
    argparse.ArgumentParser(description="Back up the database, verify the dump and prune old automatic dumps.").parse_args()
    from scripts.db_transfer import build_service, default_database_url

    out_dir = Path(os.environ.get("BACKUP_DIR") or Path.home() / "ArchetypeNBA-backups")
    try:
        source = DbTarget.from_url(default_database_url())
        run_backup(build_service(None), source, out_dir=out_dir, keep=keep_from_environment())
    except TransferError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return exc.exit_code
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
