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
  return (
    <section aria-label="Release gate" className="bg-sidebar text-sidebar-foreground flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl px-5 py-4">
      <div className="flex items-center gap-3">
        <span className={`flex size-9 items-center justify-center rounded-full text-white ${summary.ok ? "bg-success" : "bg-destructive"}`}>
          {summary.ok ? <CircleCheck className="size-5" /> : <CircleX className="size-5" />}
        </span>
        <div>
          <div className="text-[15px] font-semibold text-white">{summary.ok ? "Release gate passing" : "Release gate blocked"}</div>
          <div className="text-xs tabular-nums">
            {summary.passed} of {checked} checks pass · {hardFailures} hard failure{hardFailures === 1 ? "" : "s"} · {shortDate(run.created_at)}
            {summary.not_run > 0 && ` · ${summary.not_run} not run`}
          </div>
        </div>
      </div>
      <span className="hidden h-8 w-px bg-white/15 sm:block" aria-hidden="true" />
      <div className="text-[12.5px] leading-snug">
        <div className={h.tone === "good" ? "font-semibold text-emerald-300" : h.tone === "bad" ? "font-semibold text-red-300" : "font-semibold text-white"}>{h.text}</div>
        <div>{h.sub}</div>
      </div>
      <dl className="ml-auto flex flex-wrap gap-x-5 gap-y-2 text-xs">
        <Meta k="Run">
          <a className="inline-flex items-center gap-1 font-mono text-white hover:underline" href={`${GITHUB}/commit/${run.git_sha}`} target="_blank" rel="noreferrer">
            <GitCommit className="size-3.5" />{run.git_sha.slice(0, 7)}
          </a>
        </Meta>
        <Meta k="Answer model">{run.full ? run.config.answer_model : "offline, no model"}</Meta>
        {run.full && <Meta k="Latency p50 / p95">{(run.latency_ms.p50 / 1000).toFixed(1)}s / {(run.latency_ms.p95 / 1000).toFixed(1)}s</Meta>}
        {run.full && <Meta k="Tokens">{Math.round(run.tokens.input / 1000)}k in · {Math.round(run.tokens.output / 1000)}k out</Meta>}
      </dl>
    </section>
  );
}

function Meta({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[10.5px] tracking-wider uppercase opacity-60">{k}</dt>
      <dd className="text-white tabular-nums">{children}</dd>
    </div>
  );
}
