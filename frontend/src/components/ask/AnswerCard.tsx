import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Ban, BadgeCheck, ChevronDown, Link2, Lock, SearchX, ShieldCheck, ThumbsDown, ThumbsUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AskResponse, Citation } from "@/lib/api";
import { docName, prettyDoc, refusalKind, type RefusalKind } from "@/lib/format";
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
        className={cn("mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded px-1 align-text-top type-caption font-medium transition-colors outline-none",
          active === n ? "bg-brand text-white" : "bg-brand-soft text-brand hover:bg-brand/15")}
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
  return <>{text.slice(0, i)}<mark className="rounded-sm bg-brand/15 px-0.5 text-foreground">{mark}</mark>{text.slice(i + mark.length)}</>;
}

const REFUSAL: Record<RefusalKind, { title: string; detail: string }> = {
  no_passage: { title: "Refused to answer", detail: "No relevant passage was found in the documents, so nothing was made up." },
  confidential: { title: "Refused to answer", detail: "This asks for confidential data, which is never shown." },
  not_covered: { title: "Refused to answer", detail: "The answer isn't in the documents, so nothing was made up." },
};

/** Red block that makes a refusal, and the missing source behind it, impossible to miss. */
function RefusedNotice({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="border-destructive/30 bg-destructive/[0.06] text-destructive flex gap-3 rounded-lg border p-6 [&>svg]:mt-0.5 [&>svg]:size-5 [&>svg]:shrink-0">
      {icon}
      <div>
        <h3 className="type-heading">{title}</h3>
        <p className="type-body mt-1">{children}</p>
      </div>
    </div>
  );
}

