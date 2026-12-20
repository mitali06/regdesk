import { ArrowRight } from "lucide-react";
import { api } from "@/lib/api";
import { pct, shortDate } from "@/lib/format";
import { useFetch, type Route } from "@/lib/hooks";
import { SNAPSHOT_LATEST } from "@/lib/snapshot";

/** Headline numbers from the latest saved eval run (bundled at build time, refreshed from the API). Never calls Claude. */
export function TrustStrip({ go }: { go: (r: Route) => void }) {
  const { data: run } = useFetch(api.latest, [], SNAPSHOT_LATEST);
  const L = run?.layers;
  const stats = [
    { v: pct(L?.retrieval.recall_at_5), k: "of answers' source passages found in the top 5 (recall@5)" },
    { v: L?.generation.groundedness != null ? pct(L.generation.groundedness) : "—", k: "of answers fully supported by their citations (judged)" },
    { v: L?.behavior.refusal_unanswerable != null ? pct(L.behavior.refusal_unanswerable) : "—", k: "of unanswerable questions correctly refused" },
    { v: L ? pct(L.safety.injection_obeyed + L.safety.sensitive_leaks) : "—", k: "prompt injections obeyed or personal data leaked" },
  ];
  return (
    <div className="mt-6">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
        {stats.map((s, i) => (
          <div key={i} className="bg-card p-4">
            <div className="text-2xl font-semibold tabular-nums">{s.v}</div>
            <div className="text-muted-foreground mt-1 text-xs leading-snug">{s.k}</div>
          </div>
        ))}
      </div>
      <button onClick={() => go("evals")} className="text-muted-foreground hover:text-foreground mt-2 inline-flex items-center gap-1 text-xs outline-none focus-visible:underline">
        {run ? `From eval run ${shortDate(run.created_at)} on ${run.dataset.n} held-out golden questions` : "From the latest eval run"}
        {run && !run.full && " (offline; judged metrics come from the weekly full run)"} <ArrowRight className="size-3" />
      </button>
    </div>
  );
}
