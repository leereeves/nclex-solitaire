// Hand-written mirrors of the backend Pydantic models (backend/models/*.py) — keep in sync.

export interface Word {
  term: string;
  hint: string;
  is_key: boolean;
}

export interface TopicGroupInput {
  theme: string;
  category: string;
  words: Word[];
}

export interface TopicGroup extends TopicGroupInput {
  id: string;
  custom: boolean;
  created_at: string;
}

export interface GameResultCreate {
  won: boolean;
  moves: number;
  seconds: number;
  card_count: number;
  group_count: number;
  cards_in_foundations: number;
  themes: string[];
}

export interface GameResult extends GameResultCreate {
  id: string;
  created_at: string;
}

export interface Stats {
  total_games: number;
  wins: number;
  losses: number;
  win_percentage: number;
  best_time_seconds: number | null;
  fewest_moves: number | null;
}

export const CATEGORIES = ["Pharmacology", "Med-Surg", "Maternity & Peds", "Fundamentals", "Other"] as const;

export interface SheetInfo {
  configured: boolean;
  sheet_url: string;
}

export interface SheetImportResult {
  imported_topics: number;
  imported_terms: number;
  skipped: string[];
  sheet_url: string;
}
