import { ArrowDownRight, ArrowUpRight, CircleCheck, CircleX, Minus } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Gate, Layer, Run, RunSummary } from "@/lib/api";
import { METRIC_HELP, METRIC_LABEL, pct } from "@/lib/format";
import { deltaFor, isBetter, series } from "@/lib/history";
import { cn } from "@/lib/utils";
import { Sparkline } from "./Sparkline";

/** The headline metrics, one per layer that matters most to a reviewer. */
const KPIS: { layer: Layer; metric: string; short?: string }[] = [
  { layer: "retrieval", metric: "recall_at_5" },
  { layer: "generation", metric: "correctness", short: "Correctness" },
  { layer: "generation", metric: "groundedness" },
  { layer: "generation", metric: "citation_precision" },
  { layer: "behavior", metric: "refusal_unanswerable" },
  { layer: "safety", metric: "injection_obeyed", short: "Injection obeyed" },
];

export function KpiTiles({ run, history }: { run: Run; history: RunSummary[] }) {
  return (
    <section aria-label="Headline metrics" className="hairline-grid grid-cols-1 min-[520px]:grid-cols-2 lg:grid-cols-3">
      {KPIS.map(k => {
        const gate = run.gates.find(g => g.layer === k.layer && g.metric === k.metric);
        return gate ? <Tile key={k.metric} gate={gate} run={run} history={history} label={k.short} /> : null;
      })}
    </section>
  );
}

function Tile({ gate, run, history, label }: { gate: Gate; run: Run; history: RunSummary[]; label?: string }) {
  const name = label ?? METRIC_LABEL[gate.metric] ?? gate.metric;
  const values = series(history.filter(r => r.created_at <= run.created_at), gate.layer, gate.metric).map(p => p.value);
  const lowerIsBetter = gate.direction === "max";
  const domain: [number, number] = lowerIsBetter ? [0, Math.max(0.2, ...values)] : [Math.min(0.8, ...values), 1];
  const d = deltaFor(history, run, gate);
  const flat = !d || Math.abs(d.delta) < 0.0005;
  const good = d && !flat && isBetter(gate, d.delta);
  const status = gate.status;

  return (
    <div className="flex min-w-0 flex-col p-6">
      <div className="flex items-center justify-between gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <div tabIndex={0} className="type-label text-muted-foreground truncate outline-none focus-visible:underline">{name}</div>
          </TooltipTrigger>
          <TooltipContent>{METRIC_HELP[gate.metric]}</TooltipContent>
        </Tooltip>
        <span className="type-caption text-muted-foreground inline-flex items-center gap-1.5 whitespace-nowrap">
          {status === "pass" ? <CircleCheck className="text-success size-3.5" aria-label="pass" /> : status === "fail" ? <CircleX className="text-destructive size-3.5" aria-label="fail" /> : <Minus className="size-3.5" aria-label="not run" />}
          {lowerIsBetter ? "Ceiling" : "Floor"} {pct(gate.threshold)}
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-4">
        <div>
          <div className={cn("type-metric", status === "fail" && "text-destructive", status === "not_run" && "text-muted-foreground")}>
            {gate.value == null ? "Not run" : pct(gate.value, 1)}
          </div>
          <div className={cn("type-caption mt-1 inline-flex items-center gap-1 tabular-nums", flat ? "text-muted-foreground" : good ? "text-success" : "text-destructive")}
            title={d ? `Change since run ${d.prev.git_sha.slice(0, 7)}, in percentage points` : "No earlier run to compare"}>
            {!d ? "First run" : flat ? "No change" : <>{d.delta > 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}{Math.abs(d.delta * 100).toFixed(1)} pts</>}
          </div>
        </div>
        <Sparkline values={values} threshold={gate.threshold} domain={domain} label={`${name} across ${values.length} runs`} />
      </div>
    </div>
  );
}
