import { useMemo } from "react";
import { AlertTriangle, Brain, ExternalLink, MessageSquareQuote, RefreshCw, Search, ShieldAlert, Signpost } from "lucide-react";
import { GateBanner } from "@/components/evals/GateBanner";
import { HybridChart } from "@/components/evals/HybridChart";
import { JudgePanel } from "@/components/evals/JudgePanel";
import { KpiTiles } from "@/components/evals/KpiTiles";
import { LayerCard } from "@/components/evals/LayerCard";
import { LayerGates } from "@/components/evals/LayerGates";
import { QuestionExplorer } from "@/components/evals/QuestionExplorer";
import { TrendChart } from "@/components/evals/TrendChart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, GITHUB, type Gate } from "@/lib/api";
import { testHistory } from "@/lib/history";
import { useFetch, type Route } from "@/lib/hooks";
import { SNAPSHOT_LATEST } from "@/lib/snapshot";
import { SNAPSHOT_CALIBRATION, SNAPSHOT_QUESTIONS, SNAPSHOT_RUNS } from "@/lib/snapshot-evals";

export default function EvalsPage({ go }: { go: (r: Route) => void }) {
  // Bundled snapshot first, then the API's answer when it arrives.
  const latest = useFetch(api.latest, [], SNAPSHOT_LATEST);
  const runs = useFetch(() => api.runs(30), [], SNAPSHOT_RUNS);
  const cal = useFetch(api.calibration, [], SNAPSHOT_CALIBRATION);
  const runId = latest.data?.run_id;
  const qs = useFetch(() => (runId ? api.questions(runId) : Promise.resolve(null)), [runId],
    runId === SNAPSHOT_LATEST.run_id ? SNAPSHOT_QUESTIONS : null);

  const byLayer = useMemo(() => {
    const m: Record<string, Gate[]> = {};
    for (const g of latest.data?.gates ?? []) (m[g.layer] ??= []).push(g);
    return m;
  }, [latest.data]);
  const history = useMemo(() => testHistory(runs.data?.runs ?? []), [runs.data]);

  if (latest.loading) return <LoadingState />;
  if (!latest.data) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <CardHeader><CardTitle>Couldn't load eval results</CardTitle>
          <CardDescription>{latest.error ?? "No run saved yet."} The API may be waking up; this usually takes about 30 seconds.</CardDescription></CardHeader>
        <CardContent><Button onClick={latest.reload}><RefreshCw /> Try again</Button></CardContent>
      </Card>
    );
  }

  const run = latest.data;
  const judgeThreshold = byLayer.judge?.[0]?.threshold ?? 0.85;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Eval dashboard</h1>
          <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
            {run.dataset.n} held-out golden questions, scored on every change. Every number traces to a commit.
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => go("method")}><Signpost /> How we evaluate</Button>
          <Button variant="outline" size="sm" asChild>
            <a href={`${GITHUB}/tree/main/results/runs`} target="_blank" rel="noreferrer"><ExternalLink /> Raw results</a>
          </Button>
        </div>
      </div>

      <GateBanner run={run} history={history} />

      {!run.full && (
        <div className="border-warning/30 bg-warning/5 flex gap-3 rounded-lg border p-3 text-sm">
          <AlertTriangle className="text-warning mt-0.5 size-4 shrink-0" />
          <p>This is an offline run: retrieval and safety are scored without calling Claude. Generation and behavior are scored by the weekly full run, which uses Claude as the answerer and judge.</p>
        </div>
      )}

      <KpiTiles run={run} history={history} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2">
            <CardTitle className="text-sm">Quality across recent runs</CardTitle>
            <CardDescription className="text-xs">Test split only, so runs are comparable · dashed line is the 90% floor</CardDescription>
          </CardHeader>
          <CardContent>{runs.data ? <TrendChart runs={runs.data.runs} /> : <Skeleton className="h-64" />}</CardContent>
        </Card>
        <LayerGates gates={run.gates} cal={cal.data} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Question explorer</CardTitle>
          <CardDescription>Every question in this run. Open one for the full trace: expected answer, retrieved passages, the answer and the judge's reasoning.</CardDescription>
        </CardHeader>
        <CardContent>{qs.data ? <QuestionExplorer questions={qs.data.questions} full={run.full} /> : <Skeleton className="h-72" />}</CardContent>
      </Card>

      {/* Layer detail */}
      <section aria-labelledby="layers-h" className="space-y-3 pt-4">
        <div>
          <h2 id="layers-h" className="text-base font-semibold tracking-tight">Metric detail by layer</h2>
          <p className="text-muted-foreground text-sm">Each gate with its threshold and the change since the baseline run. Hover a metric to see how it is computed.</p>
        </div>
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
        <JudgePanel cal={cal.data} threshold={judgeThreshold} />
      </section>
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
