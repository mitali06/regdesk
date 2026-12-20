import { ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Calibration, Gate, Layer } from "@/lib/api";
import { LAYER_LABEL, METRIC_LABEL, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

const ORDER: Layer[] = ["retrieval", "generation", "behavior", "safety", "judge"];

/** Every gate as one segment, grouped by layer. Hover a segment for its metric. */
export function LayerGates({ gates, cal }: { gates: Gate[]; cal: Calibration | null }) {
  const passed = gates.filter(g => g.status === "pass").length;
  const scored = gates.filter(g => g.status !== "not_run").length;
  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-baseline justify-between">
        <CardTitle className="text-sm">Gates by layer</CardTitle>
        <span className={cn("text-xs font-semibold tabular-nums", passed === scored ? "text-success" : "text-destructive")}>{passed}/{scored}</span>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        <ul className="divide-y">
          {ORDER.map(layer => {
            const gs = gates.filter(g => g.layer === layer);
            if (!gs.length) return null;
            const ok = gs.filter(g => g.status === "pass").length;
            return (
              <li key={layer} className="flex items-center gap-3 py-2.5">
                <span className="w-24 text-sm font-medium">{LAYER_LABEL[layer]}</span>
                <span className="flex flex-1 gap-1">
                  {gs.map(g => (
                    <Tooltip key={g.metric}>
                      <TooltipTrigger asChild>
                        <span tabIndex={0} aria-label={`${METRIC_LABEL[g.metric] ?? g.metric}: ${g.status.replace("_", " ")}`}
                          className={cn("h-2 flex-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                            g.status === "pass" ? "bg-success" : g.status === "fail" ? "bg-destructive" : "bg-muted-foreground/25")} />
                      </TooltipTrigger>
                      <TooltipContent>
                        {METRIC_LABEL[g.metric] ?? g.metric}: {g.value == null ? "not run" : g.metric === "mrr" ? g.value.toFixed(3) : pct(g.value, 1)}
                        {" "}({g.direction === "min" ? "floor" : "ceiling"} {g.metric === "mrr" ? g.threshold : pct(g.threshold)})
                      </TooltipContent>
                    </Tooltip>
                  ))}
                </span>
                <span className="text-muted-foreground w-8 text-right text-xs tabular-nums">{ok}/{gs.length}</span>
              </li>
            );
          })}
        </ul>
        {cal && (
          <p className="text-muted-foreground mt-auto flex gap-2 pt-4 text-xs leading-relaxed">
            <ShieldCheck className="text-primary size-4 shrink-0" />
            Judge agrees with a human on {Math.round(cal.agreement * cal.n)} of {cal.n} blind-graded answers.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
