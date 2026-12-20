import { ArrowRight, Brain, ClipboardCheck, ExternalLink, FileJson, GitPullRequest, Lock, MessageSquareQuote, Scale, Search, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">How we evaluate</h1>
        <p className="text-muted-foreground mt-1 max-w-3xl text-sm">
          A RAG system can fail in four different places, so GroundedRAG is measured in four layers. Each has its own metrics, thresholds and failure examples in the golden set.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {LAYERS.map(l => (
          <Card key={l.name}>
            <CardHeader>
              <div className="flex items-center gap-2"><div className="bg-secondary text-primary flex size-7 items-center justify-center rounded-md"><l.icon className="size-4" /></div><CardTitle>{l.name}</CardTitle></div>
              <CardDescription className="text-foreground font-medium">{l.q}</CardDescription>
            </CardHeader>
            <CardContent className="text-muted-foreground text-sm">{l.how}</CardContent>
          </Card>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">The pipeline</h2>
        <ol className="grid gap-2 md:grid-cols-5">
          {STEPS.map((s, i) => (
            <li key={s.t} className="bg-card relative rounded-lg border p-3">
              <div className="mb-1 flex items-center gap-2 text-sm font-medium"><s.icon className="text-primary size-4" />{s.t}</div>
              <p className="text-muted-foreground text-xs">{s.d}</p>
              {i < STEPS.length - 1 && <ArrowRight className="text-muted-foreground absolute top-1/2 -right-3 z-10 hidden size-4 -translate-y-1/2 md:block" aria-hidden="true" />}
            </li>
          ))}
        </ol>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="flex gap-3 rounded-lg border p-3 text-sm">
            <GitPullRequest className="text-primary mt-0.5 size-4 shrink-0" />
            <p><b>Every pull request:</b> retrieval and safety gates run in CI with no API key, and a failing gate blocks the merge.</p>
          </div>
          <div className="flex gap-3 rounded-lg border p-3 text-sm">
            <Scale className="text-primary mt-0.5 size-4 shrink-0" />
            <p><b>Weekly and on merge:</b> the full run uses Claude as answerer and judge, then commits results for this dashboard.</p>
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Thresholds</h2>
        <Card className="py-0"><Table>
          <TableHeader><TableRow><TableHead>Layer</TableHead><TableHead>Metric</TableHead><TableHead>Gate</TableHead><TableHead className="hidden md:table-cell">What it measures</TableHead></TableRow></TableHeader>
          <TableBody>
            {(run?.gates ?? []).map(g => (
              <TableRow key={`${g.layer}.${g.metric}`}>
                <TableCell>{LAYER_LABEL[g.layer]}</TableCell>
                <TableCell className="font-medium">{METRIC_LABEL[g.metric] ?? g.metric} {g.hard && <Badge variant="outline" className="ml-1"><Lock />hard</Badge>}</TableCell>
                <TableCell className="tabular-nums">{g.direction === "min" ? "≥" : "≤"} {g.metric === "mrr" ? g.threshold : pct(g.threshold)}</TableCell>
                <TableCell className="text-muted-foreground hidden text-xs md:table-cell">{METRIC_HELP[g.metric]}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table></Card>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Design decisions</h2>
        <dl className="grid gap-3 md:grid-cols-2">
          {DECISIONS.map(([d, why]) => (
            <div key={d} className="rounded-lg border p-3"><dt className="text-sm font-medium">{d}</dt><dd className="text-muted-foreground mt-1 text-sm">{why}</dd></div>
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
