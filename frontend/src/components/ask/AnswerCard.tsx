import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Ban, BadgeCheck, ChevronDown, FileText, Link2, ShieldCheck, ThumbsDown, ThumbsUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AskResponse, Citation } from "@/lib/api";
import { docName, prettyDoc } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Pipeline } from "./Pipeline";

const CITE = /\[([^[\]\s]+?#\d+)\]/g;

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Reveal the answer a few words at a time, so it reads like it is being written. The full
 * answer has already arrived; this only paces the display. Off for people who reduce motion.
 */
function useReveal(text: string) {
  const words = useMemo(() => text.split(/(\s+)/), [text]);
  const [n, setN] = useState(() => (reduceMotion() ? words.length : 0));
  useEffect(() => {
    if (reduceMotion()) { setN(words.length); return; }
    setN(0);
    const id = setInterval(() => setN(v => {
      if (v >= words.length) { clearInterval(id); return v; }
      return v + 3;
    }), 28);
    return () => clearInterval(id);
  }, [words]);
  const done = n >= words.length;
  // Hide a citation tag that is only half revealed, such as "[consumer_credit".
  const shown = done ? text : words.slice(0, n).join("").replace(/\[[^\]]*$/, "");
  return { shown, done };
}

/** Replace [doc#n] tags in the answer with numbered chips tied to the sources panel. */
function withChips(text: string, order: string[], active: number | null, setActive: (n: number | null) => void): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(CITE)) {
    out.push(text.slice(last, m.index));
    const n = order.indexOf(m[1]) + 1;
    out.push(
      <a key={`${m.index}`} href={`#src-${n}`}
        onMouseEnter={() => setActive(n)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(n)} onBlur={() => setActive(null)}
        onClick={e => { e.preventDefault(); setActive(n); document.getElementById(`src-${n}`)?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "nearest" }); }}
        className={cn("mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded px-1 align-text-top text-[11px] font-semibold transition-colors outline-none",
          active === n ? "bg-primary text-primary-foreground ring-primary/20 ring-[3px]" : "bg-secondary text-secondary-foreground hover:bg-primary/15")}
        aria-label={`Source ${n}: ${prettyDoc(m[1])}`}>{n || "?"}</a>,
    );
    last = (m.index ?? 0) + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9$%.]{4,}|\$?\d[\d,.%]*/g) ?? []);

/**
 * The sentence of a passage that shares the most words with the answer sentences that cite it:
 * what the citation most likely backs. Returns null when nothing matches clearly.
 */
function bestSentence(snippet: string, answer: string, docId: string): string | null {
  const citing = answer.split(/(?<=[.!?])\s+/).filter(s => s.includes(`[${docId}]`)).join(" ");
  const a = words(citing || answer);
  let best: string | null = null;
  let score = 2;
  for (const s of snippet.split(/(?<=[.;])\s+/)) {
    const hits = [...words(s)].filter(w => a.has(w)).length;
    if (hits > score) { score = hits; best = s; }
  }
  return best;
}

function Highlighted({ text, mark }: { text: string; mark: string | null }) {
  if (!mark || !text.includes(mark)) return <>{text}</>;
  const i = text.indexOf(mark);
  return <>{text.slice(0, i)}<mark className="rounded-sm bg-amber-100 px-0.5 text-foreground">{mark}</mark>{text.slice(i + mark.length)}</>;
}

