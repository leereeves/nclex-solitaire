import random
from datetime import timezone

from fastapi import APIRouter, HTTPException

from lib.bank import CATEGORY_BY_TOPIC, default_group_docs
from lib.db import db
from lib.progress import MASTERY_TARGET, hint_rate, refresher_due, topic_stats
from models.vocab import TopicGroup, TopicGroupInput

router = APIRouter()

TARGET_CARDS = 50
MIN_CARDS = 46
MAX_CARDS = 55
MAX_GROUPS = 10


def _to_model(doc: dict) -> TopicGroup:
    doc.pop("_id", None)
    if doc.get("created_at") and doc["created_at"].tzinfo is None:
        doc["created_at"] = doc["created_at"].replace(tzinfo=timezone.utc)
    return TopicGroup(**doc)


async def seed_default_groups() -> None:
    if await db.topic_groups.count_documents({}) == 0:
        await db.topic_groups.insert_many([TopicGroup(**d).model_dump() for d in default_group_docs()])
    # migrate cards saved before the Term -> Text rename (and before per-card themes existed)
    async for doc in db.topic_groups.find({"words.term": {"$exists": True}}, {"_id": 0, "id": 1, "words": 1}):
        words = [
            {"text": w.get("text", w.get("term", "")), "theme": w.get("theme", ""), "hint": w.get("hint", ""), "is_key": w.get("is_key", False)}
            for w in doc["words"]
        ]
        await db.topic_groups.update_one({"id": doc["id"]}, {"$set": {"words": words}})
    # backfill categories on built-in topics saved before categories existed
    for theme, cat in CATEGORY_BY_TOPIC.items():
        await db.topic_groups.update_many({"theme": theme, "category": {"$exists": False}}, {"$set": {"category": cat}})


@router.get("/groups", response_model=list[TopicGroup])
async def list_groups():
    docs = await db.topic_groups.find({}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    return [_to_model(d) for d in docs]


@router.post("/groups", response_model=TopicGroup)
async def create_group(body: TopicGroupInput):
    group = TopicGroup(**body.model_dump(), custom=True)
    await db.topic_groups.insert_one(group.model_dump())
    return group


@router.put("/groups/{id}", response_model=TopicGroup)
async def update_group(id: str, body: TopicGroupInput):
    doc = await db.topic_groups.find_one({"id": id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="group not found")
    await db.topic_groups.update_one({"id": id}, {"$set": body.model_dump()})
    doc.update(body.model_dump())
    return _to_model(doc)


@router.delete("/groups/{id}")
async def delete_group(id: str):
    res = await db.topic_groups.delete_one({"id": id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="group not found")
    return {"ok": True}


@router.post("/groups/reset", response_model=list[TopicGroup])
async def reset_defaults():
    """Restore the built-in bank; custom groups are kept."""
    await db.topic_groups.delete_many({"custom": False})
    await db.topic_groups.insert_many([TopicGroup(**d).model_dump() for d in default_group_docs()])
    return await list_groups()


@router.get("/deal", response_model=list[TopicGroup])
async def deal(exclude: str = "", weak: bool = False, skip_mastered: bool = False):
    """Pick random topic groups totalling roughly 50 cards, with no term repeated across groups.

    `exclude` is a comma-separated list of topic ids the player switched off in the topic filter.
    """
    skip = [x for x in exclude.split(",") if x]
    docs = await db.topic_groups.find({"id": {"$nin": skip}}, {"_id": 0}).to_list(1000)
    groups = [_to_model(d) for d in docs]
    if len(groups) < 2:
        raise HTTPException(status_code=400, detail="choose at least 2 topics to play")
    if skip_mastered:
        # resting mastered topics; if that leaves fewer than 2, deal them anyway rather than refusing to play
        stats = await topic_stats()
        fresh = [g for g in groups if stats.get(g.theme, {}).get("clean_completions", 0) < MASTERY_TARGET]
        if len(fresh) >= 2:
            # one mastered topic that has rested long enough comes back for a refresher, guaranteed a spot
            due = refresher_due(stats, [g.theme for g in groups])
            refresher = next((g for g in groups if g.theme == due), None)
            random.shuffle(fresh)
            groups = ([refresher] if refresher else []) + fresh
        else:
            random.shuffle(groups)
    else:
        random.shuffle(groups)
    if weak:
        random.shuffle(groups)
        # weak-topic practice: topics with the most hints per card first; untried/no-hint topics fill the rest
        stats = await topic_stats()
        rate = {t: hint_rate(s) for t, s in stats.items()}
        if not any(rate.get(g.theme, 0) > 0 for g in groups):
            raise HTTPException(status_code=400, detail="no weak topics yet: open a few hints in normal games first")
        groups.sort(key=lambda g: -rate.get(g.theme, 0))
    chosen: list[TopicGroup] = []
    used: set[str] = set()
    total = 0
    for g in groups:
        if total >= MIN_CARDS or len(chosen) >= MAX_GROUPS:
            break
        words = {w.text.lower() for w in g.words}
        if words & used or total + len(g.words) > MAX_CARDS:
            continue
        chosen.append(g)
        used |= words
        total += len(g.words)
    return chosen
