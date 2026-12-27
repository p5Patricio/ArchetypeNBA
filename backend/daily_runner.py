#!/usr/bin/env python
"""
daily_runner.py — Master orchestrator for automated NBA Player Props analysis.
Runs daily on system startup:
1. Ingests official NBA injury report.
2. Extracts qualitative context with Gemini AI.
3. Simulates player props distributions (Negative Binomial + Monte Carlo).
4. Dispatches an executive report to Telegram.
"""

import argparse
from datetime import datetime, timezone
import logging
import os
import sys
from pathlib import Path

# Ensure backend directory is in sys.path
backend_dir = Path(__file__).resolve().parent
sys.path.insert(0, str(backend_dir))

# UTF-8 stdout configuration for Windows consoles
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

from app.config import settings
from app.services.injury_scraper import InjuryScraperService
from app.services.gemini_analyzer import GeminiAnalyzerService, SlateAnalysisResult
from app.services.telegram_service import TelegramService
from app.services.odds_api_service import OddsApiService
from app.services.player_baselines import load_player_baselines
from app.analytics.props_engine import (
    PropsEngine,
    PropSimulationResult,
    PlayerBaseline,
    index_props_by_player,
    normalize_player_key,
)

# Setup logging
log_file = backend_dir / "daily_runner.log"
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[
        logging.FileHandler(log_file, encoding="utf-8"),
        logging.StreamHandler(sys.stdout),
    ],
)
logger = logging.getLogger("DailyRunner")


def build_telegram_message(
    date_str: str,
    slate_summary: str,
    results: list[PropSimulationResult],
    gemini_active: bool,
    odds_source: str = "The Odds API",
    model_name: str | None = None,
) -> str:
    """Formats an executive summary report optimized for Telegram Markdown."""
    active_model = model_name or settings.GEMINI_MODEL
    model_label = active_model.replace("models/", "").replace("-", " ").title()
    header = (
        f"🏀 *NBA PROPS INTEL — {date_str}*\n"
        f"━━━━━━━━━━━━━━━━━━━━\n"
        f"🧠 *Cerebro IA:* {model_label if gemini_active else 'Modo Heurístico Local'}\n"
        f"📊 *Líneas Deportivas:* {odds_source}\n"
        f"🎲 *Simulaciones:* {settings.PROPS_SIMULATION_RUNS:,} corridas Monte Carlo\n\n"
    )

    context_sec = f"📋 *Contexto de Lesiones & Minutos:*\n_{slate_summary}_\n\n"

    picks_sec = "🎯 *TOP PICKS CON VALOR (+EV):*\n"
    # Filter for picks with positive edge
    value_picks = [r for r in results if r.edge_pct > 0 and "PASS" not in r.recommendation]
    if not value_picks:
        value_picks = sorted(results, key=lambda x: x.edge_pct, reverse=True)[:3]

    for p in value_picks[:4]:
        side_odds = p.under_odds if p.side == "under" and p.under_odds is not None else p.over_odds
        side_prob = p.prob_under if p.side == "under" else p.prob_over
        recommendation_emoji = "🟢" if "STRONG" in p.recommendation else "🟡"
        edge_fmt = f"+{p.edge_pct:.1f}%" if p.edge_pct > 0 else f"{p.edge_pct:.1f}%"
        ev_fmt = f"+{p.expected_value_pct:.1f}%" if p.expected_value_pct > 0 else f"{p.expected_value_pct:.1f}%"
        picks_sec += (
            f"{recommendation_emoji} *{p.player_name}* ({p.team})\n"
            f"   • *Prop:* {p.stat_type} Línea: *{p.sportsbook_line}* (Cuota {p.side.capitalize()}: {side_odds:+d})\n"
            f"   • *Dictamen:* {p.recommendation} | *Edge:* `{edge_fmt}` | *EV:* `{ev_fmt}`\n"
            f"   • *Proyección:* Media: *{p.projected_mean}* | Rango P10-P90: [{p.projected_p10} - {p.projected_p90}]\n"
            f"   • *Prob. {p.side.capitalize()}:* `{side_prob * 100:.1f}%` (Libro: `{p.book_implied_prob * 100:.1f}%`)\n"
        )
        if p.reasoning:
            picks_sec += f"   • *Contexto IA:* _{p.reasoning}_\n"
        picks_sec += "\n"

    # Inactives & high-risk warnings
    inactive_picks = [r for r in results if "PASS" in r.recommendation or r.risk_level in ("HIGH", "EXTREME")]
    alerts_sec = ""
    if inactive_picks:
        alerts_sec = "⚠️ *ALERTAS DE RIESGO & BAJAS:*\n"
        for r in inactive_picks[:3]:
            alerts_sec += f"   ⛔ *{r.player_name}*: {r.reasoning}\n"
        alerts_sec += "\n"

    footer = (
        "━━━━━━━━━━━━━━━━━━━━\n"
        "💡 *Estrategia:* Gestión de banca prudente (Quarter-Kelly). "
        "Las probabilidades se basan en distribuciones Binomial Negativa calibradas."
    )

    return header + context_sec + picks_sec + alerts_sec + footer


