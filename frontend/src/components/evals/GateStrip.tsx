import { CircleCheck, CircleDashed, CircleX, Lock } from "lucide-react";
import type { Gate } from "@/lib/api";
import { LAYER_LABEL, METRIC_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";

export function StatusIcon({ status, className }: { status: Gate["status"]; className?: string }) {
  if (status === "pass") return <CircleCheck className={cn("text-success size-4", className)} aria-label="pass" />;
  if (status === "fail") return <CircleX className={cn("text-destructive size-4", className)} aria-label="fail" />;
  return <CircleDashed className={cn("text-muted-foreground size-4", className)} aria-label="not run" />;
}

/** Every gate as a compact chip, hard gates first. */
export function GateStrip({ gates }: { gates: Gate[] }) {
  const sorted = [...gates].sort((a, b) => Number(b.hard) - Number(a.hard));
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Eval gates">
      {sorted.map(g => (
        <li key={`${g.layer}.${g.metric}`}
          className={cn("flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs",
            g.status === "fail" && "border-destructive/40 bg-destructive/5",
            g.status === "not_run" && "text-muted-foreground border-dashed")}>
          <StatusIcon status={g.status} className="size-3.5" />
          <span className="text-muted-foreground">{LAYER_LABEL[g.layer]}</span>
          <span className="font-medium">{METRIC_LABEL[g.metric] ?? g.metric}</span>
          {g.hard && <Lock className="size-3 opacity-60" aria-label="hard gate" />}
        </li>
      ))}
    </ul>
  );
}
