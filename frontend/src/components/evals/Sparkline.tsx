import { Line, LineChart, ReferenceLine, ResponsiveContainer, YAxis } from "recharts";

/** A tiny trend line for a KPI tile, with the gate threshold as a dashed line. */
export function Sparkline({ values, threshold, domain, label }: {
  values: number[]; threshold?: number; domain: [number, number]; label: string;
}) {
  if (values.length < 2) return <div className="h-8 w-20" />;
  const data = values.map((v, i) => ({ i, v }));
  return (
    <div className="h-8 w-20 shrink-0" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
          <YAxis hide domain={domain} />
          {threshold != null && <ReferenceLine y={threshold} stroke="var(--muted-foreground)" strokeOpacity={0.5} strokeDasharray="3 3" />}
          <Line type="monotone" dataKey="v" stroke="var(--chart-1)" strokeWidth={1.75} isAnimationActive={false}
            dot={(p: { cx?: number; cy?: number; index?: number }) =>
              p.index === data.length - 1
                ? <circle key="last" cx={p.cx} cy={p.cy} r={2.75} fill="var(--chart-1)" />
                : <g key={p.index} />} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
