"""
Native Windows scheduler (Linux uses scripts/systemd/ instead).

    python scripts/windows_tasks.py register [--dry-run]   # create or replace the seven tasks (--dry-run prints them)
    python scripts/windows_tasks.py unregister             # delete them
    python scripts/windows_tasks.py run JOB                # what Task Scheduler calls, through pythonw.exe

Tasks live in the \\ArchetypeNBA folder of Task Scheduler and run while the user is logged on. Exit codes of `run`:
the job's own code, or 124 when it exceeded its time limit.
"""
import argparse
import os
import sys
from pathlib import Path
from typing import List, Optional

# Add backend directory to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.services.windows_tasks import (  # noqa: E402
    JOBS,
    build_task_xml,
    get_job,
    register_tasks,
    run_job,
    unregister_tasks,
)


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Register and run the scheduled jobs on native Windows.")
    commands = parser.add_subparsers(dest="command", required=True)
    register = commands.add_parser("register", help="create or replace every task")
    register.add_argument("--dry-run", action="store_true", help="print the task definitions, change nothing")
    commands.add_parser("unregister", help="delete every task")
    run = commands.add_parser("run", help="run one job hidden, logging to logs/<job>.log")
    run.add_argument("job", choices=[job.name for job in JOBS])
    args = parser.parse_args(argv)

    if args.command == "run":
        return run_job(get_job(args.job))

    user = f"{os.environ.get('USERDOMAIN', '')}\\{os.environ.get('USERNAME', '')}"
    pythonw = Path(sys.executable).with_name("pythonw.exe")
    if args.command == "register" and args.dry_run:
        for job in JOBS:
            print(build_task_xml(job, user=user, pythonw=pythonw))
        return 0
    if os.name != "nt" or not pythonw.is_file():
        print("ERROR: this command needs Windows and a pythonw.exe next to the interpreter.", file=sys.stderr)
        return 2
    try:
        if args.command == "register":
            register_tasks(user=user, pythonw=pythonw)
        else:
            unregister_tasks()
    except RuntimeError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(f"{args.command}: {len(JOBS)} tasks")
    return 0


if __name__ == "__main__":
    sys.exit(main())
