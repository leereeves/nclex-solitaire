import type { TopicGroup } from "@/lib/types";

export interface GameCard {
  id: string;
  word: string;
  hint: string;
  groupId: string;
  topic: string; // the card's topic (TopicGroup.theme)
  theme: string; // the card's own theme; shown on its top line and above its text in a base
  isKey: boolean;
  faceUp: boolean;
}

export interface Foundation {
  groupId: string | null;
  cards: GameCard[];
}

export interface GameState {
  tableau: GameCard[][];
  stock: GameCard[];
  waste: GameCard[];
  foundations: Foundation[];
  moves: number;
}

export type Source =
  | { kind: "tableau"; pile: number; index: number }
  | { kind: "waste" }
  | { kind: "foundation"; pile: number };

export type Target = { kind: "tableau"; pile: number } | { kind: "foundation"; pile: number };

export const GROUP_COLORS = [
  { border: "#10B981", pill: "#D1FAE5", text: "#065F46" },
  { border: "#F59E0B", pill: "#FEF3C7", text: "#92400E" },
  { border: "#F43F5E", pill: "#FFE4E6", text: "#9F1239" },
  { border: "#0EA5E9", pill: "#E0F2FE", text: "#075985" },
  { border: "#A855F7", pill: "#F3E8FF", text: "#6B21A8" },
  { border: "#EA580C", pill: "#FFEDD5", text: "#9A3412" },
  { border: "#6366F1", pill: "#E0E7FF", text: "#3730A3" },
  { border: "#14B8A6", pill: "#CCFBF1", text: "#115E59" },
  { border: "#EC4899", pill: "#FCE7F3", text: "#9D174D" },
  { border: "#84CC16", pill: "#ECFCCB", text: "#3F6212" },
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function dealGame(groups: TopicGroup[]): GameState {
  const cards: GameCard[] = groups.flatMap((g) =>
    g.words.map((w, i) => ({
      id: `${g.id}-${i}`,
      word: w.text,
      hint: w.hint,
      groupId: g.id,
      topic: g.theme,
      theme: w.theme ?? "",
      isKey: w.is_key,
      faceUp: false,
    })),
  );
  const deck = shuffle(cards);
  const tableau: GameCard[][] = [];
  let p = 0;
  for (let i = 0; i < 7; i++) {
    const pile = deck.slice(p, p + i + 1);
    p += i + 1;
    if (pile.length) pile[pile.length - 1] = { ...pile[pile.length - 1], faceUp: true };
    tableau.push(pile);
  }
  return {
    tableau,
    stock: deck.slice(p),
    waste: [],
    foundations: groups.map(() => ({ groupId: null, cards: [] })),
    moves: 0,
  };
}

/** Cards that would move when picking up from `src`, or null if not pickable. */
export function pickCards(s: GameState, src: Source): GameCard[] | null {
  if (src.kind === "waste") return s.waste.length ? [s.waste[s.waste.length - 1]] : null;
  if (src.kind === "foundation") {
    const f = s.foundations[src.pile].cards;
    return f.length ? [f[f.length - 1]] : null;
  }
  const pile = s.tableau[src.pile];
  const run = pile.slice(src.index);
  if (!run.length || !run.every((c) => c.faceUp)) return null;
  return run;
}

export function canDrop(s: GameState, cards: GameCard[], target: Target): boolean {
  const first = cards[0];
  if (target.kind === "foundation") {
    // a whole run of synonyms can go home at once; an empty base needs the key card in the run
    if (!cards.every((c) => c.groupId === first.groupId)) return false;
    const f = s.foundations[target.pile];
    if (f.groupId === null) return cards.some((c) => c.isKey);
    return f.groupId === first.groupId;
  }
  const pile = s.tableau[target.pile];
  if (!pile.length) return true;
  const top = pile[pile.length - 1];
  return top.faceUp && top.groupId === first.groupId;
}

function sameSpot(src: Source, target: Target): boolean {
  return src.kind === target.kind && "pile" in src && src.pile === target.pile;
}

export function moveCards(s: GameState, src: Source, target: Target): GameState | null {
  const cards = pickCards(s, src);
  if (!cards || sameSpot(src, target) || !canDrop(s, cards, target)) return null;
  const next: GameState = {
    tableau: s.tableau.map((p) => [...p]),
    stock: [...s.stock],
    waste: [...s.waste],
    foundations: s.foundations.map((f) => ({ groupId: f.groupId, cards: [...f.cards] })),
    moves: s.moves + 1,
  };
  // remove from source
  if (src.kind === "waste") next.waste.pop();
  else if (src.kind === "foundation") {
    const f = next.foundations[src.pile];
    f.cards.pop();
    if (!f.cards.length) f.groupId = null;
  } else {
    const pile = next.tableau[src.pile];
    pile.splice(src.index);
    const last = pile.length - 1;
    if (last >= 0 && !pile[last].faceUp) pile[last] = { ...pile[last], faceUp: true };
  }
  // add to target
  if (target.kind === "foundation") {
    const f = next.foundations[target.pile];
    f.groupId = cards[0].groupId;
    // key card goes in first so it sits at the bottom of the base
    f.cards.push(...cards.filter((c) => c.isKey), ...cards.filter((c) => !c.isKey));
  } else {
    next.tableau[target.pile].push(...cards);
  }
  return next;
}

export function drawStock(s: GameState): GameState | null {
  if (!s.stock.length && !s.waste.length) return null;
  if (!s.stock.length) {
    return {
      ...s,
      stock: [...s.waste].reverse().map((c) => ({ ...c, faceUp: false })),
      waste: [],
      moves: s.moves + 1,
    };
  }
  const stock = [...s.stock];
  const card = stock.pop()!;
  return { ...s, stock, waste: [...s.waste, { ...card, faceUp: true }], moves: s.moves + 1 };
}

/** Best automatic destination for a double-tapped card: foundation first, then a matching tableau pile. */
export function findAutoTarget(s: GameState, src: Source): Target | null {
  const cards = pickCards(s, src);
  if (!cards) return null;
  if (src.kind !== "foundation") {
    const fi = s.foundations.findIndex((f) => f.groupId === cards[0].groupId);
    if (fi >= 0) return { kind: "foundation", pile: fi };
    if (cards.some((c) => c.isKey)) {
      const empty = s.foundations.findIndex((f) => f.groupId === null);
      if (empty >= 0) return { kind: "foundation", pile: empty };
    }
  }
  for (let i = 0; i < 7; i++) {
    const t: Target = { kind: "tableau", pile: i };
    const pile = s.tableau[i];
    if (pile.length && !sameSpot(src, t) && canDrop(s, cards, t)) return t;
  }
  return null;
}

export function foundationCount(s: GameState): number {
  return s.foundations.reduce((n, f) => n + f.cards.length, 0);
}

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}
