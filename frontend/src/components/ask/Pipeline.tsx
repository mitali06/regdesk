import { useEffect, useState } from "react";
import { Check, Circle, CircleAlert, Loader2 } from "lucide-react";
import type { AskResponse } from "@/lib/api";
import { docName } from "@/lib/format";
import { cn } from "@/lib/utils";

type Step = { label: string; meta?: string; state: "done" | "active" | "waiting" | "warn" };

/**
 * The answer pipeline as a checklist. While the request runs, the first steps tick over on a
 * short timer and the drafting step stays active until the answer arrives. Once it does,
 * every line is rewritten from the real response.
 */
export function Pipeline({ loading, resp, hybrid }: { loading: boolean; resp: AskResponse | null; hybrid: boolean }) {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (!loading) return;
    setPhase(0);
    const t1 = setTimeout(() => setPhase(1), 350);
    const t2 = setTimeout(() => setPhase(2), 800);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [loading]);

  const method = hybrid ? "hybrid search (semantic + keyword)" : "semantic search";
  let steps: Step[];
  if (loading || !resp) {
    const s = (i: number): Step["state"] => (phase > i ? "done" : phase === i ? "active" : "waiting");
    steps = [
      { label: "Searching the loaded documents", state: s(0) },
      { label: `Ranking passages with ${method}`, state: s(1) },
      { label: "Drafting an answer from the passages, with citations", state: s(2) },
      { label: "Checking every citation points to a retrieved passage", state: "waiting" },
    ];
  } else {
    const docs = new Set(resp.citations.map(c => docName(c.doc_id))).size;
    const order = resp.citations.map(c => c.doc_id);
    const valid = resp.cited_ids.every(id => order.includes(id));
    steps = [
      { label: `Retrieved ${resp.citations.length} passage${resp.citations.length === 1 ? "" : "s"} from ${docs} document${docs === 1 ? "" : "s"}`, state: "done" },
      { label: `Ranked with ${method}`, state: "done" },
      resp.refused
        ? { label: resp.refusal_source === "retrieval_gate" ? "Refused: no passage was relevant enough to answer from" : "Refused: the documents don't cover this question", state: "warn" }
        : { label: `Drafted an answer citing ${resp.cited_ids.length} passage${resp.cited_ids.length === 1 ? "" : "s"}`, state: "done" },
      resp.refused
        ? { label: "Nothing to cite, so nothing was invented", state: "done", meta: `${(resp.latency_ms / 1000).toFixed(1)} s` }
        : { label: valid ? "Every citation points to a retrieved passage" : "A citation points to a passage that was not retrieved", state: valid ? "done" : "warn", meta: `${(resp.latency_ms / 1000).toFixed(1)} s` },
    ];
  }

  return (
    <ol className="space-y-2" aria-label="Answer pipeline">
      {steps.map((s, i) => (
        <li key={i} className={cn("flex items-center gap-2.5 type-body", s.state === "waiting" && "text-muted-foreground")}>
          <span className={cn("flex size-4 shrink-0 items-center justify-center",
            s.state === "done" && "text-success",
            s.state === "active" && "text-foreground",
            s.state === "warn" && "text-warning",
            s.state === "waiting" && "text-muted-foreground/50")}>
            {s.state === "done" && <Check className="size-4" />}
            {s.state === "waiting" && <Circle className="size-3" />}
            {s.state === "active" && <Loader2 className="size-4 animate-spin" />}
            {s.state === "warn" && <CircleAlert className="size-4" />}
          </span>
          <span className={cn(s.state === "active" && "text-foreground font-medium")}>{s.label}</span>
          {s.meta && <span className="text-muted-foreground ml-auto type-caption whitespace-nowrap tabular-nums">{s.meta}</span>}
        </li>
      ))}
    </ol>
  );
}
