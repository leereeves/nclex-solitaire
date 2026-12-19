import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Filter, Shuffle } from "lucide-react";
import { apiGet } from "@/lib/api";
import { CATEGORIES, type TopicGroup } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** Pick which NCLEX topics get dealt. Stores the switched-off topic ids, so new topics are on by default. */
export default function TopicFilter({
  excluded,
  onApply,
  skipMastered,
  masteredCount,
}: {
  excluded: string[];
  onApply: (excluded: string[], skipMastered: boolean) => void;
  skipMastered: boolean;
  masteredCount: number;
}) {
  const groupsQ = useQuery({ queryKey: ["groups"], queryFn: () => apiGet<TopicGroup[]>("/groups") });
  const groups = groupsQ.isError ? [] : (groupsQ.data ?? []);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Set<string>>(() => new Set(excluded));
  const [draftSkip, setDraftSkip] = useState(skipMastered);

  const onCount = groups.filter((g) => !excluded.includes(g.id)).length;
  const draftOn = groups.filter((g) => !draft.has(g.id));
  const draftCards = draftOn.reduce((n, g) => n + g.words.length, 0);
  const cats = CATEGORIES.filter((c) => groups.some((g) => (g.category || "Other") === c));

  const toggle = (id: string, on: boolean) =>
    setDraft((d) => {
      const n = new Set(d);
      if (on) n.delete(id);
      else n.add(id);
      return n;
    });

  // A category chip turns its topics on (or, if they are all already on and others are on too, picks only that category).
  const pickCategory = (cat: string) => {
    const inCat = groups.filter((g) => (g.category || "Other") === cat);
    const onlyThis = groups.every((g) => draft.has(g.id) === !inCat.includes(g));
    setDraft(new Set(onlyThis ? [] : groups.filter((g) => !inCat.includes(g)).map((g) => g.id)));
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setDraft(new Set(excluded));
          setDraftSkip(skipMastered);
        }
      }}
    >
      <PopoverTrigger
        render={<Button variant={excluded.length || (skipMastered && masteredCount > 0) ? "default" : "secondary"} size="sm" data-testid="topic-filter-button" />}
      >
        <Filter /> Topics{groups.length ? ` ${onCount}/${groups.length}` : ""}
        {skipMastered && masteredCount > 0 && <span className="ml-1.5 text-[10px] opacity-80" data-testid="skip-mastered-indicator">· −{masteredCount} mastered</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] border-white/10 bg-[#153028] p-4" data-testid="topic-filter-panel">
        <p className="font-mono text-[10px] uppercase tracking-widest text-emerald-300/80">Deal only</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setDraft(new Set())}
            data-testid="topic-filter-all"
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs transition-colors duration-150",
              draft.size === 0 ? "border-ochre bg-ochre text-[#2B1900]" : "border-white/15 text-emerald-100/80 hover:bg-white/5",
            )}
          >
            All topics
          </button>
          {cats.map((c) => {
            const inCat = groups.filter((g) => (g.category || "Other") === c);
            const only = draft.size > 0 && groups.every((g) => draft.has(g.id) === !inCat.includes(g));
            return (
              <button
                key={c}
                type="button"
                onClick={() => pickCategory(c)}
                data-testid={`topic-filter-category-${slug(c)}`}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs transition-colors duration-150",
                  only ? "border-ochre bg-ochre text-[#2B1900]" : "border-white/15 text-emerald-100/80 hover:bg-white/5",
                )}
              >
                {c}
              </button>
            );
          })}
        </div>
        <div className="mt-3 max-h-[42vh] space-y-3 overflow-y-auto pr-1">
          {cats.map((c) => (
            <div key={c}>
              <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-ochre/80">{c}</p>
              {groups
                .filter((g) => (g.category || "Other") === c)
                .map((g) => (
                  <label key={g.id} className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-sm hover:bg-white/5">
                    <Checkbox
                      checked={!draft.has(g.id)}
                      onCheckedChange={(v) => toggle(g.id, !!v)}
                      data-testid={`topic-filter-topic-${g.id}`}
                    />
                    <span className="flex-1 truncate text-paper">{g.theme}</span>
                    <span className="font-mono text-[10px] text-emerald-200/50">{g.words.length}</span>
                  </label>
                ))}
            </div>
          ))}
        </div>
        <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg border border-white/10 bg-black/15 p-2.5 text-sm">
          <Checkbox checked={draftSkip} onCheckedChange={(v) => setDraftSkip(!!v)} data-testid="skip-mastered-checkbox" />
          <span>
            <span className="text-paper">Skip mastered topics</span>
            <span className="block text-xs text-emerald-200/60" data-testid="skip-mastered-note">
              {masteredCount
                ? `Rests your ${masteredCount} mastered ${masteredCount === 1 ? "topic" : "topics"} in normal games. One comes back for a refresher after 14 days.`
                : "No mastered topics yet."}
            </span>
          </span>
        </label>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
          <span className="text-xs text-emerald-200/70" data-testid="topic-filter-summary">
            {draftOn.length} topics · {draftCards} cards
          </span>
          <Button
            size="sm"
            disabled={draftOn.length < 2}
            onClick={() => {
              onApply([...draft], draftSkip);
              setOpen(false);
            }}
            data-testid="topic-filter-apply-button"
          >
            <Shuffle /> {draftOn.length < 2 ? "Pick 2+ topics" : "Deal these"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
