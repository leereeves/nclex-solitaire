import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Crown, Plus, RotateCcw, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError, apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import type { TopicGroup, TopicGroupInput, Word } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const EMPTY: TopicGroupInput = {
  theme: "",
  words: [
    { term: "", hint: "", is_key: true },
    { term: "", hint: "", is_key: false },
    { term: "", hint: "", is_key: false },
  ],
};

function errorText(e: unknown): string {
  if (e instanceof ApiError && e.body && typeof e.body === "object" && "detail" in e.body) {
    const d = (e.body as { detail: unknown }).detail;
    if (Array.isArray(d)) return d.map((x) => String((x as { msg?: string }).msg ?? x).replace("Value error, ", "")).join("; ");
    return String(d);
  }
  return "Something went wrong";
}

export default function Vocabulary() {
  const qc = useQueryClient();
  const groupsQ = useQuery({ queryKey: ["groups"], queryFn: () => apiGet<TopicGroup[]>("/groups") });
  const groups = groupsQ.isError ? [] : (groupsQ.data ?? []);
  const [selected, setSelected] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<TopicGroupInput>(EMPTY);

  const select = (g: TopicGroup | null) => {
    if (g) {
      setSelected(g.id);
      setForm({ theme: g.theme, words: g.words.map((w) => ({ ...w })) });
    } else {
      setSelected("new");
      setForm({ theme: "", words: EMPTY.words.map((w) => ({ ...w })) });
    }
  };

  const invalidate = () => qc.invalidateQueries({ queryKey: ["groups"] });

  const save = useMutation({
    mutationFn: (body: TopicGroupInput) =>
      selected && selected !== "new"
        ? apiPut<TopicGroup>(`/groups/${selected}`, body)
        : apiPost<TopicGroup>("/groups", body),
    onSuccess: (g) => {
      invalidate();
      setSelected(g.id);
      toast.success(`Topic “${g.theme}” saved`);
    },
    onError: (e) => toast.error(errorText(e)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiDelete<{ ok: boolean }>(`/groups/${id}`),
    onSuccess: () => {
      invalidate();
      setSelected(null);
      toast.success("Topic deleted");
    },
    onError: (e) => toast.error(errorText(e)),
  });

  const reset = useMutation({
    mutationFn: () => apiPost<TopicGroup[]>("/groups/reset"),
    onSuccess: () => {
      invalidate();
      setSelected(null);
      toast.success("Built-in NCLEX topics restored");
    },
    onError: (e) => toast.error(errorText(e)),
  });

  const setWord = (i: number, patch: Partial<Word>) =>
    setForm((f) => ({ ...f, words: f.words.map((w, j) => (j === i ? { ...w, ...patch } : w)) }));
  const setKey = (i: number) => setForm((f) => ({ ...f, words: f.words.map((w, j) => ({ ...w, is_key: j === i })) }));
  const removeWord = (i: number) =>
    setForm((f) => {
      const words = f.words.filter((_, j) => j !== i);
      if (words.length && !words.some((w) => w.is_key)) words[0] = { ...words[0], is_key: true };
      return { ...f, words };
    });

  const totalWords = groups.reduce((n, g) => n + g.words.length, 0);

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 p-4 md:p-8 lg:grid-cols-12">
      <section className="lg:col-span-5">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-emerald-300/80">Topics</p>
            <h1 className="font-serif text-3xl font-semibold tracking-tight md:text-4xl">NCLEX topic groups</h1>
            <p className="mt-1 text-sm text-muted-foreground" data-testid="vocab-summary">
              {groups.length} topics · {totalWords} terms
            </p>
          </div>
          <Button size="sm" onClick={() => select(null)} data-testid="add-group-button">
            <Plus /> New topic
          </Button>
        </div>
        <div className="max-h-[70vh] space-y-2 overflow-y-auto pr-1" data-testid="vocab-group-list">
          {groupsQ.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {groupsQ.isError && <p className="text-sm text-muted-foreground">Could not load topics.</p>}
          {groups.map((g) => {
            const key = g.words.find((w) => w.is_key);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => select(g)}
                data-testid={`vocab-group-item-${g.id}`}
                className={cn(
                  "w-full rounded-xl border px-4 py-3 text-left transition-[background-color,border-color,transform] duration-150 hover:-translate-y-px",
                  selected === g.id ? "border-ochre/70 bg-ochre/10" : "border-white/10 bg-panel/60 hover:bg-panel",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-paper">
                    <Crown className="size-3.5 text-ochre" /> {key?.term}
                  </span>
                  <span className="flex items-center gap-2">
                    {g.custom && <Badge variant="outline">custom</Badge>}
                    <span className="font-mono text-xs text-emerald-200/60">{g.words.length}</span>
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-emerald-200/60">
                  <i>{g.theme}</i> — {g.words.filter((w) => !w.is_key).map((w) => w.term).join(", ")}
                </p>
              </button>
            );
          })}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="mt-4 text-emerald-200/70"
          onClick={() => {
            if (window.confirm("Restore the built-in NCLEX topics? Your edits to built-in topics will be lost; custom topics stay.")) reset.mutate();
          }}
          data-testid="reset-default-vocabulary-button"
        >
          <RotateCcw /> Restore built-in topics
        </Button>
      </section>

      <section className="lg:col-span-7">
        {selected === null ? (
          <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-panel/30 p-8 text-center" data-testid="vocab-editor-empty">
            <Crown className="mb-3 size-8 text-ochre/60" />
            <p className="font-serif text-xl">Choose a topic to edit, or create a new one.</p>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground">
              Each NCLEX topic becomes one suit. Its key term (the signature example) is the only card that can start a base pile.
            </p>
          </div>
        ) : (
          <form
            className="rounded-2xl border border-white/10 bg-panel/70 p-5 shadow-xl backdrop-blur md:p-6"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(form);
            }}
            data-testid="vocab-group-editor"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-serif text-2xl font-semibold">{selected === "new" ? "New topic" : "Edit topic"}</h2>
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => setSelected(null)} data-testid="close-editor-button">
                <X />
              </Button>
            </div>
            <Label htmlFor="theme" className="mb-1.5">NCLEX topic</Label>
            <Input
              id="theme"
              value={form.theme}
              onChange={(e) => setForm((f) => ({ ...f, theme: e.target.value }))}
              placeholder="e.g. Anticoagulants"
              data-testid="group-title-input"
              className="mb-5"
            />
            <div className="mb-2 grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-emerald-300/70">
              <span>Key</span>
              <span>Term</span>
              <span>Clinical note</span>
              <span />
            </div>
            <div className="space-y-2">
              {form.words.map((w, i) => (
                <div key={i} className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2" data-testid={`word-row-${i}`}>
                  <button
                    type="button"
                    onClick={() => setKey(i)}
                    aria-label="Mark as key term"
                    data-testid={`mark-key-word-radio-${i}`}
                    className={cn(
                      "flex size-8 items-center justify-center rounded-full border transition-colors duration-150",
                      w.is_key ? "border-ochre bg-ochre text-[#2B1900]" : "border-white/15 text-emerald-200/40 hover:text-ochre",
                    )}
                  >
                    <Crown className="size-4" />
                  </button>
                  <Input
                    value={w.term}
                    onChange={(e) => setWord(i, { term: e.target.value })}
                    placeholder="term"
                    data-testid={`term-input-${i}`}
                  />
                  <Input
                    value={w.hint}
                    onChange={(e) => setWord(i, { hint: e.target.value })}
                    placeholder="clinical note"
                    data-testid={`hint-input-${i}`}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => removeWord(i)}
                    disabled={form.words.length <= 2}
                    data-testid={`remove-word-row-button-${i}`}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => setForm((f) => ({ ...f, words: [...f.words, { term: "", hint: "", is_key: false }] }))}
              disabled={form.words.length >= 13}
              data-testid="add-word-row-button"
            >
              <Plus /> Add term
            </Button>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
              {selected !== "new" ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    if (window.confirm("Delete this topic?")) remove.mutate(selected);
                  }}
                  data-testid="delete-group-button"
                >
                  <Trash2 /> Delete
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit" disabled={save.isPending} data-testid="save-group-button">
                <Save /> Save topic
              </Button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
