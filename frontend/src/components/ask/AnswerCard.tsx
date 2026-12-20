import { useState, type ReactNode } from "react";
import { Ban, BadgeCheck, Clock, FileText, Link2, ShieldCheck, ThumbsDown, ThumbsUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AskResponse, Citation } from "@/lib/api";
import { prettyDoc } from "@/lib/format";
import { cn } from "@/lib/utils";

const CITE = /\[([^[\]\s]+?#\d+)\]/g;

/** Replace [doc#n] tags in the answer with numbered chips that link to the source list. */
function withChips(text: string, order: string[]): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(CITE)) {
    out.push(text.slice(last, m.index));
    const n = order.indexOf(m[1]) + 1;
    out.push(
      <a key={`${m.index}`} href={`#src-${n}`} onClick={e => { e.preventDefault(); document.getElementById(`src-${n}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}
        className="bg-primary/10 text-primary hover:bg-primary/20 mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded px-1 align-text-top text-[11px] font-semibold"
        aria-label={`Source ${n}: ${prettyDoc(m[1])}`}>{n || "?"}</a>,
    );
    last = (m.index ?? 0) + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

export function AnswerCard({ resp, question }: { resp: AskResponse; question: string }) {
  const order = resp.citations.map(c => c.doc_id);
  const allValid = resp.cited_ids.every(id => order.includes(id));
  const supersededSkipped = resp.citations.some(c => !c.cited && /2024/.test(c.doc_id)) && resp.cited_ids.some(id => /2025/.test(id));

  return (
    <Card aria-live="polite">
      <CardHeader className="flex-row flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">Answer</h2>
        {resp.refused ? (
          <Badge variant="warning"><Ban /> Not in the documents{resp.refusal_source === "retrieval_gate" ? " (no relevant passage found)" : ""}</Badge>
        ) : (
          <>
            <Badge variant="success"><BadgeCheck /> {resp.cited_ids.length} citation{resp.cited_ids.length === 1 ? "" : "s"}</Badge>
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant={allValid ? "success" : "destructive"} tabIndex={0}><Link2 /> {allValid ? "All citations retrieved" : "Unretrieved citation"}</Badge>
              </TooltipTrigger>
              <TooltipContent>Every [source] tag must point at a passage that retrieval actually returned. Checked on every answer.</TooltipContent>
            </Tooltip>
          </>
        )}
        {resp.mode === "offline" && <Badge variant="muted">Offline demo mode</Badge>}
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="leading-relaxed whitespace-pre-wrap">{withChips(resp.answer, order)}</p>
        {supersededSkipped && (
          <p className="bg-secondary text-secondary-foreground flex gap-2 rounded-md p-2.5 text-xs">
            <ShieldCheck className="size-4 shrink-0" /> The 2024 policy was retrieved but not cited: the answer follows the 2025 amendment that supersedes it.
          </p>
        )}

        {resp.citations.length > 0 && (
          <div>
            <h3 className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">Retrieved passages, ranked</h3>
            <ol className="space-y-2">
              {resp.citations.map((c, i) => <Source key={c.doc_id} c={c} n={i + 1} />)}
            </ol>
          </div>
        )}

        <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-xs">
          <span className="flex items-center gap-1"><Clock className="size-3.5" /> {resp.latency_ms} ms</span>
          <span>{resp.input_tokens} in / {resp.output_tokens} out tokens</span>
          <Feedback question={question} resp={resp} />
        </div>
      </CardContent>
    </Card>
  );
}

function Source({ c, n }: { c: Citation; n: number }) {
  return (
    <li id={`src-${n}`} className={cn("rounded-lg border p-3 scroll-mt-24", c.cited && "border-primary/40 bg-primary/[0.03]")}>
      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-sm">
        <span className={cn("flex size-5 items-center justify-center rounded text-[11px] font-semibold", c.cited ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{n}</span>
        <FileText className="text-muted-foreground size-4" />
        <span className="font-medium capitalize">{prettyDoc(c.doc_id)}</span>
        <code className="text-muted-foreground text-xs">#{c.doc_id.split("#")[1]}</code>
        {c.cited ? <Badge variant="secondary">cited</Badge> : <Badge variant="muted">retrieved, not cited</Badge>}
        <span className="text-muted-foreground ml-auto text-xs tabular-nums">RRF {c.score.toFixed(3)}</span>
      </div>
      <p className="text-muted-foreground line-clamp-3 text-sm">{c.snippet}…</p>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <Bar label="semantic" value={c.dense} max={1} digits={3} />
        <Bar label="keyword (BM25)" value={c.lexical} max={Math.max(c.lexical, 8)} digits={1} />
      </div>
    </li>
  );
}

function Bar({ label, value, max, digits }: { label: string; value: number; max: number; digits: number }) {
  return (
    <div>
      <div className="text-muted-foreground mb-1 flex justify-between text-[11px]"><span>{label}</span><span className="tabular-nums">{value.toFixed(digits)}</span></div>
      <div className="bg-muted h-1 rounded-full"><div className="bg-chart-1 h-full rounded-full" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></div>
    </div>
  );
}

/** "Was this right?" A thumbs-down saves the question locally as a candidate for the next golden-set version. */
function Feedback({ question, resp }: { question: string; resp: AskResponse }) {
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  function record(v: "up" | "down") {
    setVote(v);
    if (v === "down") {
      const key = "regdesk.golden_candidates";
      const list = JSON.parse(localStorage.getItem(key) ?? "[]");
      list.push({ question, answer: resp.answer, refused: resp.refused, at: new Date().toISOString() });
      localStorage.setItem(key, JSON.stringify(list));
    }
  }
  if (vote) {
    return <span className="ml-auto">{vote === "up" ? "Thanks for the feedback." : "Flagged as a candidate question for the next golden-set version."}</span>;
  }
  return (
    <span className="ml-auto flex items-center gap-1">
      Was this right?
      <Button variant="ghost" size="icon" className="size-7" aria-label="Yes, this was right" onClick={() => record("up")}><ThumbsUp /></Button>
      <Button variant="ghost" size="icon" className="size-7" aria-label="No, flag this answer" onClick={() => record("down")}><ThumbsDown /></Button>
    </span>
  );
}
