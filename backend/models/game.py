import uuid
from datetime import datetime, timezone
from typing import Optional

from pydantic import BaseModel, Field


class TopicResult(BaseModel):
    theme: str
    cards: int = Field(ge=0)
    hints_used: int = Field(ge=0)
    completed: bool


class GameResultCreate(BaseModel):
    won: bool
    moves: int = Field(ge=0)
    seconds: int = Field(ge=0)
    card_count: int = Field(ge=0)
    group_count: int = Field(ge=0)
    cards_in_foundations: int = Field(ge=0)
    themes: list[str] = []
    topic_results: list[TopicResult] = []
    tz: str = "UTC"  # player's IANA time zone, used to file the game under their local day


class GameResult(GameResultCreate):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    day: str = ""  # YYYY-MM-DD in the player's time zone
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class Stats(BaseModel):
    total_games: int
    wins: int
    losses: int
    win_percentage: float
    best_time_seconds: Optional[int] = None
    fewest_moves: Optional[int] = None


class TopicProgress(BaseModel):
    theme: str
    games: int
    cards_dealt: int
    hints_used: int
    hint_rate: float  # hints per card dealt, 0..1
    clean_completions: int  # games where the topic was completed with no hints
    mastered: bool


class Progress(BaseModel):
    current_streak: int
    best_streak: int
    won_today: bool
    mastery_target: int
    topics: list[TopicProgress]  # weakest first
