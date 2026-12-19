from datetime import timezone

from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter

from lib.dates import today_iso
from lib.db import db
from lib.progress import MASTERY_TARGET, hint_rate, streaks, topic_stats
from models.game import GameResult, GameResultCreate, Progress, Stats, TopicProgress

router = APIRouter()


def _safe_tz(tz: str) -> str:
    try:
        ZoneInfo(tz)
        return tz
    except (ZoneInfoNotFoundError, ValueError):
        return "UTC"


@router.post("/games", response_model=GameResult)
async def record_game(body: GameResultCreate):
    result = GameResult(**body.model_dump(), day=today_iso(_safe_tz(body.tz)))
    await db.games.insert_one(result.model_dump())
    return result


@router.get("/games", response_model=list[GameResult])
async def list_games():
    docs = await db.games.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)
    for d in docs:
        if d["created_at"].tzinfo is None:
            d["created_at"] = d["created_at"].replace(tzinfo=timezone.utc)
    return [GameResult(**d) for d in docs]


@router.get("/stats", response_model=Stats)
async def stats():
    total = await db.games.count_documents({})
    wins = await db.games.count_documents({"won": True})
    best = await db.games.find({"won": True}, {"_id": 0, "seconds": 1}).sort("seconds", 1).limit(1).to_list(1)
    fewest = await db.games.find({"won": True}, {"_id": 0, "moves": 1}).sort("moves", 1).limit(1).to_list(1)
    return Stats(
        total_games=total,
        wins=wins,
        losses=total - wins,
        win_percentage=round(wins * 100 / total, 1) if total else 0.0,
        best_time_seconds=best[0]["seconds"] if best else None,
        fewest_moves=fewest[0]["moves"] if fewest else None,
    )


@router.get("/progress", response_model=Progress)
async def progress(tz: str = "UTC"):
    today = today_iso(_safe_tz(tz))
    win_days = {d for d in await db.games.distinct("day", {"won": True}) if d}
    current, best = streaks(win_days, today)
    stats_by_theme = await topic_stats()
    topics = [
        TopicProgress(
            theme=theme,
            games=s["games"],
            cards_dealt=s["cards_dealt"],
            hints_used=s["hints_used"],
            hint_rate=hint_rate(s),
            clean_completions=s["clean_completions"],
            mastered=s["clean_completions"] >= MASTERY_TARGET,
        )
        for theme, s in stats_by_theme.items()
    ]
    topics.sort(key=lambda t: (-t.hint_rate, t.clean_completions, t.theme))
    return Progress(current_streak=current, best_streak=best, won_today=today in win_days,
                    mastery_target=MASTERY_TARGET, topics=topics)
