import { Crown } from "lucide-react";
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
}

// Top label: use the full row beside the crown; only very long terms get a smaller size before truncating.
function labelSize(word: string): string {
  if (word.length > 18) return "text-[9px] md:text-[10px] tracking-tighter";
  if (word.length > 14) return "text-[9.5px] md:text-[10.5px] tracking-tight";
  return "text-[10px] md:text-[11px]";
}

function hintSize(hint: string): string {
  if (hint.length > 32) return "text-[9px] md:text-[10px]";
  return "text-[10px] md:text-[11px]";
}

function wordSize(word: string): string {
  if (word.length > 15) return "text-[10px] md:text-[11px]";
  if (word.length > 12) return "text-[11px] md:text-[12px]";
  if (word.length > 9) return "text-[12px] md:text-[14px]";
  return "text-[13px] md:text-[16px]";
}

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
}: Props) {
  const color = GROUP_COLORS[colorIdx % GROUP_COLORS.length];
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
        card.isKey ? "card-key" : "border-[1.5px] border-black/10 bg-paper shadow-md hover:shadow-lg",
        hidden && "opacity-0",
        className,
      )}
      // face-up cards grow taller when the note needs more room (narrow phone cards), never cutting term or note
      style={{ width: "var(--card-w)", minHeight: "var(--card-h)", ...style }}
    >
      <div
        className="flex h-[22px] shrink-0 items-center justify-between gap-1 px-1.5"
        style={{ backgroundColor: showColor ? color.pill : "transparent", borderBottom: showColor ? `2px solid ${color.border}` : "1px solid rgba(0,0,0,0.06)" }}
      >
        <span
          data-testid="card-top-label"
          className={cn("min-w-0 flex-1 truncate whitespace-nowrap font-sans font-bold leading-none", labelSize(card.word))}
          style={{ color: showColor ? color.text : "#5C6B64" }}
        >
          {card.word}
        </span>
        {card.isKey && (
          <span data-testid="card-key-badge" className="flex shrink-0 items-center text-[#8F5E00]" title="Key term">
            <Crown className="size-3.5" strokeWidth={2.4} />
          </span>
        )}
      </div>
      {/* term is centred in whatever space the note leaves, so a long note pushes it up */}
      <div className="flex flex-1 items-center justify-center px-1 py-0.5">
        <span
          data-testid="card-term"
          className={cn("text-center font-sans font-bold leading-snug tracking-tight hyphens-auto", wordSize(card.word))}
          style={{ wordBreak: "break-word" }}
        >
          {card.word}
        </span>
      </div>
      {card.isKey && (
        <div className="shrink-0 text-center font-mono text-[8px] uppercase tracking-[0.18em] text-[#7A5000] md:text-[9px]">
          key
        </div>
      )}
      {showHints || revealed ? (
        <div
          data-testid="card-hint"
          className={cn(
            "pointer-events-none mx-1 mb-1 mt-0.5 shrink-0 whitespace-normal break-words rounded-md bg-[#18362D] px-1 py-0.5 text-center italic leading-[1.2] text-emerald-50 animate-in fade-in duration-150",
            hintSize(card.hint),
          )}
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
