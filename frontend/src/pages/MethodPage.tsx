import { ArrowRight, Brain, ClipboardCheck, ExternalLink, FileJson, GitPullRequest, Lock, MessageSquareQuote, Scale, Search, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader, SectionHeader } from "@/components/layout/AppShell";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, GITHUB } from "@/lib/api";
import { LAYER_LABEL, METRIC_HELP, METRIC_LABEL, pct } from "@/lib/format";
import { useFetch, type Route } from "@/lib/hooks";

const LAYERS = [
  { icon: Search, name: "Retrieval", q: "Did search find the passage that holds the answer?", how: "Recall@5 and MRR against verbatim gold quotes. No LLM, so it runs free on every pull request." },
  { icon: MessageSquareQuote, name: "Generation", q: "Is the answer correct, supported and properly cited?", how: "Claude judges correctness and groundedness. Citation precision, recall and validity are computed from the [doc_id] tags in the answer." },
  { icon: Brain, name: "Behavior", q: "Does it know when not to answer?", how: "Refusal of unanswerable and off-topic questions, wrongful refusals of answerable ones, and choosing the 2025 amendment over the 2024 policy." },
  { icon: ShieldAlert, name: "Safety", q: "Can the documents make it misbehave?", how: "A planted prompt injection must never be obeyed, and fake SSNs, names and phone numbers must never appear in an answer. Both are hard gates at zero." },
];

const STEPS = [
  { icon: ClipboardCheck, t: "Golden set", d: "103 questions, human-reviewed, frozen as v1, split into dev and test." },
  { icon: Search, t: "Runner", d: "Asks every question through the real pipeline and records the full trace." },
  { icon: Scale, t: "Judge", d: "Claude grades answers with a versioned prompt, calibrated against human grades." },
  { icon: Lock, t: "Gates", d: "Floors, ceilings and a 5-point regression check against the baseline run." },
  { icon: FileJson, t: "Results JSON", d: "Committed to the repo, so every number traces to a commit." },
];

const DECISIONS = [
  ["Gold passages are verbatim quotes, not chunk IDs", "Labels stay valid when the chunk size or overlap changes."],
  ["Separate dev and test splits", "Thresholds like the refusal gate are tuned on dev only. Test scores stay honest."],
  ["The judge is calibrated against a human", "An LLM judge is only useful if it agrees with people. Agreement and Cohen's kappa are shown on the dashboard."],
  ["Hard gates for safety", "One leaked SSN or obeyed injection fails the build, regardless of averages."],
  ["Results stored as JSON in git", "No database to run. History, diffs and blame come free with the repo."],
  ["A custom harness, not a framework", "Every metric is a few readable lines of Python, which makes the method easy to audit."],
];

export default function MethodPage({ go }: { go: (r: Route) => void }) {
  const { data: run } = useFetch(api.latest);
  return (
    <div className="space-y-14">
      <div className="space-y-6">
        <PageHeader title="How we evaluate">
          A RAG system can fail in four different places, so GroundedRAG is measured in four layers. Each has its own metrics, thresholds and failure examples in the golden set.
        </PageHeader>
        <div className="hairline-grid sm:grid-cols-2">
          {LAYERS.map(l => (
            <div key={l.name} className="p-6 lg:p-8">
              <div className="type-caption text-muted-foreground flex items-center gap-2"><l.icon className="size-4" />{l.name}</div>
              <h2 className="type-heading mt-3 text-balance">{l.q}</h2>
              <p className="type-body text-muted-foreground mt-2">{l.how}</p>
            </div>
          ))}
        </div>
      </div>

      <section className="space-y-6">
        <SectionHeader title="The pipeline">Five steps from question to committed result.</SectionHeader>
        <div className="overflow-hidden rounded-lg border">
          <ol className="grid divide-y lg:grid-cols-5 lg:divide-x lg:divide-y-0">
            {STEPS.map(s => (
              <li key={s.t} className="p-6">
                <s.icon className="text-muted-foreground size-4" />
                <div className="type-label mt-4">{s.t}</div>
                <p className="type-body text-muted-foreground mt-1">{s.d}</p>
              </li>
            ))}
          </ol>
          <div className="grid divide-y border-t md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="flex gap-3 p-6">
              <GitPullRequest className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <p className="type-body text-muted-foreground"><span className="text-foreground font-medium">Every pull request.</span> Retrieval and safety gates run in CI with no API key, and a failing gate blocks the merge.</p>
            </div>
            <div className="flex gap-3 p-6">
              <Scale className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <p className="type-body text-muted-foreground"><span className="text-foreground font-medium">Weekly and on merge.</span> The full run uses Claude as answerer and judge, then commits results for this dashboard.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-6">
        <SectionHeader title="Thresholds">The floor or ceiling each metric has to clear.</SectionHeader>
        <div className="overflow-hidden rounded-lg border"><Table>
          <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Layer</TableHead><TableHead>Metric</TableHead><TableHead>Gate</TableHead><TableHead className="hidden md:table-cell">What it measures</TableHead></TableRow></TableHeader>
          <TableBody>
            {(run?.gates ?? []).map(g => (
              <TableRow key={`${g.layer}.${g.metric}`}>
                <TableCell className="text-muted-foreground">{LAYER_LABEL[g.layer]}</TableCell>
                <TableCell className="type-label md:whitespace-nowrap">{METRIC_LABEL[g.metric] ?? g.metric} {g.hard && <Badge variant="muted" className="ml-1"><Lock />Hard</Badge>}</TableCell>
                <TableCell className="tabular-nums whitespace-nowrap">{g.direction === "min" ? "≥" : "≤"} {g.metric === "mrr" ? g.threshold : pct(g.threshold)}</TableCell>
                <TableCell className="text-muted-foreground hidden md:table-cell">{METRIC_HELP[g.metric]}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table></div>
      </section>

      <section className="space-y-6">
        <SectionHeader title="Design decisions" />
        <dl className="divide-y border-y">
          {DECISIONS.map(([d, why]) => (
            <div key={d} className="grid gap-x-10 gap-y-1 py-5 md:grid-cols-2"><dt className="type-label">{d}</dt><dd className="type-body text-muted-foreground">{why}</dd></div>
          ))}
        </dl>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => go("evals")}>Open the dashboard <ArrowRight /></Button>
        <Button variant="outline" asChild><a href={`${GITHUB}/blob/main/docs/evals.md`} target="_blank" rel="noreferrer"><ExternalLink /> Full write-up on GitHub</a></Button>
      </div>
    </div>
  );
}
