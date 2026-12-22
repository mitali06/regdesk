import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { RunSummary } from "@/lib/api";
import { shortDate } from "@/lib/format";
import { testHistory } from "@/lib/history";

const SERIES = [
  { key: "groundedness", layer: "generation", label: "Groundedness", color: "var(--chart-4)" },
  { key: "correctness", layer: "generation", label: "Answer correctness", color: "var(--chart-3)" },
  { key: "citation_precision", layer: "generation", label: "Citation precision", color: "var(--chart-2)" },
  { key: "recall_at_5", layer: "retrieval", label: "Recall@5", color: "var(--chart-1)" },
] as const;

/**
 * Key metrics across saved runs of the test split, oldest to newest. The y axis is zoomed
 * to where the numbers live (they all sit between 80% and 100%), with the 90% release floor marked.
 */
export function TrendChart({ runs, floor = 0.9 }: { runs: RunSummary[]; floor?: number }) {
  // Prefer full runs: offline runs only score retrieval, so they leave gaps in three of the four lines.
  const test = testHistory(runs);
  const full = test.filter(r => r.full);
  const rows = (full.length >= 2 ? full : test).slice(-8).map(r => {
    const row: Record<string, string | number | null> = { sha: r.git_sha.slice(0, 7), when: shortDate(r.created_at) };
    for (const s of SERIES) row[s.key] = r.metrics[s.layer]?.[s.key] ?? null;
    return row;
  });
  if (rows.length < 2) {
    return <p className="text-muted-foreground py-10 text-center type-body">The trend appears after two saved runs of the test split. {rows.length} so far.</p>;
  }
  const values = rows.flatMap(r => SERIES.map(s => r[s.key])).filter((v): v is number => typeof v === "number");
  const lo = Math.min(0.8, Math.floor(Math.min(...values) * 20) / 20);
  const ticks = Array.from({ length: Math.round((1 - lo) / 0.05) + 1 }, (_, i) => +(lo + i * 0.05).toFixed(2));

  return (
    <div className="h-72" role="img" aria-label={`Line chart of four quality metrics across the last ${rows.length} test-split runs`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 24, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="sha" tick={{ fontSize: 12, fill: "var(--muted-foreground)", fontFamily: "var(--font-sans)" }} tickLine={false} axisLine={false} />
          <YAxis domain={[lo, 1]} ticks={ticks} tickFormatter={v => `${Math.round(v * 100)}%`} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
          <ReferenceLine y={floor} stroke="var(--muted-foreground)" strokeDasharray="4 4" strokeOpacity={0.7} />
          <Tooltip labelFormatter={(sha, p) => `Run ${sha}, ${p?.[0]?.payload?.when ?? ""}`}
            formatter={(v) => (typeof v === "number" ? `${(v * 100).toFixed(1)}%` : "not run")}
            contentStyle={{ borderRadius: 6, boxShadow: "none", border: "1px solid var(--border)", fontSize: 12 }} />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, paddingTop: 16 }} formatter={v => <span style={{ color: "var(--muted-foreground)" }}>{v}</span>} />
          {SERIES.map(s => (
            <Line key={s.key} type="linear" isAnimationActive={false} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={1.75}
              dot={{ r: 2.5, fill: "var(--card)", strokeWidth: 1.5 }} connectNulls={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
