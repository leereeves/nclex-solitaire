import uuid
from datetime import datetime, timezone

from pydantic import BaseModel, Field, field_validator


class Word(BaseModel):
    """One card. `theme` is the card's own sub-theme (shown on the card's top line); the topic is TopicGroup.theme."""
    text: str = Field(min_length=1, max_length=80)
    theme: str = Field(default="", max_length=40)
    hint: str = Field(default="", max_length=80)
    is_key: bool = False


class TopicGroupInput(BaseModel):
    theme: str = Field(min_length=1, max_length=40)
    category: str = Field(default="Other", max_length=30)
    words: list[Word]

    @field_validator("words")
    @classmethod
    def check_words(cls, words: list[Word]) -> list[Word]:
        cleaned = [w.model_copy(update={"text": w.text.strip(), "theme": w.theme.strip(), "hint": w.hint.strip()}) for w in words]
        if len(cleaned) < 2:
            raise ValueError("a group needs at least 2 words")
        if len(cleaned) > 20:
            raise ValueError("a group can have at most 20 words")
        if sum(1 for w in cleaned if w.is_key) != 1:
            raise ValueError("exactly one word must be the key word")
        lowered = [w.text.lower() for w in cleaned]
        if len(set(lowered)) != len(lowered) or "" in lowered:
            raise ValueError("words must be non-empty and unique")
        return cleaned


class TopicGroup(TopicGroupInput):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    custom: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
