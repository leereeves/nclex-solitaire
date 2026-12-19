"""Per-topic learning progress and daily win streaks, computed from recorded games."""
from datetime import date, timedelta

from lib.db import db

MASTERY_TARGET = 3  # clean (no-hint) completions needed to master a topic


async def topic_stats() -> dict[str, dict]:
    """theme -> {games, cards_dealt, hints_used, clean_completions}. Keyed by theme so it survives sheet re-imports."""
    out: dict[str, dict] = {}
    async for g in db.games.find({"topic_results.0": {"$exists": True}}, {"_id": 0, "topic_results": 1}):
        for t in g["topic_results"]:
            s = out.setdefault(t["theme"], {"games": 0, "cards_dealt": 0, "hints_used": 0, "clean_completions": 0})
            s["games"] += 1
            s["cards_dealt"] += t["cards"]
            s["hints_used"] += t["hints_used"]
            if t["completed"] and t["hints_used"] == 0:
                s["clean_completions"] += 1
    return out


def hint_rate(s: dict) -> float:
    return round(s["hints_used"] / s["cards_dealt"], 3) if s["cards_dealt"] else 0.0


def streaks(win_days: set[str], today: str) -> tuple[int, int]:
    """(current, best) runs of consecutive win days. The current streak survives until today ends without a win."""
    days = sorted(date.fromisoformat(d) for d in win_days if d)
    best = run = 0
    prev: date | None = None
    for d in days:
        run = run + 1 if prev and d - prev == timedelta(days=1) else 1
        best = max(best, run)
        prev = d
    t = date.fromisoformat(today)
    cur = 0
    d = t if t.isoformat() in win_days else t - timedelta(days=1)
    while d.isoformat() in win_days:
        cur += 1
        d -= timedelta(days=1)
    return cur, best
