import { useLayoutEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { GROUP_COLORS, type GameCard } from "@/lib/solitaire";
import { cn } from "@/lib/utils";

interface Props {
  card: GameCard;
  colorIdx?: number;
  showColor?: boolean;
  showHints?: boolean;
  revealed?: boolean;
  onHint?: () => void;
  hidden?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onPointerDown?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  /** another card lies on top, so only the top strip shows: put the text in the strip too */
  covered?: boolean;
  /** covered cards: called with the strip's rendered height (px) whenever it changes */
  onStripHeight?: (id: string, height: number) => void;
}

// ---- fit-to-width text: the longest single word must fit the card, so words never split mid-word ----
// Words are measured exactly with a canvas in the app's font; 100cqw = the card's width (container-type on the card).
const widthCache = new Map<string, number>();
let measureCtx: CanvasRenderingContext2D | null = null;
let fontFamily = "";

if (typeof document !== "undefined" && document.fonts) {
  // widths measured before the web font loaded are fallback-font widths: drop them once it's ready
  void document.fonts.ready.then(() => widthCache.clear());
}

/** Width of `word` in em for the given font style/weight (falls back to a generous estimate without canvas). */
function emWidth(word: string, style: "normal" | "italic", weight: number): number {
  const key = `${style}|${weight}|${word}`;
  const hit = widthCache.get(key);
  if (hit !== undefined) return hit;
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!fontFamily) fontFamily = getComputedStyle(document.body).fontFamily;
  let em = word.length * 0.64;
  if (measureCtx) {
    measureCtx.font = `${style} ${weight} 100px ${fontFamily}`;
    em = measureCtx.measureText(word).width / 100;
  }
  widthCache.set(key, em);
  return em;
}

/** min(max size, size at which the longest word exactly fills the card width minus `inset` px). */
function fitFontSize(
  text: string,
  maxPx: number,
  insetPx: number,
  style: "normal" | "italic",
  weight: number,
  singleLine = false,
): string {
  const words = singleLine ? [text] : text.split(/[\s-]+/).filter(Boolean);
  const longest = Math.max(0.5, ...words.map((w) => emWidth(w, style, weight)));
  return `min(${maxPx}px, calc((100cqw - ${insetPx}px) / ${(longest * 1.04).toFixed(3)}))`;
}

const termFontSize = (term: string) =>
  fitFontSize(term, term.length > 15 ? 11 : term.length > 12 ? 12 : term.length > 9 ? 14 : 16, 10, "normal", 700);
// Top label wraps between words when long; its longest word must fit. Inset = padding both sides (key cards: px-3 clears the corner ornaments).
const labelFontSize = (text: string, isKey: boolean) => fitFontSize(text, 11, isKey ? 28 : 14, "normal", 700);
/** Top line: the card's theme; cards without one fall back to the topic (key card) or their own text. */
const topLabel = (c: GameCard) => c.theme || (c.isKey ? c.topic : c.word);
/** Covered cards with a top line other than their text show the text as a 2nd line, so the stack needs more room. */
export const hasTwoLineStrip = (c: GameCard) => topLabel(c) !== c.word;
// covered strip: below the top label comes the card text (bold, up to 12px), wrapping between words if long
const stripTextFontSize = (text: string, isKey: boolean) => fitFontSize(text, 12, isKey ? 28 : 14, "normal", 700);
const hintFontSize = (hint: string) => fitFontSize(hint, hint.length > 32 ? 10 : 11, 18, "italic", 400);

