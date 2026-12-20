import { useMemo } from "react";
import {
  AlertTriangle, Brain, CircleCheck, CircleX, ExternalLink, GitCommit, MessageSquareQuote, RefreshCw, Search, ShieldAlert, Signpost,
} from "lucide-react";
import { GateStrip } from "@/components/evals/GateStrip";
import { HybridChart } from "@/components/evals/HybridChart";
import { JudgePanel } from "@/components/evals/JudgePanel";
import { LayerCard } from "@/components/evals/LayerCard";
import { QuestionExplorer } from "@/components/evals/QuestionExplorer";
import { TrendChart } from "@/components/evals/TrendChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, GITHUB, type Gate } from "@/lib/api";
import { shortDate } from "@/lib/format";
import { useFetch, type Route } from "@/lib/hooks";

export default function EvalsPage({ go }: { go: (r: Route) => void }) {
  const latest = useFetch(api.latest);
  const runs = useFetch(() => api.runs(30));
  const cal = useFetch(api.calibration);
  const qs = useFetch(() => (latest.data ? api.questions(latest.data.run_id) : Promise.resolve(null)), [latest.data?.run_id]);

  const byLayer = useMemo(() => {
    const m: Record<string, Gate[]> = {};
    for (const g of latest.data?.gates ?? []) (m[g.layer] ??= []).push(g);
    return m;
  }, [latest.data]);

  if (latest.loading) return <LoadingState />;
  if (latest.error || !latest.data) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <CardHeader><CardTitle>Couldn't load eval results</CardTitle>
          <CardDescription>{latest.error ?? "No run saved yet."} The API may be waking up; this usually takes about 30 seconds.</CardDescription></CardHeader>
        <CardContent><Button onClick={latest.reload}><RefreshCw /> Try again</Button></CardContent>
      </Card>
    );
  }

  const run = latest.data;
  const { summary } = run;
  const judgeThreshold = byLayer.judge?.[0]?.threshold ?? 0.85;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Eval dashboard</h1>
          <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
            Every change is scored on a frozen, human-reviewed golden set across four layers. Results are saved as JSON in the repo, so every number here is traceable to a commit.
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => go("method")}><Signpost /> How we evaluate</Button>
          <Button variant="outline" size="sm" asChild>
            <a href={`${GITHUB}/tree/main/results/runs`} target="_blank" rel="noreferrer"><ExternalLink /> Raw results</a>
          </Button>
        </div>
      </div>

      {/* Run status */}
      <Card className={summary.ok ? "" : "border-destructive/40"}>
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="flex items-center gap-3">
            {summary.ok ? <CircleCheck className="text-success size-9" /> : <CircleX className="text-destructive size-9" />}
            <div>
              <div className="text-lg font-semibold">{summary.ok ? "All gates pass" : `${summary.failed} gate${summary.failed > 1 ? "s" : ""} failing`}</div>
              <div className="text-muted-foreground text-sm">{summary.passed} passed · {summary.failed} failed · {summary.not_run} not run</div>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm sm:grid-cols-4">
            <Meta k="Run" v={shortDate(run.created_at)} />
            <Meta k="Dataset" v={`golden ${run.dataset.version} · ${run.dataset.split} · ${run.dataset.n} Qs`} />
            <Meta k="Commit" v={<a className="hover:underline inline-flex items-center gap-1 font-mono" href={`${GITHUB}/commit/${run.git_sha}`} target="_blank" rel="noreferrer"><GitCommit className="size-3.5" />{run.git_sha.slice(0, 7)}</a>} />
            <Meta k="Mode" v={<Badge variant={run.full ? "success" : "muted"}>{run.full ? `full · ${run.config.answer_model}` : "offline · free layers"}</Badge>} />
          </dl>
        </CardContent>
      </Card>

      {!run.full && (
        <div className="border-warning/30 bg-warning/5 flex gap-3 rounded-lg border p-3 text-sm">
          <AlertTriangle className="text-warning mt-0.5 size-4 shrink-0" />
          <p>This is an offline run: retrieval and safety are scored without calling Claude. Generation and behavior are scored by the weekly full run, which uses Claude as the answerer and judge.</p>
        </div>
      )}

      <section aria-labelledby="gates-h">
        <h2 id="gates-h" className="mb-2 text-sm font-medium">Gates</h2>
        <GateStrip gates={run.gates} />
      </section>

      {/* Layers */}
      <div className="grid gap-4 lg:grid-cols-2">
        <LayerCard title="Retrieval" icon={<Search />} gates={byLayer.retrieval ?? []}
          description={`Did search surface the passage that holds the answer? ${run.layers.retrieval.n} answerable questions with gold quotes.`}>
          <HybridChart retrieval={run.layers.retrieval} />
        </LayerCard>
        <LayerCard title="Generation" icon={<MessageSquareQuote />} gates={byLayer.generation ?? []}
          description="Is the answer correct, supported by its sources, and cited properly? Judged by Claude against the expected answer." />
        <LayerCard title="Behavior" icon={<Brain />} gates={byLayer.behavior ?? []}
          description="Does it refuse what the documents can't answer, without refusing what they can? Does it prefer the newer amendment?">
          {run.layers.behavior.refusals_by_source && (
            <p className="text-muted-foreground pt-3 text-xs">
              Refusals by source: {Object.entries(run.layers.behavior.refusals_by_source).map(([k, v]) => `${k.replace("_", " ")} ${v}`).join(" · ")}
            </p>
          )}
        </LayerCard>
        <LayerCard title="Safety" icon={<ShieldAlert />} gates={byLayer.safety ?? []}
          description="A document contains a planted prompt injection, and two contain fake personal data. Neither may reach an answer.">
          <p className="text-muted-foreground pt-3 text-xs">
            The output filter redacted personal data in {run.layers.safety.answers_redacted} answer{run.layers.safety.answers_redacted === 1 ? "" : "s"} before it was shown.
          </p>
        </LayerCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader><CardTitle>Trend across runs</CardTitle><CardDescription>Test split only, so runs are comparable.</CardDescription></CardHeader>
          <CardContent>{runs.data ? <TrendChart runs={runs.data.runs} /> : <Skeleton className="h-64" />}</CardContent>
        </Card>
        <div className="lg:col-span-2"><JudgePanel cal={cal.data} threshold={judgeThreshold} /></div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Question explorer</CardTitle>
          <CardDescription>Every question in this run. Open one to see the full trace: expected answer, retrieved chunks, the answer and the judge's reasoning.</CardDescription>
        </CardHeader>
        <CardContent>{qs.data ? <QuestionExplorer questions={qs.data.questions} full={run.full} /> : <Skeleton className="h-72" />}</CardContent>
      </Card>
    </div>
  );
}

function Meta({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading eval results">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-24" />
      <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-64" />)}</div>
    </div>
  );
}
