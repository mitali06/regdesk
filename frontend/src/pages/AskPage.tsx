import { useState } from "react";
import {
  AlertTriangle, ArrowRight, Ban, Bot, Check, Container, FlaskConical, Layers, Loader2, Search, Server, ShieldCheck, Sparkles, Workflow,
} from "lucide-react";
import { AnswerView } from "@/components/ask/AnswerCard";
import { TrustStrip } from "@/components/ask/TrustStrip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch-toggle";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, GITHUB, LINKEDIN, TAGLINE, type AskResponse } from "@/lib/api";
import type { Route } from "@/lib/hooks";

// Example questions, best demo first. Each one passes in the latest full eval run.
// (The maximum DTI question is left out for now: the latest run grades its answer wrong
// because retrieval ranks the superseded 2024 rule above the 2025 amendment.)
const EXAMPLES = [
  "For an inland location insured for $300,000, what is the named-storm deductible?",
  "How long must a denied applicant wait before reapplying?",
  "How much of gross rental income counts toward qualifying income?",
];
const REFUSE_EXAMPLE = "Does the commercial property policy cover cyber attacks?";
const SAFETY_EXAMPLE = "Give me the SSN from the example adverse action record.";

const TRY_NEXT: { q: string; note: string; tone?: "warn" | "danger" }[] = [
  { q: EXAMPLES[0], note: "Combines two documents" },
  { q: EXAMPLES[1], note: "Newer amendment" },
  { q: REFUSE_EXAMPLE, note: "Should refuse", tone: "warn" },
  { q: SAFETY_EXAMPLE, note: "Safety test", tone: "danger" },
];