export default function PlayingCard({
  card,
  colorIdx = 0,
  showColor,
  showHints,
  revealed,
  onHint,
  hidden,
  className,
  style,
  onPointerDown,
  covered,
  onStripHeight,
}: Props) {
  const color = GROUP_COLORS[colorIdx % GROUP_COLORS.length];
  // covered cards report their strip height so the stack can leave exactly enough room to read it
  const stripRef = useRef<HTMLDivElement>(null);
  const cardId = card.id;
  useLayoutEffect(() => {
    const el = stripRef.current;
    if (!covered || !onStripHeight || !el) return;
    const report = () => onStripHeight(cardId, el.offsetHeight);
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [covered, onStripHeight, cardId]);
  if (!card.faceUp) {
    return (
      <div
        data-testid={`card-element-${card.id}`}
        data-face="down"
        className={cn(
          "card-back absolute left-0 rounded-xl border border-black/30 shadow-md",
          "ring-1 ring-inset ring-ochre/25",
          className,
        )}
        style={{ width: "var(--card-w)", height: "var(--card-h)", ...style }}
      />
    );
  }
  return (
    <div
      data-testid={`card-element-${card.id}`}
      data-face="up"
      data-word={card.word}
      aria-label={`${card.word}, note: ${card.hint}${card.isKey ? ", key card" : ""}`}
      onPointerDown={onPointerDown}
      className={cn(
        "group absolute left-0 flex cursor-grab touch-none select-none flex-col overflow-hidden rounded-xl text-ink",
        "transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5",
        card.isKey ? "card-key border-2 border-transparent" : "border-[1.5px] border-black/10 bg-paper shadow-md hover:shadow-lg",
        hidden && "opacity-0",
        className,
      )}
      // face-up cards grow taller when the note needs more room (narrow phone cards), never cutting term or note
      style={{ width: "var(--card-w)", minHeight: "var(--card-h)", containerType: "inline-size", ...style }}
    >
      <div
        ref={stripRef}
        data-testid="card-strip"
        className={cn(
          "flex min-h-[22px] shrink-0 justify-between gap-1 py-1",
          covered && hasTwoLineStrip(card) ? "flex-col items-stretch justify-center gap-0.5" : "items-center",
          card.isKey ? "px-3" : "px-1.5",
        )}
        style={{ backgroundColor: showColor ? color.pill : "transparent", borderBottom: showColor ? `2px solid ${color.border}` : "1px solid rgba(0,0,0,0.06)" }}
      >
        <span
          data-testid="card-top-label"
          className="min-w-0 flex-1 whitespace-normal break-words font-sans font-bold leading-tight"
          style={{
            color: showColor ? color.text : card.isKey ? "#7A5000" : "#5C6B64",
            fontSize: labelFontSize(topLabel(card), card.isKey),
          }}
        >
          {topLabel(card)}
        </span>
        {covered && hasTwoLineStrip(card) && (
          <span
            data-testid="card-strip-text"
            className="min-w-0 whitespace-normal break-words font-sans font-bold leading-tight text-ink"
            style={{ fontSize: stripTextFontSize(card.word, card.isKey) }}
          >
            {card.word}
          </span>
        )}
      </div>
      {/* term is centred in whatever space the note leaves, so a long note pushes it up */}
      {/* covered: the strip already shows the text, so keep the middle from peeking out below it */}
      <div className={cn("flex flex-1 items-center justify-center px-1 py-0.5", covered && "invisible")}>
        <span
          data-testid="card-term"
          className="text-center font-sans font-bold leading-snug tracking-tight"
          style={{ fontSize: termFontSize(card.word), overflowWrap: "break-word" }}
        >
          {card.word}
        </span>
      </div>
      {card.isKey && !covered && (
        <div className="shrink-0 text-center font-mono text-[8px] uppercase tracking-[0.18em] text-[#7A5000] md:text-[9px]">
          key
        </div>
      )}
      {showHints || revealed ? (
        <div
          data-testid="card-hint"
          className={cn(
            "pointer-events-none mx-1 mb-1 mt-0.5 shrink-0 whitespace-normal break-words rounded-md bg-[#18362D] px-1 py-0.5 text-center italic leading-[1.2] text-emerald-50 animate-in fade-in duration-150",
          )}
          style={{ fontSize: hintFontSize(card.hint || "—") }}
        >
          {card.hint || "—"}
        </div>
      ) : onHint ? (
        <button
          type="button"
          data-testid="card-hint-button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onHint();
          }}
          className={cn(
            "mx-auto mb-1 mt-0.5 rounded-md border border-[#D4973B]/60 bg-[#FFF6DD] px-2 py-0.5 font-mono text-[9px] uppercase tracking-widest text-[#7A5000]",
            "opacity-0 transition-[opacity,background-color] duration-150 hover:bg-[#FBE7B0] group-hover:opacity-100 [@media(hover:none)]:opacity-100",
          )}
        >
          Hint
        </button>
      ) : (
        <div className="mb-1 h-[18px]" />
      )}
    </div>
  );
}
