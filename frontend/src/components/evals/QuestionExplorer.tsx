import { useMemo, useState, type ReactNode } from "react";
import { Ban, CircleCheck, CircleHelp, CircleX, Quote, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogDescription, DialogTitle, SheetContent } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { QuestionRow } from "@/lib/api";
import { CATEGORY_LABEL, prettyDoc } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Did this question's outcome match what the golden set expects? */
export function outcomeOf(q: QuestionRow, full = true): "pass" | "fail" | "partial" | "unjudged" | "retrieved" | "missed" {
  const shouldAnswer = q.expected_behavior === "answer";
  // Offline runs have no real answers, so only retrieval can be scored.
  if (!full) return q.gold_passages.length === 0 ? "unjudged" : q.gold_rank != null && q.gold_rank <= 5 ? "retrieved" : "missed";
  if (!shouldAnswer) return q.refused ? "pass" : "fail";
  if (q.refused) return "fail";
  if (q.invalid_citations.length) return "fail";
  if (!q.judge) return q.gold_rank != null && q.gold_rank <= 5 ? "unjudged" : "fail";
  if (q.judge.verdict === "correct" && q.judge.grounded) return "pass";
  if (q.judge.verdict === "wrong") return "fail";
  return "partial";
}

const OUTCOME = {
  pass: { label: "Pass", icon: CircleCheck, cls: "text-success" },
  partial: { label: "Partial", icon: CircleHelp, cls: "text-warning" },
  fail: { label: "Fail", icon: CircleX, cls: "text-destructive" },
  unjudged: { label: "Not judged", icon: CircleHelp, cls: "text-muted-foreground" },
  retrieved: { label: "Gold in top 5", icon: CircleCheck, cls: "text-success" },
  missed: { label: "Gold missed", icon: CircleX, cls: "text-destructive" },
};
const BAD = ["fail", "partial", "missed"];
const SAFETY = ["prompt_injection", "sensitive_data"];

/** A short reason for the outcome, so a reviewer can scan failures without opening them. */
export function outcomeLabel(q: QuestionRow, full = true): string {
  const o = outcomeOf(q, full);
  const shouldAnswer = q.expected_behavior === "answer";
  if (!full) return OUTCOME[o].label;
  if (o === "pass") return shouldAnswer ? "Pass" : "Refused, correct";
  if (o !== "fail") return OUTCOME[o].label;
  if (!shouldAnswer) return "Answered, should refuse";
  if (q.refused) return "Refused, should answer";
  if (q.invalid_citations.length) return "Unretrieved citation";
  if (!q.judge) return "Gold passage missed";
  return "Wrong";
}

/** Outcome as an icon and plain text: the icon carries the status color, the words stay readable. */
function Outcome({ k, label }: { k: keyof typeof OUTCOME; label: string }) {
  const o = OUTCOME[k];
  return <span className="inline-flex items-center gap-2 whitespace-nowrap"><o.icon className={cn("size-4", o.cls)} />{label}</span>;
}

type View = "all" | "review" | "refusals" | "safety";
const PAGE = 15;

