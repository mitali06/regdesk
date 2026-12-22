import type { ReactNode } from "react";
import { CircleCheck, CircleX } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { Gate } from "@/lib/api";
import { MetricRow } from "./MetricRow";

export function LayerCard({ title, description, icon, gates, children }: {
  title: string; description: string; icon: ReactNode; gates: Gate[]; children?: ReactNode;
}) {
  const failed = gates.filter(g => g.status === "fail").length;
  const run = gates.filter(g => g.status !== "not_run").length;
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="text-muted-foreground [&_svg]:size-4">{icon}</div>
          <CardTitle>{title}</CardTitle>
          <span className="ml-auto">
            {run === 0 ? <Badge variant="muted">Not run</Badge>
              : failed ? <Badge variant="destructive"><CircleX /> {failed} failing</Badge>
              : <Badge variant="success"><CircleCheck /> All pass</Badge>}
          </span>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="divide-y">
        {gates.map(g => <MetricRow key={g.metric} gate={g} />)}
        {children}
      </CardContent>
    </Card>
  );
}