/** The answer area: pipeline, streamed answer and linked sources side by side. */
export function AnswerView({ resp, question, loading, hybrid, tryNext, onAsk }: {
  resp: AskResponse | null; question: string; loading: boolean; hybrid: boolean;
  tryNext: { q: string; note: string; tone?: "warn" | "danger" }[]; onAsk: (q: string) => void;
}) {
  const [active, setActive] = useState<number | null>(null);
  const answer = resp?.answer ?? "";
  const refusal = resp ? refusalKind(resp) : null;
  const { shown, done } = useReveal(answer);
  const order = resp?.citations.map(c => c.doc_id) ?? [];
  const allValid = resp ? resp.cited_ids.every(id => order.includes(id)) : true;
  const supersededSkipped = !!resp && resp.citations.some(c => !c.cited && /2024/.test(c.doc_id)) && resp.cited_ids.some(id => /2025/.test(id));
  const cited = resp?.citations.map((c, i) => ({ c, n: i + 1 })).filter(x => x.c.cited) ?? [];
  const others = resp?.citations.map((c, i) => ({ c, n: i + 1 })).filter(x => !x.c.cited) ?? [];
  const docsCited = new Set(cited.map(x => docName(x.c.doc_id))).size;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <Card aria-live="polite">
          <CardContent className="space-y-6">
            <div className="border-b pb-6"><Pipeline loading={loading} resp={resp} hybrid={hybrid} /></div>
            {!resp ? (
              <div className="space-y-2.5" aria-hidden="true"><Skeleton className="h-4" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-3/5" /></div>
            ) : (
              <>
                {refusal && <RefusedNotice icon={<Ban />} title={REFUSAL[refusal].title}>{REFUSAL[refusal].detail}</RefusedNotice>}
                <p className="text-[1rem] leading-7 whitespace-pre-wrap">
                  {withChips(shown, order, active, setActive)}
                  {!done && <span className="bg-foreground ml-0.5 inline-block h-[1.1em] w-0.5 animate-pulse align-text-bottom" aria-hidden="true" />}
                </p>
                <div className={cn("flex flex-wrap items-center gap-2 transition-opacity empty:hidden", done ? "opacity-100" : "opacity-0")}>
                  {!resp.refused && (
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
                  <p className="type-body text-muted-foreground flex gap-2.5">
                    <ShieldCheck className="text-foreground mt-[3px] size-4 shrink-0" /> The 2024 policy was retrieved but not cited: the answer follows the 2025 amendment that supersedes it.
                  </p>
                )}
                <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-4 type-caption">
                  <span className="tabular-nums">{resp.input_tokens} in / {resp.output_tokens} out tokens</span>
                  <Feedback question={question} resp={resp} />
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {tryNext.length > 0 && (
          <div>
            <h3 className="type-label mb-2">Try next</h3>
            <div className="divide-y rounded-lg border">
              {tryNext.map(t => (
                <button key={t.q} type="button" disabled={loading} onClick={() => onAsk(t.q)}
                  className="type-body hover:bg-accent flex w-full items-center justify-between gap-6 px-6 py-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 disabled:opacity-60">
                  <span>{t.q}</span>
                  <span className={cn("shrink-0 type-caption", t.tone === "warn" ? "text-warning" : t.tone === "danger" ? "text-destructive" : "text-muted-foreground")}>{t.note}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <aside aria-label="Sources" className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="type-heading">Sources</h2>
          {resp && !resp.refused && <span className="text-muted-foreground type-caption">Hover a citation to see its passage</span>}
        </div>
        {!resp && [0, 1].map(i => <Skeleton key={i} className="h-36 rounded-lg" />)}
        {resp && !refusal && cited.length === 0 && (
          <p className="text-muted-foreground type-body rounded-lg border p-6">No passage was cited.</p>
        )}
        {resp && refusal && (refusal === "confidential" ? (
          <RefusedNotice icon={<Lock />} title="No personal data shown">
            {cited.length > 0 ? "The passages below hold the rules behind this refusal." : "The passages retrieved for this question are listed below."}
          </RefusedNotice>
        ) : (
          <RefusedNotice icon={<SearchX />} title="No source found">
            {resp.citations.length > 0 ? "No passage in the documents answers this question. The closest ones are listed below, so you can check." : "Nothing in the documents is relevant to this question."}
          </RefusedNotice>
        ))}
        {cited.map(({ c, n }) => <Source key={c.doc_id} c={c} n={n} active={active === n} answer={answer} label={refusal ? "Related" : "Cited"} />)}
        {others.length > 0 && <Others items={others} defaultOpen={cited.length === 0} />}
        {resp && (
          <Card>
            <CardContent className="space-y-4">
              <h3 className="type-label">How this answer was checked</h3>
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
      <dd className="type-heading tabular-nums">{v}</dd>
      <dt className="text-muted-foreground type-caption mt-0.5">{k}</dt>
    </div>
  );
}

function Source({ c, n, active, answer, label }: { c: Citation; n: number; active: boolean; answer: string; label: string }) {
  const mark = useMemo(() => bestSentence(c.snippet, answer, c.doc_id), [c.snippet, answer, c.doc_id]);
  return (
    <div id={`src-${n}`} className={cn("bg-card scroll-mt-24 rounded-lg border p-6 transition-colors",
      active ? "border-brand" : "")}>
      <div className="mb-3 flex flex-wrap items-center gap-2 type-label">
        <span className="bg-brand-soft text-brand flex size-5 items-center justify-center rounded type-caption font-medium">{n}</span>
        <span className="first-letter:uppercase inline-block">{prettyDoc(c.doc_id)}</span>
        <code className="text-muted-foreground type-caption">#{c.doc_id.split("#")[1]}</code>
        <span className="text-muted-foreground ml-auto type-caption">{label}</span>
      </div>
      <p className="type-body text-foreground/85"><Highlighted text={`${c.snippet}…`} mark={mark} /></p>
      <ScoreBars c={c} />
    </div>
  );
}

function Others({ items, defaultOpen }: { items: { c: Citation; n: number }[]; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border">
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="text-muted-foreground flex w-full items-center justify-between gap-4 px-6 py-3 type-body text-left outline-none focus-visible:underline">
        <span>{items.length} {defaultOpen ? "" : "more "}passage{items.length === 1 ? "" : "s"} retrieved, not cited</span>
        <span className="text-brand flex shrink-0 items-center gap-1 type-label">{open ? "Hide" : "Show ranking"}<ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} /></span>
      </button>
      {open && (
        <ol className="divide-y border-t">
          {items.map(({ c, n }) => (
            <li key={c.doc_id} id={`src-${n}`} className="p-6">
              <div className="mb-2 flex flex-wrap items-center gap-2 type-label">
                <span className="bg-muted text-muted-foreground flex size-5 items-center justify-center rounded type-caption font-medium">{n}</span>
                <span className="first-letter:uppercase inline-block">{prettyDoc(c.doc_id)}</span>
                <span className="text-muted-foreground ml-auto type-caption tabular-nums">RRF {c.score.toFixed(3)}</span>
              </div>
              <p className="text-muted-foreground line-clamp-2 type-body">{c.snippet}…</p>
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
    <div className="mt-4 grid grid-cols-2 gap-6">
      <Bar label="semantic" value={c.dense} max={1} digits={3} />
      <Bar label="keyword (BM25)" value={c.lexical} max={Math.max(c.lexical, 8)} digits={1} />
    </div>
  );
}

function Bar({ label, value, max, digits }: { label: string; value: number; max: number; digits: number }) {
  return (
    <div>
      <div className="text-muted-foreground mb-1.5 flex justify-between type-caption"><span>{label}</span><span className="tabular-nums">{value.toFixed(digits)}</span></div>
      <div className="bg-muted h-1 rounded-full"><div className="bg-foreground/60 h-full rounded-full" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></div>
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
