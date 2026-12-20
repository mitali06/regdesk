import type { Gate, Layer, Run, RunSummary } from "./api";

/** Test-split runs, oldest first: the only runs whose numbers are comparable. */
export function testHistory(runs: RunSummary[]): RunSummary[] {
  return runs.filter(r => r.split === "test").sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** A metric's value in each comparable run, oldest first, skipping runs that didn't score it. */
export function series(history: RunSummary[], layer: Layer, metric: string): { run: RunSummary; value: number }[] {
  return history.flatMap(run => {
    const v = run.metrics[layer]?.[metric];
    return typeof v === "number" ? [{ run, value: v }] : [];
  });
}

/** Change since the previous run that scored this metric. Null when there is no earlier run. */
export function deltaFor(history: RunSummary[], latest: Run, gate: Gate): { delta: number; prev: RunSummary } | null {
  if (gate.value == null) return null;
  const earlier = series(history.filter(r => r.created_at < latest.created_at), gate.layer, gate.metric);
  const prev = earlier[earlier.length - 1];
  return prev ? { delta: gate.value - prev.value, prev: prev.run } : null;
}

/** True when a change moves the metric in its good direction. */
export const isBetter = (gate: Gate, delta: number) => (gate.direction === "max" ? delta < 0 : delta > 0);