/** The answer area: pipeline, streamed answer and linked sources side by side. */
export function AnswerView({ resp, question, loading, hybrid, tryNext, onAsk }: {
  resp: AskResponse | null; question: string; loading: boolean; hybrid: boolean;
  tryNext: { q: string; note: string; tone?: "warn" | "danger" }[]; onAsk: (q: string) => void;
}) {
  const [active, setActive] = useState<number | null>(null);
  const answer = resp?.answer ?? "";
  const { shown, done } = useReveal(answer);
  const order = resp?.citations.map(c => c.doc_id) ?? [];
  const allValid = resp ? resp.cited_ids.every(id => order.includes(id)) : true;
  const supersededSkipped = !!resp && resp.citations.some(c => !c.cited && /2024/.test(c.doc_id)) && resp.cited_ids.some(id => /2025/.test(id));
  const cited = resp?.citations.map((c, i) => ({ c, n: i + 1 })).filter(x => x.c.cited) ?? [];
  const others = resp?.citations.map((c, i) => ({ c, n: i + 1 })).filter(x => !x.c.cited) ?? [];
  const docsCited = new Set(cited.map(x => docName(x.c.doc_id))).size;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Card aria-live="polite" className="animate-in-up">
          <CardContent className="space-y-4">
            <div className="border-b pb-4"><Pipeline loading={loading} resp={resp} hybrid={hybrid} /></div>
            {!resp ? (
              <div className="space-y-2.5" aria-hidden="true"><Skeleton className="h-4" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-3/5" /></div>
            ) : (
              <>
                <p className="text-[16px] leading-[1.7] whitespace-pre-wrap">
                  {withChips(shown, order, active, setActive)}
                  {!done && <span className="bg-primary ml-0.5 inline-block h-[1.1em] w-0.5 animate-pulse align-text-bottom" aria-hidden="true" />}
                </p>
                <div className={cn("flex flex-wrap items-center gap-2 transition-opacity", done ? "opacity-100" : "opacity-0")}>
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
                </div>
                {supersededSkipped && (
                  <p className="bg-secondary text-secondary-foreground flex gap-2 rounded-md p-2.5 text-xs">
                    <ShieldCheck className="size-4 shrink-0" /> The 2024 policy was retrieved but not cited: the answer follows the 2025 amendment that supersedes it.
                  </p>
                )}
                <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-xs">
                  <span className="tabular-nums">{resp.input_tokens} in / {resp.output_tokens} out tokens</span>
                  <Feedback question={question} resp={resp} />
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {tryNext.length > 0 && (
          <Card>
            <CardContent className="space-y-2">
              <h3 className="text-sm font-semibold">Try next</h3>
              {tryNext.map(t => (
                <button key={t.q} type="button" disabled={loading} onClick={() => onAsk(t.q)}
                  className="hover:bg-muted/60 flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60">
                  <span>{t.q}</span>
                  <span className={cn("shrink-0 text-xs", t.tone === "warn" ? "text-warning" : t.tone === "danger" ? "text-destructive" : "text-muted-foreground")}>{t.note}</span>
                </button>
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      <aside aria-label="Sources" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold">Sources</h2>
          {resp && !resp.refused && <span className="text-muted-foreground text-xs">Hover a citation to see its passage</span>}
        </div>
        {!resp && [0, 1].map(i => <Skeleton key={i} className="h-28 rounded-xl" />)}
        {resp && cited.length === 0 && (
          <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">
            No passage was cited. {resp.citations.length ? "The closest passages are listed below, so you can check that the refusal was right." : ""}
          </p>
        )}
        {cited.map(({ c, n }) => <Source key={c.doc_id} c={c} n={n} active={active === n} answer={answer} />)}
        {others.length > 0 && <Others items={others} defaultOpen={cited.length === 0} />}
        {resp && (
          <Card className="gap-3 py-4">
            <CardContent className="space-y-3">
              <h3 className="text-[13px] font-semibold">How this answer was checked</h3>
              <dl className="grid grid-cols-3 gap-3">
                <Stat k="Passages retrieved" v={resp.citations.length} />
                <Stat k="Documents cited" v={docsCited} />
                <Stat k="End to end" v={`${(resp.latency_ms / 1000).toFixed(1)} s`} />
              </dl>
            </CardContent>
          </Card>
        )}
      </aside>
    </div>
  );
}

function Stat({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div>
      <dd className="text-xl font-semibold tabular-nums">{v}</dd>
      <dt className="text-muted-foreground text-xs">{k}</dt>
    </div>
  );
}

function Source({ c, n, active, answer }: { c: Citation; n: number; active: boolean; answer: string }) {
  const mark = useMemo(() => bestSentence(c.snippet, answer, c.doc_id), [c.snippet, answer, c.doc_id]);
  return (
    <div id={`src-${n}`} className={cn("bg-card scroll-mt-24 rounded-xl border p-3.5 transition-all",
      active ? "border-primary/50 bg-primary/[0.03] ring-primary/15 ring-[3px]" : "")}>
      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="bg-primary text-primary-foreground flex size-5 items-center justify-center rounded text-[11px] font-semibold">{n}</span>
        <span className="font-semibold capitalize">{prettyDoc(c.doc_id)}</span>
        <code className="text-muted-foreground text-xs">#{c.doc_id.split("#")[1]}</code>
        <span className="text-success ml-auto text-xs font-semibold">Cited</span>
      </div>
      <p className="text-[13px] leading-relaxed text-foreground/80"><Highlighted text={`${c.snippet}…`} mark={mark} /></p>
      <ScoreBars c={c} />
    </div>
  );
}

function Others({ items, defaultOpen }: { items: { c: Citation; n: number }[]; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-dashed">
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="text-muted-foreground flex w-full items-center justify-between px-3.5 py-2.5 text-[13px] outline-none focus-visible:underline">
        <span>{items.length} more passage{items.length === 1 ? "" : "s"} retrieved, not cited</span>
        <span className="text-primary flex items-center gap-1 font-medium">{open ? "Hide" : "Show ranking"}<ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} /></span>
      </button>
      {open && (
        <ol className="space-y-2 px-3.5 pb-3">
          {items.map(({ c, n }) => (
            <li key={c.doc_id} id={`src-${n}`} className="rounded-lg border bg-card p-3">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-[13px]">
                <span className="bg-muted text-muted-foreground flex size-5 items-center justify-center rounded text-[11px] font-semibold">{n}</span>
                <FileText className="text-muted-foreground size-3.5" />
                <span className="font-medium capitalize">{prettyDoc(c.doc_id)}</span>
                <span className="text-muted-foreground ml-auto text-xs tabular-nums">RRF {c.score.toFixed(3)}</span>
              </div>
              <p className="text-muted-foreground line-clamp-2 text-xs">{c.snippet}…</p>
              <ScoreBars c={c} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function ScoreBars({ c }: { c: Citation }) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-3">
      <Bar label="semantic" value={c.dense} max={1} digits={3} />
      <Bar label="keyword (BM25)" value={c.lexical} max={Math.max(c.lexical, 8)} digits={1} />
    </div>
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
  useEffect(() => setVote(null), [resp]);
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
