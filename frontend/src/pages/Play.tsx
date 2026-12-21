import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, BookOpenCheck, ChevronsDownUp, ChevronsUpDown, RefreshCw, CheckCircle2, Target as TargetIcon, Clock, Eye, EyeOff, Footprints, Layers, Palette, RotateCcw, Shuffle, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { apiGet, apiPost } from "@/lib/api";
import { PLAYER_TZ, type GameResult, type GameResultCreate, type Progress, type TopicGroup } from "@/lib/types";
import {
  GROUP_COLORS,
  canDrop,
  dealGame,
  drawStock,
  findAutoTarget,
  formatTime,
  foundationCount,
  moveCards,
  pickCards,
  type GameCard,
  type GameState,
  type Source,
  type Target,
} from "@/lib/solitaire";
import PlayingCard, { hasTwoLineStrip } from "@/components/PlayingCard";
import TopicFilter from "@/components/TopicFilter";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface DragState {
  src: Source;
  cards: GameCard[];
  dx: number;
  dy: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
  moved: boolean;
}

const DOWN_OFFSET = 16;
const UP_OFFSET = 30;
const UP_OFFSET_TWO_LINES = 42; // first-render guess for a covered card showing theme + text
const STRIP_GAP = 8; // breathing room between a covered card's strip and the card on top

/** Card tops in a pile. Face-up covered cards leave room for their measured strip (it can wrap onto several lines). */
function pileTops(pile: GameCard[], stripH: Record<string, number> = {}): number[] {
  const tops: number[] = [];
  let y = 0;
  for (const c of pile) {
    tops.push(y);
    if (!c.faceUp) y += DOWN_OFFSET;
    else {
      const h = stripH[c.id];
      y += h ? Math.max(UP_OFFSET, Math.ceil(h) + STRIP_GAP) : hasTwoLineStrip(c) ? UP_OFFSET_TWO_LINES : UP_OFFSET;
    }
  }
  return tops;
}

function parseTarget(attr: string | null): Target | null {
  if (!attr) return null;
  const [kind, n] = attr.split(":");
  if (kind === "tableau" || kind === "foundation") return { kind, pile: Number(n) };
  return null;
}

function GroupWordList({ group }: { group: TopicGroup }) {
  return (
    <ul className="space-y-1">
      {group.words.map((w) => (
        <li key={w.text} className="flex items-baseline justify-between gap-4 text-sm">
          <span className="flex items-center gap-1 font-semibold text-paper">
            {w.text}
          </span>
          <span className="text-right italic text-emerald-200/70">{w.hint}</span>
        </li>
      ))}
    </ul>
  );
}

const EXCLUDED_KEY = "nclex-solitaire:excluded-topics";
const SKIP_MASTERED_KEY = "nclex-solitaire:skip-mastered";

