import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { RunSummary } from "@/lib/api";
import { shortDate } from "@/lib/format";

const SERIES = [
  { key: "recall_at_5", layer: "retrieval", label: "Recall@5", color: "var(--chart-1)" },
  { key: "mrr", layer: "retrieval", label: "MRR", color: "var(--chart-2)" },
  { key: "correctness", layer: "generation", label: "Correctness", color: "var(--chart-3)" },
  { key: "groundedness", layer: "generation", label: "Groundedness", color: "var(--chart-4)" },
] as const;

/** Key metrics across saved runs of the test split, oldest to newest. */
export function TrendChart({ runs }: { runs: RunSummary[] }) {
  const rows = [...runs].filter(r => r.split === "test").reverse().map(r => {
    const row: Record<string, string | number | null> = { run: shortDate(r.created_at), id: r.run_id, mode: r.mode };
    for (const s of SERIES) row[s.key] = r.metrics[s.layer]?.[s.key] ?? null;
    return row;
  });
  if (rows.length < 2) {
    return <p className="text-muted-foreground py-10 text-center text-sm">The trend appears after two saved runs of the test split. {rows.length} so far.</p>;
  }
  return (
    <div className="h-64" role="img" aria-label="Line chart of key eval metrics across runs">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="run" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
          <YAxis domain={[0, 1]} tickFormatter={v => `${Math.round(v * 100)}%`} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
          <Tooltip formatter={(v) => (typeof v === "number" ? `${(v * 100).toFixed(1)}%` : "not run")}
            contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }} />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
          {SERIES.map(s => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
