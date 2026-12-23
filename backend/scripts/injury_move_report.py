"""
Do official injury reports known at the bettable instant predict Pinnacle's spread move? READ-ONLY, no network.

    python scripts/injury_move_report.py [--n-boot 2000] [--seed 42]

Method and caveats: app/services/injury_move.py and docs/QUANT_MODULE.md section 17.
"""
import argparse
from collections import Counter
from datetime import timedelta
from pathlib import Path
import sys
from typing import List, Optional

backend_dir = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(backend_dir))

from app.services import injury_move as im  # noqa: E402
from app.services import line_movement as lm  # noqa: E402

THRESHOLDS = (0.1, 0.25, 0.5)
MARGIN_SIGMA = 14.14


def build_rows(session):
    from app.services.elo_service import EloRatingService

    games = {g.game_id: g for g in EloRatingService(session).load_games()}
    entries, _, _ = lm.entry_paths(
        lm.load_pinnacle_paths(session), lm.readiness_times(list(games.values()), lm.load_tip_times(session))
    )
    entries = [p for p in entries if p.tip is not None and "spreads" in p.markets and p.nba_game_id in games]
    if not entries:
        return [], [], Counter()
    book = im.load_reports(session, min(p.tip for p in entries) - timedelta(days=3))
    impact = im.load_impacts(session)
    rows, used, counts = [], [], Counter(entries=len(entries))
    for p in entries:
        g, spread = games[p.nba_game_id], p.markets["spreads"]
        args = (g.game_date, g.home_team_id, g.away_team_id, impact)
        known = book.missing_difference(spread.open_at, *args)
        last = book.missing_difference(p.tip, *args, strictly_before=True)
        counts["report before the tip"] += last is not None
        if known is None:
            continue
        counts["report at the entry"] += 1
        published = book.newest_time(p.tip, strictly_before=True)
        after = lm.entry_quote(p.pairs["spreads"], published) if published and published > spread.open_at else None
        rows.append(im.MoveRow(
            p.key, p.tip, spread.close_line - spread.open_line, known, None if last is None else last - known,
            None if after is None else spread.close_line - after[1][1],
        ))
        used.append(p)
    return rows, used, counts


def main(argv: Optional[List[str]] = None, session_factory=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--n-boot", type=int, default=2000)
    args = parser.parse_args(argv)
    if session_factory is None:
        from app.deps import get_db_context as session_factory
    from app.services.historical_lines import set_read_only

    with session_factory() as session:
        set_read_only(session)
        rows, paths, counts = build_rows(session)
        session.rollback()
    print("Injury reports vs Pinnacle's spread move, leak-safe entries: " + ", ".join(f"{k} {v}" for k, v in counts.items()))
    if len(rows) < lm.MIN_GAMES:
        print(f"insufficient data: {len(rows)} game(s) with a report at the entry (minimum {lm.MIN_GAMES})")
        return 0
    moves = [r.move for r in rows]
    with_news = [r for r in rows if r.news is not None]
    after = [r for r in with_news if r.move_after_report is not None]
    for label, x, y in (
        ("known at the entry (bettable)", [r.known for r in rows], moves),
        ("news after the entry (control)", [r.news for r in with_news], [r.move for r in with_news]),
        ("the same news, from its report to the close", [r.news for r in after], [r.move_after_report for r in after]),
    ):
        if len(x) < lm.MIN_GAMES:
            print(f"  {label}: n {len(x)}, insufficient data")
            continue
        b, low, high = im.slope_ci(x, y, args.seed, args.n_boot)
        print(f"  {label}: n {len(x)} | points of move per impact point {b:+.4f} (95% CI {low:+.4f} .. {high:+.4f})")
    predicted = im.walk_forward_moves(rows)
    sigma = {key: MARGIN_SIGMA for key in predicted}
    results = [
        ("all", lm.evaluate_side(f"known >= {thr}", "spreads", lm.model_picks(paths, predicted, "spreads", thr), sigma,
                                 args.seed, args.n_boot))
        for thr in THRESHOLDS
    ]
    print("\n".join(lm.format_rows(results, f"Walk-forward by month ({len(predicted)} games predicted), bet at the entry")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
