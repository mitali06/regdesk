import { CircleCheck, CircleX, GitCommit } from "lucide-react";
import type { Gate, Run, RunSummary } from "@/lib/api";
import { METRIC_LABEL, pct, shortDate } from "@/lib/format";
import { GITHUB } from "@/lib/api";
import { deltaFor, isBetter } from "@/lib/history";

/** One line a reviewer reads first: is this build releasable, and what changed. */
function headline(run: Run, history: RunSummary[]): { text: string; sub: string; tone: "good" | "bad" | "neutral" } {
  const failing = run.gates.filter(g => g.status === "fail");
  if (failing.length) {
    const g = failing[0];
    return { text: `${METRIC_LABEL[g.metric] ?? g.metric} at ${pct(g.value, 1)}`, sub: `needs ${g.direction === "min" ? "at least" : "at most"} ${pct(g.threshold)}`, tone: "bad" };
  }
  let best: { g: Gate; delta: number; sha: string } | null = null;
  for (const g of run.gates) {
    const d = deltaFor(history, run, g);
    if (d && isBetter(g, d.delta) && Math.abs(d.delta) >= 0.005 && (!best || Math.abs(d.delta) > Math.abs(best.delta))) {
      best = { g, delta: d.delta, sha: d.prev.git_sha.slice(0, 7) };
    }
  }
  if (best) {
    const dir = best.g.direction === "max" ? "down" : "up";
    return { text: `${METRIC_LABEL[best.g.metric] ?? best.g.metric} ${pct(best.g.value, 1)}, ${dir} ${Math.abs(best.delta * 100).toFixed(1)} pts`, sub: `vs previous run ${best.sha}`, tone: "good" };
  }
  return { text: "No metric moved", sub: "vs the previous run", tone: "neutral" };
}

export function GateBanner({ run, history }: { run: Run; history: RunSummary[] }) {
  const { summary } = run;
  const h = headline(run, history);
  const hardFailures = run.gates.filter(g => g.hard && g.status === "fail").length;
  const checked = summary.passed + summary.failed;
  const Icon = summary.ok ? CircleCheck : CircleX;
  return (
    <section aria-label="Release gate" className="rounded-lg border">
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4 p-6">
        <div className="flex items-start gap-3">
          <Icon className={`mt-0.5 size-5 shrink-0 ${summary.ok ? "text-success" : "text-destructive"}`} />
          <div>
            <h2 className="type-heading">{summary.ok ? "Release gate passing" : "Release gate blocked"}</h2>
            <p className="type-body text-muted-foreground tabular-nums">
              {summary.passed} of {checked} checks pass, {hardFailures} hard failure{hardFailures === 1 ? "" : "s"}
              {summary.not_run > 0 && `, ${summary.not_run} not run`}
            </p>
          </div>
        </div>
        <div className="type-body sm:text-right">
          <div className={h.tone === "good" ? "text-success font-medium" : h.tone === "bad" ? "text-destructive font-medium" : "font-medium"}>{h.text}</div>
          <div className="text-muted-foreground">{h.sub}</div>
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-10 gap-y-3 border-t px-6 py-4">
        <Meta k="Run">
          <a className="inline-flex items-center gap-1.5 hover:underline" href={`${GITHUB}/commit/${run.git_sha}`} target="_blank" rel="noreferrer">
            <GitCommit className="size-3.5" />{run.git_sha.slice(0, 7)}
          </a>
        </Meta>
        <Meta k="Scored">{shortDate(run.created_at)}</Meta>
        <Meta k="Answer model">{run.full ? run.config.answer_model : "offline, no model"}</Meta>
        {run.full && <Meta k="Latency p50 / p95">{(run.latency_ms.p50 / 1000).toFixed(1)}s / {(run.latency_ms.p95 / 1000).toFixed(1)}s</Meta>}
        {run.full && <Meta k="Tokens">{Math.round(run.tokens.input / 1000)}k in, {Math.round(run.tokens.output / 1000)}k out</Meta>}
      </dl>
    </section>
  );
}

function Meta({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="type-caption flex items-center gap-2">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  );
}
