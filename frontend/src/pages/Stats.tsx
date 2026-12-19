import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { apiGet } from "@/lib/api";
import { PLAYER_TZ, type GameResult, type Progress, type Stats as StatsT } from "@/lib/types";
import { Award, Flame, Target } from "lucide-react";
import { formatTime } from "@/lib/solitaire";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function Stats() {
  const statsQ = useQuery({ queryKey: ["stats"], queryFn: () => apiGet<StatsT>("/stats") });
  const gamesQ = useQuery({ queryKey: ["games"], queryFn: () => apiGet<GameResult[]>("/games") });
  const progressQ = useQuery({ queryKey: ["progress"], queryFn: () => apiGet<Progress>(`/progress?tz=${encodeURIComponent(PLAYER_TZ)}`) });
  const s = statsQ.isError ? undefined : statsQ.data;
  const p = progressQ.isError ? undefined : progressQ.data;
  const mastered = p?.topics.filter((t) => t.mastered) ?? [];
  const learning = p?.topics.filter((t) => !t.mastered) ?? [];
  const weakest = learning.filter((t) => t.hint_rate > 0).slice(0, 6);
  const games = gamesQ.isError ? [] : (gamesQ.data ?? []);

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <p className="font-mono text-xs uppercase tracking-widest text-emerald-300/80">Stats</p>
      <h1 className="mb-6 font-serif text-3xl font-semibold tracking-tight md:text-4xl">Your history</h1>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Games" value={s ? String(s.total_games) : "—"} testid="stat-total-games" />
        <StatCard label="Wins" value={s ? String(s.wins) : "—"} testid="stat-total-wins" />
        <StatCard
          label="Win rate"
          value={s ? `${s.win_percentage}%` : "—"}
          testid="stat-win-percentage"
          accent
        />
        <StatCard
          label="Best time"
          value={s?.best_time_seconds != null ? formatTime(s.best_time_seconds) : "—"}
          sub={s?.fewest_moves != null ? `fewest moves: ${s.fewest_moves}` : undefined}
          testid="stat-best-time"
        />
      </div>

      {s && s.total_games > 0 && (
        <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-white/5" data-testid="win-rate-bar">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-ochre transition-[width] duration-700" style={{ width: `${s.win_percentage}%` }} />
        </div>
      )}

      <div className="mt-8 grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-ochre/30 bg-gradient-to-br from-ochre/15 to-panel/70 p-5 shadow-lg backdrop-blur lg:col-span-4" data-testid="streak-card">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-ochre">
            <Flame className="size-3.5" /> Win streak
          </p>
          <p className="mt-2 font-serif text-5xl font-semibold text-paper">
            <span data-testid="current-streak">{p ? p.current_streak : "—"}</span>
            <span className="ml-2 text-lg text-emerald-200/70">{p?.current_streak === 1 ? "day" : "days"}</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground" data-testid="streak-status">
            {!p ? "" : p.won_today ? "You've won today. Streak safe!" : p.current_streak ? "Win a game today to keep it going." : "Win a game today to start a streak."}
          </p>
          <p className="mt-3 font-mono text-xs text-emerald-200/70">
            Best: <span data-testid="best-streak">{p ? p.best_streak : "—"}</span> {p?.best_streak === 1 ? "day" : "days"}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-panel/70 p-5 shadow-lg backdrop-blur lg:col-span-4" data-testid="mastered-topics-card">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-emerald-300/80">
            <Award className="size-3.5" /> Mastered topics ({mastered.length})
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Completed {p?.mastery_target ?? 3} times with no hints.</p>
          {mastered.length ? (
            <div className="mt-3 flex flex-wrap gap-1.5" data-testid="mastered-topics-list">
              {mastered.map((t) => (
                <Badge key={t.theme} className="bg-emerald-500/90 text-[#042F13]" data-testid={`mastered-topic-${t.theme}`}>{t.theme}</Badge>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-emerald-100/70" data-testid="mastered-topics-empty">None yet. Finish topics without opening hints.</p>
          )}
          {learning.some((t) => t.clean_completions > 0) && (
            <ul className="mt-4 space-y-1.5" data-testid="mastery-progress-list">
              {learning.filter((t) => t.clean_completions > 0).slice(0, 5).map((t) => (
                <li key={t.theme} className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate text-paper">{t.theme}</span>
                  <span className="font-mono text-ochre">{t.clean_completions}/{p?.mastery_target ?? 3}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-panel/70 p-5 shadow-lg backdrop-blur lg:col-span-4" data-testid="weak-topics-card">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-emerald-300/80">
            <Target className="size-3.5" /> Weakest topics
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Most hints per card. Use "Practice weak topics" on Play.</p>
          {weakest.length ? (
            <ul className="mt-3 space-y-2" data-testid="weak-topics-list">
              {weakest.map((t) => (
                <li key={t.theme} data-testid={`weak-topic-${t.theme}`}>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="truncate text-paper">{t.theme}</span>
                    <span className="font-mono text-emerald-200/70">{Math.round(t.hint_rate * 100)}% hinted</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5">
                    <div className="h-full rounded-full bg-ochre transition-[width] duration-700" style={{ width: `${Math.max(4, t.hint_rate * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-emerald-100/70" data-testid="weak-topics-empty">No hints used yet.</p>
          )}
        </div>
      </div>

      <div className="mt-8 rounded-2xl border border-white/10 bg-panel/60 p-2 backdrop-blur md:p-4">
        <Table data-testid="game-history-table">
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Result</TableHead>
              <TableHead>Moves</TableHead>
              <TableHead>Time</TableHead>
              <TableHead>Cards sorted</TableHead>
              <TableHead className="hidden md:table-cell">Topics</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {games.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground" data-testid="history-empty">
                  No games yet. Finish or abandon a game and it appears here.
                </TableCell>
              </TableRow>
            )}
            {games.map((g) => (
              <TableRow key={g.id} data-testid={`history-row-${g.id}`}>
                <TableCell className="font-mono text-xs">{format(new Date(g.created_at), "d MMM yyyy, HH:mm")}</TableCell>
                <TableCell>
                  {g.won ? (
                    <Badge className="bg-emerald-500/90 text-[#042F13]">Won</Badge>
                  ) : (
                    <Badge variant="outline">Abandoned</Badge>
                  )}
                </TableCell>
                <TableCell className="font-mono">{g.moves}</TableCell>
                <TableCell className="font-mono">{formatTime(g.seconds)}</TableCell>
                <TableCell className="font-mono">
                  {g.cards_in_foundations}/{g.card_count}
                </TableCell>
                <TableCell className="hidden max-w-xs truncate text-xs text-emerald-200/60 md:table-cell">
                  {g.themes.join(", ")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, testid, accent }: { label: string; value: string; sub?: string; testid: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-panel/70 p-5 shadow-lg backdrop-blur">
      <p className="font-mono text-[10px] uppercase tracking-widest text-emerald-300/70">{label}</p>
      <p className={`mt-2 font-serif text-4xl font-semibold ${accent ? "text-ochre" : "text-paper"}`} data-testid={testid}>
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
