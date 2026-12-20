import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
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
    <section aria-label="Headline metrics" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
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
    <div className="bg-card animate-in-up flex min-w-0 flex-col gap-2 rounded-xl border p-4 shadow-xs">
      <Tooltip>
        <TooltipTrigger asChild>
          <div tabIndex={0} className="text-muted-foreground truncate text-xs font-medium outline-none focus-visible:underline">{name}</div>
        </TooltipTrigger>
        <TooltipContent>{METRIC_HELP[gate.metric]}</TooltipContent>
      </Tooltip>
      <div className="flex items-end justify-between gap-2">
        <span className={cn("text-[26px] leading-none font-semibold tracking-tight tabular-nums",
          status === "fail" && "text-destructive", status === "not_run" && "text-muted-foreground text-lg")}>
          {gate.value == null ? "not run" : pct(gate.value, 1)}
        </span>
        <Sparkline values={values} threshold={gate.threshold} domain={domain} label={`${name} across ${values.length} runs`} />
      </div>
      <div className="flex items-center justify-between gap-2 text-[11.5px]">
        <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular-nums",
          flat ? "bg-muted text-muted-foreground" : good ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive")}
          title={d ? `Change since run ${d.prev.git_sha.slice(0, 7)}, in percentage points` : "No earlier run to compare"}>
          {flat ? <Minus className="size-3" /> : d!.delta > 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
          {d ? `${d.delta > 0 ? "+" : ""}${(d.delta * 100).toFixed(1)}` : "n/a"}
        </span>
        <span className="text-muted-foreground inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className={cn("size-1.5 rounded-full", status === "pass" ? "bg-success" : status === "fail" ? "bg-destructive" : "bg-muted-foreground/40")}
            aria-label={status === "not_run" ? "not run" : status} />
          {lowerIsBetter ? "Ceiling" : "Floor"} {pct(gate.threshold)}
        </span>
      </div>
    </div>
  );
}
