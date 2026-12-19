// Hand-written mirrors of the backend Pydantic models (backend/models/*.py) — keep in sync.

export interface Word {
  text: string;
  theme: string; // per-card sub-theme, shown on the card top line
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

export interface TopicResult {
  theme: string;
  cards: number;
  hints_used: number;
  completed: boolean;
}

export interface GameResultCreate {
  won: boolean;
  moves: number;
  seconds: number;
  card_count: number;
  group_count: number;
  cards_in_foundations: number;
  themes: string[];
  topic_results: TopicResult[];
  tz: string;
}

export interface GameResult extends GameResultCreate {
  id: string;
  day: string;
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

export interface TopicProgress {
  theme: string;
  games: number;
  cards_dealt: number;
  hints_used: number;
  hint_rate: number;
  clean_completions: number;
  mastered: boolean;
}

export interface Progress {
  current_streak: number;
  best_streak: number;
  won_today: boolean;
  mastery_target: number;
  topics: TopicProgress[];
}

/** Player's IANA time zone, sent so the server files games and streaks under their local day. */
export const PLAYER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
