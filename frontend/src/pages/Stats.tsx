import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { apiGet } from "@/lib/api";
import type { GameResult, Stats as StatsT } from "@/lib/types";
import { formatTime } from "@/lib/solitaire";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function Stats() {
  const statsQ = useQuery({ queryKey: ["stats"], queryFn: () => apiGet<StatsT>("/stats") });
  const gamesQ = useQuery({ queryKey: ["games"], queryFn: () => apiGet<GameResult[]>("/games") });
  const s = statsQ.isError ? undefined : statsQ.data;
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

      <div className="mt-8 rounded-2xl border border-white/10 bg-panel/60 p-2 backdrop-blur md:p-4">
        <Table data-testid="game-history-table">
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Result</TableHead>
              <TableHead>Moves</TableHead>
              <TableHead>Time</TableHead>
              <TableHead>Cartas en base</TableHead>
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
