"""Per-topic learning progress and daily win streaks, computed from recorded games."""
from datetime import date, datetime, timedelta, timezone

from lib.db import db

MASTERY_TARGET = 3  # clean (no-hint) completions needed to master a topic
REFRESH_AFTER = timedelta(days=14)  # a rested mastered topic comes back for a refresher after this long


async def topic_stats() -> dict[str, dict]:
    """theme -> {games, cards_dealt, hints_used, clean_completions, last_seen}. Keyed by theme so it survives sheet re-imports."""
    out: dict[str, dict] = {}
    async for g in db.games.find({"topic_results.0": {"$exists": True}}, {"_id": 0, "topic_results": 1, "created_at": 1}):
        played = g.get("created_at")
        if played and played.tzinfo is None:
            played = played.replace(tzinfo=timezone.utc)
        for t in g["topic_results"]:
            s = out.setdefault(t["theme"], {"games": 0, "cards_dealt": 0, "hints_used": 0, "clean_completions": 0, "last_seen": None})
            if played and (s["last_seen"] is None or played > s["last_seen"]):
                s["last_seen"] = played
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


def refresher_due(stats: dict[str, dict], themes: list[str], now: datetime | None = None) -> str | None:
    """The mastered theme (among `themes`) rested the longest, if it has rested at least REFRESH_AFTER."""
    now = now or datetime.now(timezone.utc)
    due = [
        (stats[t]["last_seen"], t) for t in themes
        if t in stats and stats[t]["clean_completions"] >= MASTERY_TARGET
        and stats[t]["last_seen"] and now - stats[t]["last_seen"] >= REFRESH_AFTER
    ]
    return min(due)[1] if due else None