def evaluate_players(
    engine: PropsEngine,
    baselines: list[PlayerBaseline],
    props_map: dict,
    modifier_map: dict,
) -> list[PropSimulationResult]:
    """Evaluates one live prop per player; a player without a live line is skipped, never given a made-up one."""
    results: list[PropSimulationResult] = []
    # API names carry diacritics ("Luka Dončić"); baselines usually do not.
    props_by_key = index_props_by_player(props_map)
    for player in baselines:
        player_props = props_by_key.get(normalize_player_key(player.name), {})
        # Use available stat prop (prefer PTS or PRA or REB)
        prop_line = (
            player_props.get("PTS")
            or player_props.get("PRA")
            or player_props.get("REB")
        )
        if prop_line is None:
            logger.info(f"No live line for {player.name}; skipping.")
            continue
        mod = modifier_map.get(player.name.lower())

        min_mult = mod.minute_multiplier if mod else 1.0
        usage_mult = mod.usage_multiplier if mod else 1.0
        risk = mod.risk_level if mod else "LOW"
        summary = mod.tactical_summary if mod else "Standard rotation baseline."

        res = engine.evaluate_prop(
            player=player,
            prop=prop_line,
            minute_multiplier=min_mult,
            usage_multiplier=usage_mult,
            risk_level=risk,
            tactical_summary=summary,
        )
        results.append(res)
    return results


def run_pipeline(dry_run: bool = False) -> bool:
    """Executes the complete daily props intelligence workflow."""
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    logger.info(f"=== Starting NBA Daily Props Pipeline for {today_str} ===")

    # 1. Scrape official injury report
    logger.info("Step 1: Ingesting official injury report...")
    scraper = InjuryScraperService()
    injury_report = scraper.fetch_injury_report()

    # 2. Qualitative analysis with Gemini AI
    if injury_report.available and injury_report.rows:
        logger.info(f"Fetched {len(injury_report.rows)} injury entries.")
        logger.info("Step 2: Processing qualitative intelligence with Gemini...")
        analyzer = GeminiAnalyzerService()
        analysis = analyzer.analyze_injuries_and_news(injury_report.rows)
        logger.info(f"Gemini Slate Summary: {analysis.slate_summary}")
        modifier_map = {m.player_name.lower(): m for m in analysis.modifiers}
    else:
        logger.info(f"Injury report unavailable ({injury_report.reason}). Skipping qualitative intelligence.")
        analysis = SlateAnalysisResult(slate_summary=f"Reporte de lesiones no disponible ({injury_report.reason}).")
        modifier_map = {}

    # 3. Retrieve live sportsbook lines via The Odds API
    logger.info("Step 3: Fetching sportsbook lines via The Odds API...")
    from app.services.odds_snapshot import DEFAULT_MIN_REMAINING
    odds_service = OddsApiService()
    props_map = odds_service.get_slate_props_map(min_remaining=DEFAULT_MIN_REMAINING)

    # 4. Quantitative simulations with PropsEngine
    logger.info("Step 4: Running Negative Binomial + Monte Carlo prop models...")
    engine = PropsEngine(simulation_runs=settings.PROPS_SIMULATION_RUNS)
    
    # Load dynamic multi-season recency-weighted baselines from database
    all_baselines = load_player_baselines()
    target_names = {"luka doncic", "nikola jokic", "giannis antetokounmpo", "lebron james", "anthony davis", "kyrie irving", "stephen curry", "jayson tatum"}
    baselines = [b for b in all_baselines if b.name.lower() in target_names] if all_baselines else []
    if not baselines:
        logger.warning("PropsEngine: No baselines available in database for target players.")

    results = evaluate_players(engine, baselines, props_map, modifier_map)

    # 5. Generate formatted report
    odds_label = "The Odds API (En Vivo)" if odds_service.last_fetch_live else "The Odds API (Sin líneas en vivo)"
    report_text = build_telegram_message(
        date_str=today_str,
        slate_summary=analysis.slate_summary,
        results=results,
        gemini_active=(analysis.engine_source == "GEMINI"),
        odds_source=odds_label,
        model_name=analysis.model_used,
    )

    logger.info("\n--- GENERATED TELEGRAM REPORT PREVIEW ---\n" + report_text + "\n-----------------------------------------")

    # 5. Dispatch via Telegram
    telegram = TelegramService()
    if dry_run or not telegram.is_configured:
        if not telegram.is_configured:
            logger.warning(
                "Telegram credentials not configured in .env. "
                "Report printed to console and daily_runner.log. "
                "To receive Telegram messages, set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID."
            )
        else:
            logger.info("Dry-run mode active: message not dispatched to Telegram API.")
        return True

    logger.info("Step 4: Dispatching report to Telegram...")
    sent = telegram.send_message_sync(report_text)
    if sent:
        logger.info("✅ Telegram report dispatched successfully!")
    else:
        logger.error("❌ Failed to dispatch message to Telegram.")
    return sent


def main():
    parser = argparse.ArgumentParser(description="NBA Player Props Daily Automated Runner")
    parser.add_argument("--dry-run", action="store_true", help="Run simulations without sending to Telegram")
    args = parser.parse_args()

    success = run_pipeline(dry_run=args.dry_run)
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
