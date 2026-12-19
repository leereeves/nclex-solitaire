from pydantic import BaseModel


class SheetInfo(BaseModel):
    configured: bool
    sheet_url: str


class SheetImportResult(BaseModel):
    imported_topics: int
    imported_terms: int
    skipped: list[str]
    sheet_url: str
