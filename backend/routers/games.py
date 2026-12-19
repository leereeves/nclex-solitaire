from datetime import timezone

from fastapi import APIRouter

from lib.db import db
from models.game import GameResult, GameResultCreate, Stats

router = APIRouter()


@router.post("/games", response_model=GameResult)
async def record_game(body: GameResultCreate):
    result = GameResult(**body.model_dump())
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