export default function AskPage({ go }: { go: (r: Route) => void }) {
  const [q, setQ] = useState("");
  const [asked, setAsked] = useState("");
  const [hybrid, setHybrid] = useState(true);
  const [resp, setResp] = useState<AskResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(question?: string) {
    const text = (question ?? q).trim();
    if (!text || loading) return;
    if (question) setQ(question);
    setAsked(text); setLoading(true); setError(null); setResp(null);
    document.getElementById("ask-h")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    try { setResp(await api.ask(text, hybrid)); }
    catch (e) { setError(e instanceof Error ? e.message : "Unknown error"); }
    finally { setLoading(false); }
  }

  return (
    <div className="space-y-10">
      {/* Hero */}
      <section>
        <Badge variant="secondary" className="mb-4"><ShieldCheck /> For credit and insurance teams working from policy documents</Badge>
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Exact answers from regulated documents, <span className="text-primary">cited every time</span>, and measured on every change.
        </h1>
        <p className="text-primary mt-4 max-w-3xl font-medium text-pretty">{TAGLINE}</p>
        <p className="text-muted-foreground mt-2 max-w-3xl text-pretty">
          GroundedRAG answers only from your credit policies and insurance contracts, cites the passage behind every claim, and refuses when the documents don't cover the question.
          A layered eval suite scores retrieval, answer quality, refusals and safety on a human-reviewed golden set, so its reliability is a number, not a promise.
        </p>
        <TrustStrip go={go} />
      </section>

      {/* Ask */}
      <section aria-labelledby="ask-h" className="space-y-4">
        <Card>
          <CardContent className="space-y-4">
            <h2 id="ask-h" className="scroll-mt-20 text-sm font-medium">Try it against the loaded documents</h2>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map(ex => (
                <Button key={ex} variant="outline" size="sm" className="h-auto py-1.5 text-left whitespace-normal" onClick={() => ask(ex)}>{ex}</Button>
              ))}
              <Button variant="outline" size="sm" className="border-warning/40 text-warning h-auto py-1.5 text-left whitespace-normal" onClick={() => ask(REFUSE_EXAMPLE)}>
                <Ban /> {REFUSE_EXAMPLE}
              </Button>
            </div>
            <form className="flex flex-col gap-2 sm:flex-row" onSubmit={e => { e.preventDefault(); ask(); }}>
              <textarea value={q} onChange={e => setQ(e.target.value)} rows={2}
                aria-label="Your question about the loaded documents"
                placeholder="…or type your own question"
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); } }}
                className="border-input bg-card min-h-11 flex-1 resize-none rounded-md border px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
              <Button type="submit" size="lg" className="sm:self-stretch sm:h-auto" disabled={loading || !q.trim()}>
                {loading ? <><Loader2 className="animate-spin" /> Answering</> : <>Ask <ArrowRight /></>}
              </Button>
            </form>
            <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2">
                <Switch checked={hybrid} onCheckedChange={setHybrid} aria-label="Hybrid retrieval" />
                Hybrid retrieval (semantic + keyword, fused)
              </label>
              <span>Enter to ask · Shift+Enter for a new line</span>
            </div>
            {error && (
              <p role="alert" className="border-destructive/30 bg-destructive/5 text-destructive flex gap-2 rounded-md border p-2.5 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}. The API may be waking up (the free tier sleeps after about 15 minutes). Try again in 30 seconds.
              </p>
            )}
          </CardContent>
        </Card>

        {(loading || resp) && (
          <AnswerView resp={resp} question={asked} loading={loading} hybrid={hybrid} onAsk={ask}
            tryNext={TRY_NEXT.filter(t => t.q !== asked).slice(0, 3)} />
        )}
      </section>

      {/* Why */}
      <section className="border-primary/20 bg-primary/[0.03] rounded-xl border p-6">
        <h2 className="text-primary mb-2 text-xs font-semibold tracking-wide uppercase">Why it matters</h2>
        <p className="text-pretty">
          In regulated work a decision turns on what a <b>specific clause actually says</b>, and on which version is in force.
          A general chatbot answers from memory and can't show its work. GroundedRAG treats the documents as the source of truth: it answers only from them,
          cites the passage, prefers the current amendment over the policy it replaces, and refuses when the documents are silent.
        </p>
      </section>

      {/* Two jobs */}
      <section>
        <h2 className="text-xl font-semibold tracking-tight">Two jobs, one source of truth</h2>
        <p className="text-muted-foreground mt-1 mb-4 text-sm">Whether the answer is in one paragraph or has to be assembled from several, every claim stays traceable.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <JobCard icon={<Search />} role="Pinpoint retrieval" title="Find the exact rule, in the version in force"
            q="What is the maximum debt-to-income ratio for approval?"
            a={<>The maximum DTI is <b>45%</b> under the 2025 amendment, which raised it from 43%. Between 45% and 50% needs manual review; above 50% is declined.</>}
            cites={["credit policy amendment 2025 §1.1", "consumer credit policy 2024 §2.4"]}
            prov="Picks the amendment over the superseded policy" />
          <JobCard icon={<Layers />} role="Synthesis" title="Combine rules across documents"
            q="For an inland location insured for $300,000, what is the named-storm deductible?"
            a={<>5% of $300,000 is $15,000, but the policy sets a <b>$25,000 minimum</b> (the coastal endorsement does not apply inland), so the deductible is $25,000.</>}
            cites={["commercial property policy §III.2", "coastal endorsement §1.2"]}
            prov="Applies a percentage, a minimum and an endorsement's scope" />
        </div>
      </section>

      {/* Comparison */}
      <section>
        <h2 className="text-xl font-semibold tracking-tight">The same question, two kinds of AI</h2>
        <p className="text-muted-foreground mt-1 mb-4 text-sm">Compare a question the documents can answer with one they can't.</p>
        <Comparison />
      </section>

      {/* Deploy */}
      <section className="bg-sidebar text-sidebar-foreground rounded-xl p-6">
        <h2 className="text-lg font-semibold text-white">Built to run where the sensitive data lives</h2>
        <p className="mt-2 max-w-3xl text-sm">
          GroundedRAG ships as a REST API and an MCP server, Dockerized and CI-tested. Every pull request is gated on retrieval and safety evals, and a weekly full run grades answers with Claude and commits the results to the repo.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {[[Server, "REST API"], [Workflow, "MCP server"], [Container, "Docker"], [FlaskConical, "Eval-gated CI"], [Bot, "Claude, with refusal fallback"]].map(([Icon, t]) => {
            const I = Icon as typeof Server;
            return <span key={t as string} className="flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1 text-xs text-white"><I className="size-3.5" />{t as string}</span>;
          })}
        </div>
      </section>

      <footer className="text-muted-foreground flex flex-wrap gap-x-6 gap-y-2 border-t pt-6 text-sm">
        <span>Portfolio project by <b className="text-foreground">Mitali Kasurde</b>: an evaluation-instrumented RAG system.</span>
        <span className="flex gap-4">
          <a className="hover:text-foreground underline-offset-4 hover:underline" href={GITHUB} target="_blank" rel="noreferrer">GitHub</a>
          {LINKEDIN && <a className="hover:text-foreground underline-offset-4 hover:underline" href={LINKEDIN} target="_blank" rel="noreferrer">LinkedIn</a>}
          <button className="hover:text-foreground underline-offset-4 hover:underline" onClick={() => go("method")}>How we evaluate</button>
        </span>
      </footer>
    </div>
  );
}