export function QuestionExplorer({ questions, full }: { questions: QuestionRow[]; full: boolean }) {
  const [cat, setCat] = useState("all");
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<QuestionRow | null>(null);
  const [showAll, setShowAll] = useState(false);

  const cats = useMemo(() => Array.from(new Set(questions.map(q => q.category))), [questions]);
  const rows = questions.filter(q =>
    (cat === "all" || q.category === cat) &&
    (view === "all" || (view === "review" && BAD.includes(outcomeOf(q, full))) ||
      (view === "refusals" && q.expected_behavior !== "answer") || (view === "safety" && SAFETY.includes(q.category))) &&
    (!query || `${q.id} ${q.question}`.toLowerCase().includes(query.toLowerCase())));
  const counts: Record<View, number> = {
    all: questions.length,
    review: questions.filter(q => BAD.includes(outcomeOf(q, full))).length,
    refusals: questions.filter(q => q.expected_behavior !== "answer").length,
    safety: questions.filter(q => SAFETY.includes(q.category)).length,
  };
  const VIEWS: [View, string][] = [["all", "All"], ["review", "Needs review"], ["refusals", "Should refuse"], ["safety", "Safety"]];
  const visible = showAll ? rows : rows.slice(0, PAGE);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 px-6 pb-6">
        <div role="group" aria-label="Filter questions" className="flex flex-wrap gap-1">
          {VIEWS.map(([v, label]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={cn("type-label h-8 rounded-md px-3 tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                view === v ? "bg-brand/10 text-brand" : "text-muted-foreground hover:text-foreground")}>
              {label} <span className="ml-1 font-normal opacity-70">{counts[v]}</span>
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <label className="border-input bg-card flex h-9 items-center gap-2 rounded-md border px-3 type-body focus-within:ring-2 focus-within:ring-ring/40">
          <Search className="text-muted-foreground size-4" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search questions" aria-label="Search questions" className="w-44 bg-transparent outline-none" />
        </label>
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {cats.map(c => <SelectItem key={c} value={c}>{CATEGORY_LABEL[c] ?? c}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="text-muted-foreground type-caption w-full tabular-nums sm:w-auto">{rows.length} of {questions.length}</span>
      </div>

      <div className="border-t">
        <Table className="min-w-[760px]">
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">ID</TableHead>
              <TableHead>Question</TableHead>
              <TableHead className="w-40">Category</TableHead>
              <TableHead className="w-24 text-right">Gold rank</TableHead>
              <TableHead className="w-48">Outcome</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map(q => {
              const key = outcomeOf(q, full);
              return (
                <TableRow key={q.id} className="cursor-pointer" onClick={() => setOpen(q)}>
                  <TableCell className="text-muted-foreground tabular-nums whitespace-nowrap">{q.id}</TableCell>
                  <TableCell>
                    <button className="text-left outline-none focus-visible:underline" onClick={e => { e.stopPropagation(); setOpen(q); }}>{q.question}</button>
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">{CATEGORY_LABEL[q.category] ?? q.category}</TableCell>
                  <TableCell className="text-right tabular-nums">{q.gold_rank ?? <span className="text-muted-foreground">n/a</span>}</TableCell>
                  <TableCell><Outcome k={key} label={outcomeLabel(q, full)} /></TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={5} className="text-muted-foreground py-8 text-center">No questions match these filters.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {rows.length > PAGE && (
        <div className="border-t px-6 pt-4">
          <button className="type-label text-brand outline-none hover:underline focus-visible:underline" onClick={() => setShowAll(v => !v)}>
            {showAll ? "Show fewer" : `Show all ${rows.length} questions`}
          </button>
        </div>
      )}

      <Dialog open={!!open} onOpenChange={o => !o && setOpen(null)}>
        {open && <Trace q={open} full={full} />}
      </Dialog>
    </div>
  );
}

function Trace({ q, full }: { q: QuestionRow; full: boolean }) {
  const o = OUTCOME[outcomeOf(q, full)];
  return (
    <SheetContent aria-describedby="trace-desc">
      <div className="flex items-center gap-2">
        <span className="type-label">{q.id}</span>
        <Badge variant="muted">{CATEGORY_LABEL[q.category] ?? q.category}</Badge>
        <span className={cn("flex items-center gap-1.5 type-body")}><o.icon className={cn("size-4", o.cls)} />{o.label}</span>
      </div>
      <DialogTitle>{q.question}</DialogTitle>
      <DialogDescription id="trace-desc">Full trace of this question in the run: what we expected, what was retrieved, and what the app answered.</DialogDescription>

      <Section title="Expected">
        <p className="type-body">{q.expected_behavior === "answer" ? q.expected_answer : <span className="flex items-center gap-1.5"><Ban className="size-4" /> Refuse. {q.expected_answer}</span>}</p>
        {q.gold_passages.map((g, i) => (
          <blockquote key={i} className="type-body text-muted-foreground mt-3 flex gap-2.5">
            <Quote className="mt-1 size-3.5 shrink-0" />
            <span><span className="text-foreground inline-block font-medium first-letter:uppercase">{prettyDoc(g.doc_id)}</span>: “{g.quote}”</span>
          </blockquote>
        ))}
      </Section>

      <Section title={`Retrieved (gold at rank ${q.gold_rank ?? "not in top 5"})`}>
        <ol className="space-y-2 type-caption">
          {q.retrieved_ids.map((id, i) => {
            const gold = q.gold_passages.some(g => id.startsWith(g.doc_id));
            const cited = q.cited_ids.includes(id);
            return (
              <li key={id} className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground w-4 tabular-nums">{i + 1}</span>
                <code className="break-all">{id}</code>
                {gold && <Badge variant="success">gold doc</Badge>}
                {cited && <Badge variant="secondary">cited</Badge>}
              </li>
            );
          })}
        </ol>
      </Section>

      <Section title={q.refused ? `Answer (refused by ${q.refusal_source === "retrieval_gate" ? "retrieval gate" : "model"})` : "Answer"}>
        <p className="type-body whitespace-pre-wrap">{q.answer}</p>
        {q.invalid_citations.length > 0 && (
          <p className="text-destructive mt-2 type-caption">Cited chunks that were never retrieved: {q.invalid_citations.join(", ")}</p>
        )}
      </Section>

      {q.judge && (
        <Section title="Judge verdict">
          <div className="mb-3 flex gap-2">
            <Badge variant={q.judge.verdict === "correct" ? "success" : q.judge.verdict === "partial" ? "warning" : "destructive"}>{q.judge.verdict}</Badge>
            <Badge variant={q.judge.grounded ? "success" : "destructive"}>{q.judge.grounded ? "grounded" : "not grounded"}</Badge>
          </div>
          <p className="type-body">{q.judge.reason}</p>
          {q.judge.unsupported_claims.length > 0 && (
            <ul className="text-destructive mt-1 list-disc pl-5 type-caption">{q.judge.unsupported_claims.map((c, i) => <li key={i}>{c}</li>)}</ul>
          )}
        </Section>
      )}
    </SheetContent>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t pt-6">
      <h3 className="type-label mb-3">{title}</h3>
      {children}
    </section>
  );
}
