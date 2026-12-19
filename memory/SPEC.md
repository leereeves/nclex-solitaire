# NCLEX Solitaire: SPEC

Copied from leereeves/sinonimos-solitaire (GitHub) and re-themed: Spanish synonyms → English NCLEX nursing topics. Game logic unchanged.

NCLEX study game: Klondike solitaire where cards are nursing terms and suits are NCLEX topics (e.g. Anticoagulants, Electrolyte imbalances).

## Rules (implemented in frontend/src/lib/solitaire.ts)
- Deal: GET /api/deal picks random groups totalling ~46-55 cards (max 10 groups, no word repeated). 7 tableau piles (1..7 cards, top face up), rest in stock.
- Tableau: a card or face-up run may go on a card of the SAME topic group (any order). Empty pile accepts anything.
- Foundations: one slot per group in the deal. An empty slot accepts ONLY the group's key card (is_key, crown badge). Then any other term of that topic goes on it.
- Whole face-up runs (all same group) can be dropped on a matching foundation in one move; on an empty slot the run must contain the key card (key is placed first).
- Foundation display: every word is listed one per line in placement order (key first), under a header with the group theme; the bottom line (most recent) is highlighted and draggable back out. Hints (header topic + clinical note under each term) appear in foundations ONLY when the Hints toggle is on; complete piles show "complete" + check otherwise. No Hint buttons in foundations.
- Stock: click draws 1 to waste; empty stock click recycles waste (unlimited).
- Double-click/tap a card: auto-moves to foundation, else to a matching tableau pile.
- Undo (multi-level), move counter, timer (starts on first move), Hints toggle, colour-hint toggle (off by default), hover shows a "Hint" button; clicking it reveals that card's clinical note (per card, reset each deal).
- Win (all cards in foundations) → POST /api/games won=true + win dialog listing all groups with meanings. "New game" mid-game (moves>0) records an abandoned game (won=false).

## Data model (Mongo)
- topic_groups: {id, theme (NCLEX topic), words:[{term, hint, is_key}], custom: bool, created_at}. Exactly one key term, 2-13 unique terms (term ≤28 chars, hint ≤80). Seeded with 24 built-in NCLEX topics / 171 terms on startup if empty (backend/lib/bank.py).
- games: {id, won, moves, seconds, card_count, group_count, cards_in_foundations, themes[], created_at}

## API (all under /api)
- GET/POST /groups, PUT/DELETE /groups/{id}, POST /groups/reset (restores built-in groups, keeps custom)
- GET /deal
- POST/GET /games, GET /stats {total_games, wins, losses, win_percentage, best_time_seconds, fewest_moves}

## Pages
/ (play), /vocabulary (group manager), /stats, /how-to-play. No auth.

## Game persistence across pages
- The Play board is rendered persistently by AppShell (`<Play active={onPlay} />`), hidden (not unmounted) on /vocabulary, /stats, /how-to-play. Routes "/" and "*" render null in App.tsx.
- The timer pauses while the player is on another page. Reloading the browser still starts a new game.

## UI language
All UI is English. Nav: Play, Topics (/vocabulary), Stats, Rules.

## Topic filter (Play toolbar "Topics n/24")
- Each topic has `category`: Pharmacology | Med-Surg | Maternity & Peds | Fundamentals | Other (built-ins mapped in backend/lib/bank.py CATEGORY_BY_TOPIC; backfilled on startup).
- Popover: "All topics" chip, one chip per category (= deal ONLY that category), per-topic checkboxes, "Deal these" (needs ≥2 topics) starts a new game.
- Switched-off topic ids persist in localStorage `nclex-solitaire:excluded-topics`; GET /api/deal?exclude=id1,id2. <2 remaining → 400. Small decks (<28 cards) leave empty tableau columns.

## Missed-term review
- Terms whose per-card Hint button was clicked are tracked per game (the global Hints toggle is not counted).
- Win dialog shows "Review: terms you used a hint for"; pressing New game / applying the filter mid-game with ≥1 hinted term opens the "Review before the next game" dialog.

## Google Sheets import (owner's connected account)
- Sheet "NCLEX Solitaire Topics", tab `Topics`, columns: Category | Topic | Term | Clinical note | Key ("yes" marks the key; none → first term). backend/.env: SHEETS_CONNECTION_ID, TOPICS_SHEET_ID.
- GET /api/sheet {configured, sheet_url}; POST /api/groups/import-sheet → {imported_topics, imported_terms, skipped[], sheet_url}. REPLACES all topics (only if ≥2 valid topics; invalid topics are skipped and listed). Imported topics are custom=True. Topics page has "Import from Google Sheet" (confirm) + "Open sheet".
- Token via backend/lib/connectors.py (Emergent access-token, in-memory only).
