import { ArrowDownRight, ArrowUpRight, Info, Lock } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Gate } from "@/lib/api";
import { METRIC_HELP, METRIC_LABEL, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

/** One metric: label, value, a bar with the threshold marked, and the change since baseline. */
export function MetricRow({ gate }: { gate: Gate }) {
  const { metric, value, threshold, direction, status, baseline, hard } = gate;
  const lowerIsBetter = direction === "max";
  // For "lower is better" metrics (max gates) the bar shows the value itself on a 0-50% scale
  // so small rates stay visible; others use 0-100%.
  const scale = lowerIsBetter ? 0.5 : 1;
  const width = value == null ? 0 : Math.min(100, (value / scale) * 100);
  const mark = Math.min(100, (threshold / scale) * 100);
  const delta = value != null && baseline != null ? value - baseline : null;
  const better = delta != null && (lowerIsBetter ? delta < 0 : delta > 0);
  const color = status === "pass" ? "bg-foreground/70" : status === "fail" ? "bg-destructive" : "bg-muted-foreground/30";

  return (
    <div className="py-4">
      <div className="mb-2.5 flex items-center gap-1.5 type-body">
        <span className="font-medium">{METRIC_LABEL[metric] ?? metric}</span>
        {hard && (
          <Tooltip>
            <TooltipTrigger aria-label="Hard gate"><Lock className="text-muted-foreground size-3.5" /></TooltipTrigger>
            <TooltipContent>Hard gate: any failure blocks the build, with no tolerance.</TooltipContent>
          </Tooltip>
        )}
        {METRIC_HELP[metric] && (
          <Tooltip>
            <TooltipTrigger aria-label={`What ${METRIC_LABEL[metric] ?? metric} measures`}><Info className="text-muted-foreground size-3.5" /></TooltipTrigger>
            <TooltipContent>{METRIC_HELP[metric]}</TooltipContent>
          </Tooltip>
        )}
        <span className={cn("ml-auto tabular-nums font-medium", status === "fail" && "text-destructive", status === "not_run" && "text-muted-foreground font-normal")}>
          {value == null ? "not run" : metric === "mrr" ? value.toFixed(3) : pct(value, 1)}
        </span>
        {delta != null && Math.abs(delta) >= 0.0005 && (
          <span className={cn("flex items-center type-caption tabular-nums", better ? "text-success" : "text-destructive")}>
            {delta > 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
            {Math.abs(delta * 100).toFixed(1)}
          </span>
        )}
      </div>
      <div className="bg-muted relative h-1 rounded-full">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${width}%` }} />
        <div className="bg-foreground absolute -top-1 h-3 w-px" style={{ left: `calc(${mark}% - 1px)` }}
          title={`Threshold ${direction === "min" ? "≥" : "≤"} ${metric === "mrr" ? threshold : pct(threshold)}`} />
      </div>
      <div className="text-muted-foreground mt-2 type-caption">
        {direction === "min" ? "Floor" : "Ceiling"} {metric === "mrr" ? threshold : pct(threshold)}
        {gate.reason && status === "fail" && <span className="text-destructive">. {gate.reason.replace(/^./, c => c.toUpperCase())}</span>}
      </div>
    </div>
  );
}
