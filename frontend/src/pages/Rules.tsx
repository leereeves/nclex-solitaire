import { Link } from "react-router-dom";
import { Crown } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

const RULES = [
  { n: "01", t: "The deal", d: "About 50 nursing term cards are dealt from 7–10 random NCLEX topics: 28 into seven tableau piles (only the top card face up), the rest into the stock." },
  { n: "02", t: "Stacking", d: "Drag a face-up card (or a run of face-up cards) onto another card only if both belong to the same NCLEX topic (e.g. two anticoagulants). Order doesn’t matter. Any card or run can go into an empty pile." },
  { n: "03", t: "Key terms", d: "Each topic has one key card, its signature term, marked with a crown. Only a key card can start an empty base. After that, the rest of the topic can join it in any order. You can also drag a whole stack from one topic onto its base at once (to start a base, the stack must include the key card)." },
  { n: "04", t: "The stock", d: "Click the stock to turn one card onto the waste pile. When the stock is empty, click it again to recycle the waste. You can go through it as many times as you like." },
  { n: "05", t: "Winning", d: "Move every card into its base. Completing a topic shows every term with its clinical note." },
  { n: "06", t: "Study aids", d: "Hover a card and click Hint to reveal its clinical note, or switch on Hints to show them all. Colour hints colour-codes the topics when you get stuck. Double-click a card to send it to its best spot." },
];

export default function Rules() {
  return (
    <div className="mx-auto max-w-5xl p-4 md:p-10">
      <p className="font-mono text-xs uppercase tracking-widest text-emerald-300/80">Rules</p>
      <h1 className="font-serif text-4xl font-semibold tracking-tight md:text-5xl">
        Klondike, <span className="italic text-ochre">for the NCLEX</span>
      </h1>
      <p className="mt-3 max-w-2xl text-emerald-100/80">
        The classic solitaire layout, with ranks and suits replaced by vocabulary. Each suit is an NCLEX topic: a family of drugs, conditions, signs or nursing actions that belong together.
      </p>
      <div className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
        {RULES.map((r) => (
          <div key={r.n} className="flex gap-4" data-testid={`rule-${r.n}`}>
            <span className="font-mono text-sm text-ochre">{r.n}</span>
            <div>
              <h3 className="flex items-center gap-2 font-serif text-xl font-semibold">
                {r.t} {r.n === "03" && <Crown className="size-4 text-ochre" />}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-emerald-100/75">{r.d}</p>
            </div>
          </div>
        ))}
      </div>
      <Link to="/" className={`${buttonVariants({ size: "lg" })} mt-12`} data-testid="rules-play-button">
        Play now
      </Link>
    </div>
  );
}
