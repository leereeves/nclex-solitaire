import uuid
from datetime import datetime, timezone
from typing import Optional

from pydantic import BaseModel, Field


class GameResultCreate(BaseModel):
    won: bool
    moves: int = Field(ge=0)
    seconds: int = Field(ge=0)
    card_count: int = Field(ge=0)
    group_count: int = Field(ge=0)
    cards_in_foundations: int = Field(ge=0)
    themes: list[str] = []


class GameResult(GameResultCreate):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class Stats(BaseModel):
    total_games: int
    wins: int
    losses: int
    win_percentage: float
    best_time_seconds: Optional[int] = None
    fewest_moves: Optional[int] = None
