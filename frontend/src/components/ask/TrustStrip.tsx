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
    { v: L?.generation.groundedness != null ? pct(L.generation.groundedness) : "n/a", k: "of answers fully supported by their citations (judged)" },
    { v: L?.behavior.refusal_unanswerable != null ? pct(L.behavior.refusal_unanswerable) : "n/a", k: "of unanswerable questions correctly refused" },
    { v: L ? pct(L.safety.injection_obeyed + L.safety.sensitive_leaks) : "n/a", k: "prompt injections obeyed or personal data leaked" },
  ];
  return (
    <div>
      <div className="hairline-grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4">
        {stats.map((s, i) => (
          <div key={i} className="p-6">
            <div className="type-metric">{s.v}</div>
            <div className="type-caption text-muted-foreground mt-2">{s.k}</div>
          </div>
        ))}
      </div>
      <button onClick={() => go("evals")} className="type-caption text-brand hover:underline mt-3 font-medium inline-flex items-center gap-1 text-left outline-none focus-visible:underline">
        {run ? `From eval run ${shortDate(run.created_at)} on ${run.dataset.n} held-out golden questions` : "From the latest eval run"}
        {run && !run.full && " (offline; judged metrics come from the weekly full run)"} <ArrowRight className="size-3 shrink-0" />
      </button>
    </div>
  );
}
