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
- topic_groups: {id, theme (NCLEX topic), words:[{text, theme, hint, is_key}], custom: bool, created_at}. Exactly one key term, 2-13 unique terms (text ≤80 chars, theme ≤40, hint ≤80). Seeded with 24 built-in NCLEX topics / 171 terms on startup if empty (backend/lib/bank.py).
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

## Learning progress (streaks, mastery, weak topics)
- POST /api/games also takes topic_results[{theme, cards, hints_used, completed}] (hints_used = per-card Hint clicks in that topic) and tz (IANA); server stores `day` (YYYY-MM-DD in that tz).
- GET /api/progress?tz= → {current_streak, best_streak, won_today, mastery_target:3, topics[{theme, games, cards_dealt, hints_used, hint_rate, clean_completions, mastered}] weakest first}. Stats are keyed by topic NAME (survive sheet re-imports).
- Streak = consecutive local days with ≥1 WON game; stays alive through today until midnight if yesterday was a win day.
- Mastered = topic completed with 0 hints in ≥3 games.
- GET /api/deal?weak=true: topics sorted by hint rate (highest first) fill the deal; 400 if no topic has hints yet. Play button "Practice weak topics" (disabled until some hint data), shows "Weak-topic practice" badge; Play again in the win dialog keeps the mode.
- Stats page: Win streak card, Mastered topics card (+ progress x/3), Weakest topics card.

## Mastery celebration
- When a topic's base completes during play with 0 per-card hints in that topic, and /api/progress says it has mastery_target-1 clean completions and isn't mastered yet, a "Topic mastered" dialog (badge pop + spark burst + every term with its note) opens instead of the "Topic complete" toast. Several in one game are queued; the win dialog waits until they're dismissed. A per-game ref stops undo/redo from re-celebrating.

## Mastered topic rest
- Topic filter popover has "Skip mastered topics" (localStorage `nclex-solitaire:skip-mastered`). Normal deals send `skip_mastered=true`; weak-topic practice ignores it. Backend drops topics with ≥3 clean completions, but if that leaves <2 topics it deals them anyway. Filter button shows "−N mastered" when active.

## Mastery refresher
- With skip_mastered on (normal games only), the mastered topic with the oldest last-dealt date (latest game containing it in topic_results) is dealt again once it has rested ≥14 days (lib/progress.py REFRESH_AFTER, refresher_due): max one per deal, guaranteed a slot. Dealing it in a recorded game resets its rest. Play toolbar shows "Refresher: <topic>" badge for mastered topics in such a deal.

## Card text fitting (PlayingCard.tsx)
- Card is a CSS size container; term and note font = min(desktop max, size where the LONGEST single word fits the card width), measured exactly with canvas in the app font, so words never split mid-word (multi-word text wraps between words). Face-up cards use min-height and grow for long notes; only the top card of a pile/waste renders its note, so covered cards never peek out.

## Card look (latest)
- No crowns in the game UI. Key cards: gilded gradient frame + inner rule + corner diamonds + gold glow (.card-key in index.css); their top line shows the TOPIC name (GameCard.topic), the middle shows the term, "KEY" below. Other cards' top line repeats the term.
- Foundations: header always shows the topic (wraps, never truncated) + check icon when complete; listed terms wrap; no bold / highlight on the latest card. Empty base shows "key card".

## Card fields: Theme / Text / Hint (renamed from Term / Clinical note)
- DB words: {text, theme, hint, is_key}. Old docs with `term` are migrated on startup (seed_default_groups). NOTE: TopicGroup.theme is the TOPIC name; Word.theme is the per-card theme.
- Sheet columns: Category | Topic | Theme | Text | Hint | Key (range A1:F2000). Old headers "Term"/"Clinical note" still accepted.
- Card top line = card theme; empty theme falls back to topic (key card) or the card's text. Foundations list each card as theme line (small, muted; only if set) above its text.
- Editor columns: Key | Theme | Text | Hint.

## Covered cards in tableau stacks
- PlayingCard `covered` prop (tableau cards under another card, and drag-ghost cards under another): if the top line differs from the text (card has a theme, or key card showing its topic), the strip shows 2 lines — top label + text (bold, single line, fitted) — and the stack offset for that card is 42px (UP_OFFSET_TWO_LINES) instead of 30. Covered cards hide their middle (invisible) and the KEY label so nothing peeks below the strip on short phone cards.

## TESTING WARNING
- Clicking "New game" / applying the topic filter mid-game RECORDS an abandoned game (and topic_results → mastery/streaks) in the owner's real stats. Browser tests must reload the page instead, or block POST /api/games (page.route). The owner's real games carry tz "America/Phoenix"; headless tests send "UTC".

## Long text (Text & Hint up to 80 chars)
- Top label, covered-strip text, middle text and hint all wrap between words (font fitted so the longest word fits the card width). Covered cards report their strip height (PlayingCard onStripHeight + ResizeObserver); pileTops(pile, stripH) uses max(30, strip+8). The bottom card of each tableau column is position:relative (marginTop = its top) so tall cards stretch the column instead of overlapping the help text.

## Foundation collapse/expand + topic-complete window
- Foundation piles show only their top card by default; a small button in the pile header's top-right (foundation-expand-{i} / foundation-collapse-{i}, chevrons icon, only when the pile has 2+ cards) toggles showing every card. Expanded state is per pile, reset on each new deal.
- Completing a foundation opens a "Topic complete" window (topic-complete-dialog) styled like the mastery window: green check badge + spark burst, topic name, every card (theme / text / hint). A completion that also masters the topic shows only the "Topic mastered" window. Windows queue; the win dialog waits until they're closed. (Replaced the old sonner toast.)