function loadExcluded(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(EXCLUDED_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Terms whose Hint the player opened this game: a short study list. */
function MissedTermsList({ cards, groups }: { cards: GameCard[]; groups: TopicGroup[] }) {
  const theme = new Map(groups.map((g) => [g.id, g.theme]));
  return (
    <ul className="space-y-1.5" data-testid="missed-terms-list">
      {cards.map((c) => (
        <li key={c.id} className="rounded-lg border border-ochre/20 bg-ochre/5 px-3 py-2" data-testid={`missed-term-${c.id}`}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-semibold text-paper">{c.word}</span>
            <span className="font-mono text-[10px] uppercase tracking-widest text-ochre/80">{theme.get(c.groupId) ?? ""}</span>
          </div>
          <p className="text-sm italic text-emerald-200/80">{c.hint || "—"}</p>
        </li>
      ))}
    </ul>
  );
}

export default function Play({ active = true }: { active?: boolean }) {
  const qc = useQueryClient();
  const [dealN, setDealN] = useState(0);
  const [excluded, setExcluded] = useState<string[]>(loadExcluded);
  const [weak, setWeak] = useState(false);
  const [skipMastered, setSkipMastered] = useState(() => localStorage.getItem(SKIP_MASTERED_KEY) === "1");
  const progressQ = useQuery({ queryKey: ["progress"], queryFn: () => apiGet<Progress>(`/progress?tz=${encodeURIComponent(PLAYER_TZ)}`) });
  const hasWeak = !progressQ.isError && !!progressQ.data?.topics.some((t) => t.hint_rate > 0);
  const deal = useQuery({
    queryKey: ["deal", dealN, excluded.join(","), weak, skipMastered],
    queryFn: () => {
      const q = new URLSearchParams();
      if (excluded.length) q.set("exclude", excluded.join(","));
      if (weak) q.set("weak", "true");
      else if (skipMastered) q.set("skip_mastered", "true"); // normal games only
      const qs = q.toString();
      return apiGet<TopicGroup[]>(qs ? `/deal?${qs}` : "/deal");
    },
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: 0,
  });

  const [game, setGame] = useState<GameState | null>(null);
  const [history, setHistory] = useState<GameState[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [finished, setFinished] = useState(false);
  const [winOpen, setWinOpen] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [showColor, setShowColor] = useState(false);
  const [revealed, setRevealed] = useState<Map<string, GameCard>>(() => new Map());
  const reveal = (c: GameCard) => setRevealed((r) => new Map(r).set(c.id, c));
  const [review, setReview] = useState<{ cards: GameCard[]; groups: TopicGroup[] } | null>(null);
  const missed = useMemo(() => [...revealed.values()], [revealed]);
  // topic-complete / topic-mastered windows, shown one after another
  const [celebrate, setCelebrate] = useState<{ group: TopicGroup; kind: "complete" | "mastered" }[]>([]);
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set()); // foundation piles showing every card
  const celebrated = useRef<Set<string>>(new Set());
  const [stripH, setStripH] = useState<Record<string, number>>({});
  const reportStrip = useCallback(
    (id: string, h: number) => setStripH((m) => (Math.abs((m[id] ?? 0) - h) < 0.5 ? m : { ...m, [id]: h })),
    [],
  ); // per game, so undo + redo can't celebrate twice
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const lastTap = useRef<{ id: string; t: number } | null>(null);

  const groups = useMemo(() => deal.data ?? [], [deal.data]);
  const groupIndex = useMemo(() => new Map(groups.map((g, i) => [g.id, i])), [groups]);
  const totalCards = useMemo(() => groups.reduce((n, g) => n + g.words.length, 0), [groups]);

  useEffect(() => {
    if (!deal.data) return;
    setGame(dealGame(deal.data));
    setHistory([]);
    setSeconds(0);
    setFinished(false);
    setWinOpen(false);
    setRevealed(new Map());
    celebrated.current = new Set();
    setExpanded(new Set());
  }, [deal.data]);

  const started = (game?.moves ?? 0) > 0;
  useEffect(() => {
    if (!started || finished || !active) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [started, finished, active]);

  const record = useMutation({
    mutationFn: (body: GameResultCreate) => apiPost<GameResult>("/games", body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["stats"] });
      qc.invalidateQueries({ queryKey: ["games"] });
      qc.invalidateQueries({ queryKey: ["progress"] });
    },
    onError: () => toast.error("Could not save the game result"),
  });

  const resultBody = (g: GameState, won: boolean): GameResultCreate => ({
    won,
    moves: g.moves,
    seconds,
    card_count: totalCards,
    group_count: groups.length,
    cards_in_foundations: foundationCount(g),
    themes: groups.map((x) => x.theme),
    topic_results: groups.map((x) => ({
      theme: x.theme,
      cards: x.words.length,
      hints_used: missed.filter((c) => c.groupId === x.id).length,
      completed: g.foundations.some((f) => f.groupId === x.id && f.cards.length === x.words.length),
    })),
    tz: PLAYER_TZ,
  });

  const commit = (next: GameState | null) => {
    if (!next || !game || finished) return false;
    setHistory((h) => [...h, game]);
    setGame(next);
    next.foundations.forEach((f, i) => {
      if (!f.groupId) return;
      const g = groups[groupIndex.get(f.groupId) ?? -1];
      if (g && f.cards.length === g.words.length && game.foundations[i].cards.length < g.words.length) {
        // the 3rd no-hint completion of a topic masters it (same rule as /api/progress)
        const p = progressQ.isError ? undefined : progressQ.data;
        const tp = p?.topics.find((t) => t.theme === g.theme);
        const clean = !missed.some((c) => c.groupId === g.id);
        if (p && clean && !tp?.mastered && !celebrated.current.has(g.id) && (tp?.clean_completions ?? 0) + 1 >= p.mastery_target) {
          celebrated.current.add(g.id);
          setCelebrate((list) => [...list, { group: g, kind: "mastered" }]);
          return; // mastering replaces the plain "topic complete" window
        }
        setCelebrate((list) => [...list, { group: g, kind: "complete" }]);
      }
    });
    if (foundationCount(next) === totalCards && totalCards > 0) {
      setFinished(true);
      setWinOpen(true);
      record.mutate(resultBody(next, true));
    }
    return true;
  };

  const newGame = (weakNext = false) => {
    if (game && started && !finished) record.mutate(resultBody(game, false));
    // leaving an unfinished game: show the terms they needed hints for before the next deal
    if (!finished && missed.length) setReview({ cards: missed, groups });
    setGame(null);
    setWeak(weakNext);
    setDealN((n) => n + 1);
  };

  const applyFilter = (next: string[], skip: boolean) => {
    localStorage.setItem(EXCLUDED_KEY, JSON.stringify(next));
    localStorage.setItem(SKIP_MASTERED_KEY, skip ? "1" : "0");
    setExcluded(next);
    setSkipMastered(skip);
    newGame();
  };

  const undo = () => {
    if (!history.length || finished) return;
    setGame(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  };

  // --- drag & drop (pointer events: mouse, pen and touch) ---
  const handleTap = (d: DragState) => {
    if (!game) return;
    const id = d.cards[0].id;
    const now = Date.now();
    const prev = lastTap.current;
    lastTap.current = { id, t: now };
    if (prev && prev.id === id && now - prev.t < 400) {
      lastTap.current = null;
      const t = findAutoTarget(game, d.src);
      if (t) commit(moveCards(game, d.src, t));
    }
  };

  const handleDrop = (d: DragState, x: number, y: number) => {
    if (!game) return;
    const points: [number, number][] = [
      [x, y],
      [x - d.dx + 30, y - d.dy + 14],
    ];
    for (const [px, py] of points) {
      for (const el of document.elementsFromPoint(px, py)) {
        const zone = (el as HTMLElement).closest?.("[data-drop]");
        const target = parseTarget(zone?.getAttribute("data-drop") ?? null);
        if (target && commit(moveCards(game, d.src, target))) return;
      }
    }
  };

  const handlers = useRef({ handleTap, handleDrop });
  handlers.current = { handleTap, handleDrop };

  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const moved = d.moved || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5;
      const nd = { ...d, x: e.clientX, y: e.clientY, moved };
      dragRef.current = nd;
      setDrag(nd);
    };
    const up = (e: PointerEvent) => {
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d) return;
      if (d.moved) handlers.current.handleDrop(d, e.clientX, e.clientY);
      else handlers.current.handleTap(d);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [dragging]);

  const startDrag = useCallback(
    (e: ReactPointerEvent<HTMLElement>, src: Source) => {
      if (!game || finished || e.button > 0) return;
      const cards = pickCards(game, src);
      if (!cards) return;
      e.preventDefault();
      const r = e.currentTarget.getBoundingClientRect();
      const d: DragState = {
        src,
        cards,
        dx: e.clientX - r.left,
        dy: e.clientY - r.top,
        x: e.clientX,
        y: e.clientY,
        sx: e.clientX,
        sy: e.clientY,
        moved: false,
      };
      dragRef.current = d;
      setDrag(d);
    },
    [game, finished],
  );

  const activeDrag = drag?.moved ? drag : null;
  const draggedIds = new Set(activeDrag?.cards.map((c) => c.id) ?? []);
  const isValidTarget = (t: Target) => !!activeDrag && !!game && canDrop(game, activeDrag.cards, t) &&
    !(activeDrag.src.kind === t.kind && "pile" in activeDrag.src && activeDrag.src.pile === t.pile);
  const colorOf = (c: GameCard) => groupIndex.get(c.groupId) ?? 0;

  const inBase = game ? foundationCount(game) : 0;
  // with mastered topics resting, any mastered topic in this deal is a refresher
  const refreshers = useMemo(() => {
    if (weak || !skipMastered || progressQ.isError || !progressQ.data) return [];
    const mastered = new Set(progressQ.data.topics.filter((t) => t.mastered).map((t) => t.theme));
    return groups.filter((g) => mastered.has(g.theme)).map((g) => g.theme);
  }, [weak, skipMastered, progressQ.isError, progressQ.data, groups]);

  return (
    <div className="mx-auto max-w-[1400px] px-3 pb-16 pt-5 md:px-6" hidden={!active} data-testid="play-page">
      {/* toolbar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Stat icon={<Footprints className="size-3.5" />} label="Moves" value={String(game?.moves ?? 0)} testid="game-moves-count" />
          <Stat icon={<Clock className="size-3.5" />} label="Time" value={formatTime(seconds)} testid="game-timer-display" />
          <Stat icon={<Layers className="size-3.5" />} label="Sorted" value={`${inBase}/${totalCards}`} testid="game-foundation-progress" />
          {refreshers.length > 0 && (
            <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-200" data-testid="refresher-badge" title="A mastered topic back after a rest, so it doesn't fade">
              <RefreshCw className="size-3.5" /> Refresher: {refreshers.join(", ")}
            </span>
          )}
          {weak && (
            <span className="flex items-center gap-1.5 rounded-full border border-ochre/40 bg-ochre/10 px-3 py-1.5 text-xs text-ochre" data-testid="weak-practice-badge">
              <TargetIcon className="size-3.5" /> Weak-topic practice
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={undo} disabled={!history.length || finished} data-testid="undo-move-button">
            <Undo2 /> Undo
          </Button>
          <Button
            variant={showHints ? "default" : "secondary"}
            size="sm"
            onClick={() => setShowHints((v) => !v)}
            data-testid="toggle-hints-mode-button"
          >
            {showHints ? <Eye /> : <EyeOff />} Hints
          </Button>
          <Button
            variant={showColor ? "default" : "secondary"}
            size="sm"
            onClick={() => setShowColor((v) => !v)}
            data-testid="toggle-color-hints-button"
          >
            <Palette /> Colour hints
          </Button>
          <TopicFilter
            excluded={excluded}
            onApply={applyFilter}
            skipMastered={skipMastered}
            masteredCount={progressQ.isError ? 0 : (progressQ.data?.topics.filter((t) => t.mastered).length ?? 0)}
          />
          <Button
            variant={weak ? "default" : "secondary"}
            size="sm"
            onClick={() => newGame(true)}
            disabled={!hasWeak}
            title={hasWeak ? "Deal mostly the topics where you open the most hints" : "Open a few hints in normal games first"}
            data-testid="practice-weak-topics-button"
          >
            <TargetIcon /> Practice weak topics
          </Button>
          <Button size="sm" onClick={() => newGame()} data-testid="new-game-button">
            <Shuffle /> New game
          </Button>
        </div>
      </div>

      {deal.isError ? (
        <div className="rounded-2xl border border-white/10 bg-panel/70 p-8 text-center" data-testid="deal-error">
          <p className="font-serif text-xl">Could not deal the game.</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Pick at least two topics with the Topics filter, or add topics in{" "}
            <Link to="/vocabulary" className="text-ochre underline">Topics</Link>, then try again.
          </p>
          <Button className="mt-4" onClick={() => deal.refetch()} data-testid="retry-deal-button">
            <RotateCcw /> Try again
          </Button>
        </div>
      ) : !game ? (
        <div className="flex h-[60vh] items-center justify-center text-muted-foreground" data-testid="deal-loading">
          Shuffling the cards…
        </div>
      ) : (
        <>
          {/* stock / waste / foundations */}
          <div className="mb-8 flex flex-wrap items-start gap-x-8 gap-y-4">
            <div className="flex shrink-0 items-start gap-3">
              <button
                type="button"
                onClick={() => commit(drawStock(game))}
                data-testid="solitaire-stock-pile"
                aria-label={`Stock, ${game.stock.length} cards`}
                className={cn(
                  "relative rounded-xl transition-transform duration-150 active:scale-95",
                  game.stock.length ? "card-back border border-black/30 shadow-lg ring-1 ring-inset ring-ochre/25" : "border-2 border-dashed border-white/15",
                )}
                style={{ width: "var(--card-w)", height: "var(--card-h)" }}
              >
                {game.stock.length ? (
                  <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/40 px-1.5 font-mono text-[10px] text-emerald-50" data-testid="stock-count">
                    {game.stock.length}
                  </span>
                ) : (
                  <RotateCcw className="mx-auto size-6 text-emerald-200/50" />
                )}
              </button>
              <div
                className="relative rounded-xl border-2 border-dashed border-white/10"
                style={{ width: "var(--card-w)", height: "var(--card-h)" }}
                data-testid="solitaire-waste-pile"
              >
                {game.waste.slice(-2).map((c, i, arr) => {
                  const isTop = i === arr.length - 1;
                  return (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      colorIdx={colorOf(c)}
                      showColor={showColor}
                      showHints={showHints && isTop}
                      revealed={isTop && revealed.has(c.id)}
                      onHint={() => reveal(c)}
                      hidden={draggedIds.has(c.id)}
                      style={{ top: -2, left: -2, zIndex: i }}
                      onPointerDown={isTop ? (e) => startDrag(e, { kind: "waste" }) : undefined}
                    />
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-start gap-2.5 md:gap-3" data-testid="foundation-row">
              {game.foundations.map((f, i) => {
                const g = f.groupId ? groups[groupIndex.get(f.groupId) ?? 0] : null;
                const complete = !!g && f.cards.length === g.words.length;
                const top = f.cards[f.cards.length - 1];
                const color = g ? GROUP_COLORS[(groupIndex.get(g.id) ?? 0) % GROUP_COLORS.length] : null;
                const target: Target = { kind: "foundation", pile: i };
                return (
                  <div key={i} className="flex flex-col items-center gap-1">
                    <div
                      data-drop={`foundation:${i}`}
                      data-testid={`foundation-slot-${i}`}
                      className={cn(
                        "relative rounded-xl transition-[outline-color] duration-150",
                        !top && "border-2 border-dashed border-ochre/25 bg-[#0F261F]",
                        complete && "animate-complete-glow",
                        !top && isValidTarget(target) && "drop-hint",
                      )}
                      style={{ width: "var(--card-w)", minHeight: "var(--card-h)" }}
                    >
                      {!top || !g || !color ? (
                        <div className="flex flex-col items-center justify-center gap-1 text-ochre/40" style={{ height: "calc(var(--card-h) - 4px)" }}>
                          <span className="font-mono text-[9px] uppercase tracking-widest">key card</span>
                        </div>
                      ) : (
                        <div
                          className="flex flex-col overflow-hidden rounded-xl bg-paper text-ink shadow-md"
                          style={{ minHeight: "var(--card-h)", boxShadow: `inset 0 0 0 2px ${color.border}` }}
                          data-testid={complete ? `foundation-complete-${i}` : `foundation-pile-${i}`}
                        >
                          <div
                            className="flex min-h-[20px] shrink-0 items-center justify-between gap-1 px-1.5 py-0.5 font-sans text-[10px] font-semibold leading-tight md:text-[11px]"
                            style={{ backgroundColor: color.pill, color: color.text, borderBottom: `2px solid ${color.border}` }}
                          >
                            <span className="min-w-0 break-words" data-testid={`foundation-header-${i}`}>{g.theme}</span>
                            <span className="flex shrink-0 items-center gap-0.5">
                              {complete && <CheckCircle2 className="size-3.5 shrink-0 text-[#1B6B48]" />}
                              {f.cards.length > 1 && (
                                <button
                                  type="button"
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={() =>
                                    setExpanded((s) => {
                                      const n = new Set(s);
                                      if (n.has(i)) n.delete(i);
                                      else n.add(i);
                                      return n;
                                    })
                                  }
                                  className="flex size-4 items-center justify-center rounded transition-colors duration-150 hover:bg-black/10"
                                  aria-label={expanded.has(i) ? "Show only the top card" : "Show all cards in this pile"}
                                  title={expanded.has(i) ? "Collapse" : "Show all cards"}
                                  data-testid={expanded.has(i) ? `foundation-collapse-${i}` : `foundation-expand-${i}`}
                                >
                                  {expanded.has(i) ? <ChevronsDownUp className="size-3.5" /> : <ChevronsUpDown className="size-3.5" />}
                                </button>
                              )}
                            </span>
                          </div>
                          <ol className="flex flex-col py-0.5">
                            {f.cards.map((c, ci) => {
                              const isTop = ci === f.cards.length - 1;
                              if (!isTop && !expanded.has(i)) return null; // collapsed: only the top card shows
                              const draggable = isTop && !complete;
                              return (
                                <li
                                  key={c.id}
                                  data-testid={`foundation-${i}-word-${ci}`}
                                  onPointerDown={draggable ? (e) => startDrag(e, { kind: "foundation", pile: i }) : undefined}
                                  className={cn(
                                    "select-none px-1.5 py-[2px] leading-tight transition-opacity duration-150",
                                    ci > 0 && expanded.has(i) && "border-t border-black/5",
                                    draggable && "cursor-grab touch-none",
                                    draggedIds.has(c.id) && "opacity-25",
                                  )}
                                >
                                  {c.theme && (
                                    <span className="block break-words text-[9px] leading-tight text-[#6B7C75]" data-testid={`foundation-${i}-theme-${ci}`}>
                                      {c.theme}
                                    </span>
                                  )}
                                  <span className="flex w-full min-w-0 items-center gap-1 text-[11px] md:text-[12px]">
                                    <span className="min-w-0 break-words">{c.word}</span>
                                  </span>
                                  {showHints && (
                                    <span className="block break-words text-[9px] italic leading-tight text-[#4D635B]" data-testid={`foundation-${i}-hint-${ci}`}>{c.hint}</span>
                                  )}
                                </li>
                              );
                            })}
                          </ol>
                        </div>
                      )}
                    </div>
                    <span
                      className="font-mono text-[10px] tracking-wider"
                      style={{ color: color ? color.border : "rgba(162,195,185,0.4)" }}
                      data-testid={`foundation-count-${i}`}
                    >
                      {g ? `${f.cards.length}/${g.words.length}` : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* tableau */}
          <div className="grid justify-start gap-2 md:gap-3.5" style={{ gridTemplateColumns: "repeat(7, var(--card-w))" }}>
            {game.tableau.map((pile, pi) => {
              const tops = pileTops(pile, stripH);
              const height = pile.length ? `calc(var(--card-h) + ${tops[tops.length - 1]}px + 24px)` : "calc(var(--card-h) + 24px)";
              const target: Target = { kind: "tableau", pile: pi };
              return (
                <div
                  key={pi}
                  data-drop={`tableau:${pi}`}
                  data-testid={`tableau-column-${pi}`}
                  className={cn("relative rounded-xl", !pile.length && isValidTarget(target) && "drop-hint")}
                  style={{ minHeight: height }}
                >
                  <div
                    className="absolute left-0 top-0 rounded-xl border-2 border-dashed border-white/10"
                    style={{ width: "var(--card-w)", height: "var(--card-h)" }}
                  />
                  {pile.map((c, ci) => (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      colorIdx={colorOf(c)}
                      showColor={showColor}
                      showHints={showHints && ci === pile.length - 1}
                      revealed={ci === pile.length - 1 && revealed.has(c.id)}
                      onHint={() => reveal(c)}
                      hidden={draggedIds.has(c.id)}
                      // the bottom card stays in normal flow so a tall card (long text/hint) stretches its column
                      className={cn("animate-deal-in", ci === pile.length - 1 && "relative")}
                      covered={ci < pile.length - 1}
                      onStripHeight={reportStrip}
                      style={
                        ci === pile.length - 1
                          ? { marginTop: tops[ci], zIndex: ci, animationDelay: `${(pi + ci) * 25}ms` }
                          : { top: tops[ci], zIndex: ci, animationDelay: `${(pi + ci) * 25}ms` }
                      }
                      onPointerDown={c.faceUp ? (e) => startDrag(e, { kind: "tableau", pile: pi, index: ci }) : undefined}
                    />
                  ))}
                </div>
              );
            })}
          </div>

          <p className="mt-6 max-w-xl text-xs leading-relaxed text-emerald-200/50" data-testid="board-help-text">
            Drag a card onto another term from the <b className="text-emerald-100/80">same NCLEX topic</b> to stack it. Each base starts with its{" "}
            key card (the one with the gold frame). Double-click a card to send it home. Hover a card and click <b className="text-ochre/90">Hint</b> to see its clinical note.
          </p>
        </>
      )}

      {/* drag overlay */}
      {activeDrag && (
        <div
          className="pointer-events-none fixed z-50"
          style={{ left: activeDrag.x - activeDrag.dx, top: activeDrag.y - activeDrag.dy, width: "var(--card-w)" }}
          data-testid="drag-overlay"
        >
          {(() => {
            const tops = pileTops(activeDrag.cards, stripH);
            return activeDrag.cards.map((c, i) => (
              <PlayingCard
                key={c.id}
                card={c}
                colorIdx={colorOf(c)}
                showColor={showColor}
                covered={i < activeDrag.cards.length - 1}
                className="scale-105 shadow-2xl"
                style={{ top: tops[i], zIndex: i, transform: "rotate(2deg) scale(1.05)" }}
              />
            ));
          })()}
        </div>
      )}

      <Dialog open={celebrate.length > 0} onOpenChange={(o) => !o && setCelebrate((l) => l.slice(1))}>
        <DialogContent
          className="max-h-[85vh] overflow-y-auto border-ochre/40 bg-[#153028] sm:max-w-md"
          data-testid={celebrate[0]?.kind === "mastered" ? "mastery-celebration-dialog" : "topic-complete-dialog"}
        >
          {celebrate[0] && (() => {
            const { group: cg, kind } = celebrate[0];
            const mastered = kind === "mastered";
            return (
              <>
                <div className="relative mx-auto mt-2 flex size-24 items-center justify-center" aria-hidden>
                  {Array.from({ length: 12 }, (_, k) => {
                    const a = (k / 12) * Math.PI * 2;
                    return (
                      <span
                        key={`${cg.id}-${kind}-${k}`}
                        className="mastery-spark absolute size-2 rounded-full"
                        style={{
                          backgroundColor: k % 2 ? "#E5A84B" : "#4ADE80",
                          ["--bx" as string]: `${Math.cos(a) * 70}px`,
                          ["--by" as string]: `${Math.sin(a) * 70}px`,
                          animationDelay: `${150 + (k % 3) * 60}ms`,
                        }}
                      />
                    );
                  })}
                  <div
                    className={cn(
                      "animate-mastery-pop flex size-20 items-center justify-center rounded-full",
                      mastered
                        ? "bg-ochre text-[#2B1900] shadow-[0_0_40px_rgba(229,168,75,0.55)]"
                        : "bg-emerald-400 text-[#06301C] shadow-[0_0_40px_rgba(74,222,128,0.45)]",
                    )}
                  >
                    {mastered ? <Award className="size-10" strokeWidth={2.2} /> : <CheckCircle2 className="size-10" strokeWidth={2.2} />}
                  </div>
                </div>
                <DialogHeader className="text-center">
                  <p className={cn("font-mono text-[10px] uppercase tracking-widest", mastered ? "text-ochre" : "text-emerald-300")}>
                    {mastered ? "Topic mastered" : "Topic complete"}
                  </p>
                  <DialogTitle className="font-serif text-3xl text-paper" data-testid={mastered ? "mastery-topic-name" : "complete-topic-name"}>
                    {cg.theme}
                  </DialogTitle>
                  <DialogDescription>
                    {mastered
                      ? "Finished with no hints for the 3rd time. One last look at every card:"
                      : `All ${cg.words.length} cards sorted. Here's the whole topic:`}
                  </DialogDescription>
                </DialogHeader>
                <ul className="space-y-1" data-testid={mastered ? "mastery-terms-list" : "complete-terms-list"}>
                  {cg.words.map((w, k) => (
                    <li
                      key={w.text}
                      className="animate-term-rise flex items-baseline justify-between gap-4 border-b border-white/5 py-1 text-sm"
                      style={{ animationDelay: `${400 + k * 70}ms` }}
                    >
                      <span className="min-w-0">
                        {w.theme && <span className="block text-[10px] uppercase tracking-wider text-emerald-300/70">{w.theme}</span>}
                        <span className="font-semibold text-paper">{w.text}</span>
                      </span>
                      <span className="max-w-[55%] text-right italic text-emerald-200/70">{w.hint}</span>
                    </li>
                  ))}
                </ul>
                <DialogFooter>
                  <Button onClick={() => setCelebrate((l) => l.slice(1))} data-testid={mastered ? "mastery-continue-button" : "complete-continue-button"}>
                    {celebrate.length > 1 ? "Next topic" : "Keep playing"}
                  </Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={winOpen && celebrate.length === 0} onOpenChange={setWinOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto border-white/10 bg-[#153028] sm:max-w-2xl" data-testid="solitaire-win-dialog">
          <DialogHeader>
            <DialogTitle className="font-serif text-3xl text-paper">You passed!</DialogTitle>
            <DialogDescription>
              {game?.moves ?? 0} moves · {formatTime(seconds)} · {groups.length} NCLEX topics
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-ochre/25 bg-black/15 p-3" data-testid="win-missed-terms">
            <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-ochre">
              <BookOpenCheck className="size-3.5" /> Review: terms you used a hint for ({missed.length})
            </p>
            {missed.length ? (
              <MissedTermsList cards={missed} groups={groups} />
            ) : (
              <p className="text-sm text-emerald-200/70" data-testid="win-no-missed-terms">No hints used. Nice work!</p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {groups.map((g) => (
              <div key={g.id} className="rounded-xl border border-white/10 bg-black/15 p-3">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-ochre">“{g.theme}”</p>
                <GroupWordList group={g} />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button onClick={() => newGame(weak)} data-testid="win-play-again-button">
              <Shuffle /> Play again
            </Button>
            <Link to="/stats" className={buttonVariants({ variant: "secondary" })} data-testid="win-view-stats-link">
              View stats
            </Link>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={review !== null} onOpenChange={(o) => !o && setReview(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto border-white/10 bg-[#153028] sm:max-w-lg" data-testid="missed-terms-dialog">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-serif text-2xl text-paper">
              <BookOpenCheck className="size-5 text-ochre" /> Review before the next game
            </DialogTitle>
            <DialogDescription>You opened a hint for {review?.cards.length ?? 0} {review?.cards.length === 1 ? "term" : "terms"} last game.</DialogDescription>
          </DialogHeader>
          {review && <MissedTermsList cards={review.cards} groups={review.groups} />}
          <DialogFooter>
            <Button onClick={() => setReview(null)} data-testid="missed-terms-close-button">
              Got it, keep playing
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ icon, label, value, testid }: { icon: React.ReactNode; label: string; value: string; testid: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-panel/60 px-3 py-1.5 backdrop-blur">
      <span className="text-ochre">{icon}</span>
      <span className="font-mono text-[10px] uppercase tracking-widest text-emerald-200/60">{label}</span>
      <span className="font-mono text-sm font-medium text-paper" data-testid={testid}>
        {value}
      </span>
    </div>
  );
}
