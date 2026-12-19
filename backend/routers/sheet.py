"""Import NCLEX topics from the owner's Google Sheet (replaces every topic in the game)."""
import os
from urllib.parse import quote

from fastapi import APIRouter, HTTPException
from pydantic import ValidationError

from lib.connectors import ConnectorError, call_provider
from lib.db import db
from models.sheet import SheetImportResult, SheetInfo
from models.vocab import TopicGroup, TopicGroupInput, Word

router = APIRouter()

SHEET_TAB = "Topics"
HEADERS = ["Category", "Topic", "Theme", "Text", "Hint", "Key"]
# older sheets used these column names; still accepted
ALIASES = {"term": "text", "clinical note": "hint"}
KEY_YES = {"yes", "y", "x", "true", "1", "key"}


def _sheet_id() -> str:
    return os.environ.get("TOPICS_SHEET_ID", "").strip()


def _sheet_url(sid: str) -> str:
    return f"https://docs.google.com/spreadsheets/d/{sid}/edit" if sid else ""


@router.get("/sheet", response_model=SheetInfo)
async def sheet_info():
    sid = _sheet_id()
    return SheetInfo(configured=bool(sid and os.environ.get("SHEETS_CONNECTION_ID")), sheet_url=_sheet_url(sid))


def rows_to_groups(rows: list[list[str]]) -> tuple[list[TopicGroupInput], list[str]]:
    """Group sheet rows (header first) by Topic. Returns valid groups and human-readable skip reasons."""
    if not rows:
        return [], ["the sheet is empty"]
    header = [ALIASES.get(h.strip().lower(), h.strip().lower()) for h in rows[0]]
    if "topic" not in header or "text" not in header:
        return [], [f"the first row must have the columns: {', '.join(HEADERS)}"]
    col = {name: (header.index(name) if name in header else None) for name in ("category", "topic", "theme", "text", "hint", "key")}

    order: list[str] = []
    by_topic: dict[str, dict] = {}
    for raw in rows[1:]:
        def cell(name: str) -> str:
            i = col[name]
            return raw[i].strip() if i is not None and i < len(raw) else ""

        topic, text = cell("topic"), cell("text")
        if not topic or not text:
            continue
        g = by_topic.setdefault(topic, {"category": "", "words": []})
        if topic not in order:
            order.append(topic)
        if not g["category"]:
            g["category"] = cell("category")
        g["words"].append({"text": text, "theme": cell("theme"), "hint": cell("hint"), "is_key": cell("key").lower() in KEY_YES})

    groups: list[TopicGroupInput] = []
    skipped: list[str] = []
    for topic in order:
        g = by_topic[topic]
        words = g["words"]
        keys = [i for i, w in enumerate(words) if w["is_key"]]
        first_key = keys[0] if keys else 0  # no key marked: the first card is the key; several: the first marked one
        for i, w in enumerate(words):
            w["is_key"] = i == first_key
        try:
            groups.append(TopicGroupInput(theme=topic, category=g["category"] or "Other", words=[Word(**w) for w in words]))
        except ValidationError as e:
            reason = "; ".join(str(x.get("msg", "")).replace("Value error, ", "") for x in e.errors())
            skipped.append(f"{topic}: {reason}")
    return groups, skipped


@router.post("/groups/import-sheet", response_model=SheetImportResult)
async def import_sheet():
    sid, conn = _sheet_id(), os.environ.get("SHEETS_CONNECTION_ID", "")
    if not sid or not conn:
        raise HTTPException(status_code=400, detail="no Google Sheet is linked to this game")
    rng = quote(f"'{SHEET_TAB}'!A1:F2000", safe="")
    try:
        r = await call_provider(conn, "GET", f"https://sheets.googleapis.com/v4/spreadsheets/{sid}/values/{rng}")
    except ConnectorError as e:
        msg = "Reconnect Google Sheets in the chat" if e.code in ("connection_expired", "connection_not_found") else str(e)
        raise HTTPException(status_code=502, detail=msg)
    if r.status_code != 200:
        raise HTTPException(status_code=502, detail=f"Google Sheets error {r.status_code}: could not read the sheet")
    groups, skipped = rows_to_groups(r.json().get("values", []))
    if len(groups) < 2:
        raise HTTPException(status_code=400, detail="the sheet needs at least 2 valid topics; nothing was changed. " + " | ".join(skipped))
    docs = [TopicGroup(**g.model_dump(), custom=True).model_dump() for g in groups]
    await db.topic_groups.delete_many({})
    await db.topic_groups.insert_many(docs)
    return SheetImportResult(
        imported_topics=len(groups),
        imported_terms=sum(len(g.words) for g in groups),
        skipped=skipped,
        sheet_url=_sheet_url(sid),
    )
