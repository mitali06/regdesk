import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Layers } from "@/lib/api";

/** Hybrid (TF-IDF + BM25 fused with RRF) versus semantic-only retrieval at k = 1, 3, 5. */
export function HybridChart({ retrieval }: { retrieval: Layers["retrieval"] }) {
  const { hybrid, semantic_only } = retrieval.by_method;
  const data = [1, 3, 5].map(k => ({
    k: `Recall@${k}`,
    Hybrid: hybrid[`recall_at_${k}` as keyof typeof hybrid],
    "Semantic only": semantic_only[`recall_at_${k}` as keyof typeof semantic_only],
  }));
  return (
    <div className="pt-6">
      <div className="mb-3 type-label">Hybrid vs semantic-only search</div>
      <div className="h-40" role="img" aria-label="Bar chart comparing hybrid and semantic-only recall at 1, 3 and 5">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }} barGap={2}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="k" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
            <YAxis domain={[0, 1]} tickFormatter={v => `${Math.round(v * 100)}`} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: "var(--accent)" }} formatter={(v) => `${(Number(v) * 100).toFixed(1)}%`} contentStyle={{ borderRadius: 6, boxShadow: "none", border: "1px solid var(--border)", fontSize: 12 }} />
            <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 12 }} formatter={v => <span style={{ color: "var(--muted-foreground)" }}>{v}</span>} />
            <Bar dataKey="Hybrid" fill="var(--chart-1)" isAnimationActive={false} maxBarSize={24} radius={[3, 3, 0, 0]} />
            <Bar dataKey="Semantic only" fill="#a8a8b0" isAnimationActive={false} maxBarSize={24} radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
