import { Scale } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Calibration } from "@/lib/api";
import { pct } from "@/lib/format";
import { cn } from "@/lib/utils";

const LABELS = ["correct", "partial", "wrong"] as const;

/** "Can we trust the judge?" Agreement and Cohen's kappa against a human's blind grades. */
export function JudgePanel({ cal, threshold = 0.85 }: { cal: Calibration | null; threshold?: number }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="bg-secondary text-secondary-foreground flex size-7 items-center justify-center rounded-md"><Scale className="size-4" /></div>
          <CardTitle>Can we trust the judge?</CardTitle>
          <span className="ml-auto">
            {!cal ? <Badge variant="muted">Not calibrated yet</Badge>
              : cal.agreement >= threshold ? <Badge variant="success">Calibrated</Badge>
              : <Badge variant="warning">Below {pct(threshold)}</Badge>}
          </span>
        </div>
        <CardDescription>
          Correctness and groundedness are graded by Claude. A human grades a sample blind, and we measure how often the judge agrees.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!cal ? (
          <p className="text-muted-foreground text-sm">
            Waiting for the first calibration: 20 answers from the dev split, graded correct, partial or wrong by a person without seeing the judge's verdict.
            Until then, treat judge-based scores as uncalibrated.
          </p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
            <div className="space-y-3">
              <div>
                <div className="text-3xl font-semibold tabular-nums">{pct(cal.agreement)}</div>
                <div className="text-muted-foreground text-xs">agreement on {cal.n} answers (floor {pct(threshold)})</div>
              </div>
              <div>
                <div className="text-xl font-semibold tabular-nums">{cal.kappa == null ? "n/a" : cal.kappa.toFixed(2)}</div>
                <div className="text-muted-foreground text-xs">{cal.kappa == null ? "Cohen's kappa is undefined: every answer got the same grade" : "Cohen's kappa (agreement beyond chance)"}</div>
              </div>
              <div className="text-muted-foreground text-xs">Judge prompt {cal.judge_prompt_version}</div>
            </div>
            <div>
              <div className="text-muted-foreground mb-2 text-xs">Human grade (rows) vs judge verdict (columns)</div>
              <table className="text-sm tabular-nums">
                <thead>
                  <tr><th /><>{LABELS.map(l => <th key={l} className="text-muted-foreground px-3 pb-1 text-xs font-medium capitalize">{l}</th>)}</></tr>
                </thead>
                <tbody>
                  {LABELS.map(h => (
                    <tr key={h}>
                      <th className="text-muted-foreground pr-3 text-right text-xs font-medium capitalize">{h}</th>
                      {LABELS.map(j => {
                        const n = cal.confusion[h]?.[j] ?? 0;
                        return (
                          <td key={j} className={cn("size-11 rounded text-center", h === j ? "bg-success/15 font-semibold" : n ? "bg-destructive/10" : "bg-muted/60")}>{n}</td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {cal.disagreements.length > 0 && (
                <div className="text-muted-foreground mt-2 text-xs">Disagreements: {cal.disagreements.join(", ")}</div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