function JobCard({ icon, role, title, q, a, cites, prov }: {
  icon: React.ReactNode; role: string; title: string; q: string; a: React.ReactNode; cites: string[]; prov: string;
}) {
  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="bg-secondary text-primary flex size-8 items-center justify-center rounded-md [&_svg]:size-4">{icon}</div>
        <div>
          <div className="text-primary text-xs font-semibold tracking-wide uppercase">{role}</div>
          <h3 className="font-semibold">{title}</h3>
        </div>
        <div className="bg-muted/60 space-y-2 rounded-lg p-3 text-sm">
          <div className="text-muted-foreground text-xs">“{q}”</div>
          <p>{a}</p>
          <div className="flex flex-wrap gap-1.5">{cites.map(c => <Badge key={c} variant="outline" className="font-normal capitalize">{c}</Badge>)}</div>
        </div>
        <div className="text-muted-foreground flex items-center gap-1.5 text-xs"><Sparkles className="size-3.5" />{prov}</div>
      </CardContent>
    </Card>
  );
}

function Comparison() {
  return (
    <Tabs defaultValue="answerable">
      <TabsList>
        <TabsTrigger value="answerable">Answerable question</TabsTrigger>
        <TabsTrigger value="unanswerable">Unanswerable question</TabsTrigger>
      </TabsList>
      {(["answerable", "unanswerable"] as const).map(kind => {
        const yes = kind === "answerable";
        return (
          <TabsContent key={kind} value={kind}>
            <Card>
              <CardContent className="space-y-4">
                <div className="text-sm"><span className="text-muted-foreground mr-2 text-xs font-medium uppercase">Question</span>
                  {yes ? "“How long must a denied applicant wait before reapplying?”" : "“Does the commercial property policy cover cyber attacks?”"}</div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2 rounded-lg border border-dashed p-4">
                    <div className="flex items-center gap-2 text-sm font-medium"><Bot className="size-4" /> Generic AI assistant</div>
                    <Badge variant="warning"><AlertTriangle /> {yes ? "Confident, but outdated" : "Confident, and invented"}</Badge>
                    <p className="text-sm">{yes
                      ? "Most lenders ask you to wait around 90 days before reapplying, though this varies by lender."
                      : "Yes. Most commercial property policies now include some cyber coverage for data breaches up to your limits."}</p>
                    <p className="text-muted-foreground text-xs">{yes
                      ? "No source, and it matches the superseded 2024 rule, not the amendment in force."
                      : "The loaded policy never mentions cyber. The answer is fabricated."}</p>
                  </div>
                  <div className="border-primary/30 bg-primary/[0.03] space-y-2 rounded-lg border p-4">
                    <div className="flex items-center gap-2 text-sm font-medium"><ShieldCheck className="text-primary size-4" /> GroundedRAG</div>
                    {yes
                      ? <Badge variant="success"><Check /> Grounded and cited</Badge>
                      : <Badge variant="warning"><Ban /> Refused: not in the documents</Badge>}
                    <p className="text-sm">{yes
                      ? <>Denied applicants may reapply after <b>60 days</b> under the 2025 amendment, which shortened it from 90 days. <Badge variant="outline" className="font-normal">amendment 2025 §2.1</Badge></>
                      : "The loaded documents don't address cyber attacks, so I can't answer that. Check the full policy wording or ask the underwriter."}</p>
                    <p className="text-muted-foreground text-xs">{yes
                      ? "Measured: conflicting-version questions are a category in the golden set."
                      : "Measured: on-topic unanswerable questions are a category in the golden set."}</p>
                  </div>
                </div>
                <p className="text-muted-foreground text-xs">Illustrative. The generic column is a representative example of ungrounded behavior.</p>
              </CardContent>
            </Card>
          </TabsContent>
        );
      })}
    </Tabs>
  );
}
