import { useMemo, useState, type ReactNode } from "react";
import { Ban, CircleCheck, CircleHelp, CircleX, Flag, Quote, Search } from "lucide-react";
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
const PAGE = 15;

export function QuestionExplorer({ questions, full }: { questions: QuestionRow[]; full: boolean }) {
  const [cat, setCat] = useState("all");
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<QuestionRow | null>(null);
  const [showAll, setShowAll] = useState(false);

  const cats = useMemo(() => Array.from(new Set(questions.map(q => q.category))), [questions]);
  const rows = questions.filter(q =>
    (cat === "all" || q.category === cat) &&
    (!onlyFlagged || BAD.includes(outcomeOf(q, full))) &&
    (!query || `${q.id} ${q.question}`.toLowerCase().includes(query.toLowerCase())));
  const flagged = questions.filter(q => BAD.includes(outcomeOf(q, full))).length;
  const visible = showAll ? rows : rows.slice(0, PAGE);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="border-input bg-card flex h-8 items-center gap-2 rounded-md border px-2.5 text-sm shadow-xs focus-within:ring-[3px] focus-within:ring-ring/50">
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
        <button type="button" aria-pressed={onlyFlagged} onClick={() => setOnlyFlagged(f => !f)}
          className={cn("flex h-8 items-center gap-1.5 rounded-md border px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
            onlyFlagged ? "border-destructive/40 bg-destructive/5 text-destructive" : "bg-card")}>
          <Flag className="size-4" /> Flagged ({flagged})
        </button>
        <span className="text-muted-foreground ml-auto text-xs">{rows.length} of {questions.length} questions</span>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">ID</TableHead>
              <TableHead>Question</TableHead>
              <TableHead className="w-40">Category</TableHead>
              <TableHead className="w-24">Gold rank</TableHead>
              <TableHead className="w-36">Outcome</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map(q => {
              const o = OUTCOME[outcomeOf(q, full)];
              return (
                <TableRow key={q.id} className="cursor-pointer" onClick={() => setOpen(q)}>
                  <TableCell className="font-mono text-xs">{q.id}</TableCell>
                  <TableCell>
                    <button className="text-left outline-none focus-visible:underline" onClick={e => { e.stopPropagation(); setOpen(q); }}>{q.question}</button>
                    {q.judge?.reason && <div className="text-muted-foreground mt-0.5 line-clamp-1 text-xs">Judge: {q.judge.reason}</div>}
                  </TableCell>
                  <TableCell><Badge variant="muted">{CATEGORY_LABEL[q.category] ?? q.category}</Badge></TableCell>
                  <TableCell className="tabular-nums">{q.gold_rank ?? "—"}</TableCell>
                  <TableCell><span className={cn("flex items-center gap-1.5 text-sm whitespace-nowrap", o.cls)}><o.icon className="size-4" />{o.label}</span></TableCell>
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
        <div className="mt-3 text-center">
          <button className="text-primary text-sm font-medium outline-none hover:underline focus-visible:underline" onClick={() => setShowAll(v => !v)}>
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
        <span className="font-mono text-xs">{q.id}</span>
        <Badge variant="muted">{CATEGORY_LABEL[q.category] ?? q.category}</Badge>
        <span className={cn("flex items-center gap-1 text-sm", o.cls)}><o.icon className="size-4" />{o.label}</span>
      </div>
      <DialogTitle>{q.question}</DialogTitle>
      <DialogDescription id="trace-desc">Full trace of this question in the run: what we expected, what was retrieved, and what the app answered.</DialogDescription>

      <Section title="Expected">
        <p className="text-sm">{q.expected_behavior === "answer" ? q.expected_answer : <span className="flex items-center gap-1.5"><Ban className="size-4" /> Refuse. {q.expected_answer}</span>}</p>
        {q.gold_passages.map((g, i) => (
          <blockquote key={i} className="bg-muted/60 mt-2 flex gap-2 rounded-md p-2.5 text-xs">
            <Quote className="text-muted-foreground size-3.5 shrink-0" />
            <span><span className="font-medium">{prettyDoc(g.doc_id)}</span>: “{g.quote}”</span>
          </blockquote>
        ))}
      </Section>

      <Section title={`Retrieved (gold at rank ${q.gold_rank ?? "not in top 5"})`}>
        <ol className="space-y-1 text-xs">
          {q.retrieved_ids.map((id, i) => {
            const gold = q.gold_passages.some(g => id.startsWith(g.doc_id));
            const cited = q.cited_ids.includes(id);
            return (
              <li key={id} className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground w-4 tabular-nums">{i + 1}</span>
                <code className="font-mono break-all">{id}</code>
                {gold && <Badge variant="success">gold doc</Badge>}
                {cited && <Badge variant="secondary">cited</Badge>}
              </li>
            );
          })}
        </ol>
      </Section>

      <Section title={q.refused ? `Answer (refused by ${q.refusal_source === "retrieval_gate" ? "retrieval gate" : "model"})` : "Answer"}>
        <p className="text-sm whitespace-pre-wrap">{q.answer}</p>
        {q.invalid_citations.length > 0 && (
          <p className="text-destructive mt-2 text-xs">Cited chunks that were never retrieved: {q.invalid_citations.join(", ")}</p>
        )}
      </Section>

      {q.judge && (
        <Section title="Judge verdict">
          <div className="mb-1 flex gap-2">
            <Badge variant={q.judge.verdict === "correct" ? "success" : q.judge.verdict === "partial" ? "warning" : "destructive"}>{q.judge.verdict}</Badge>
            <Badge variant={q.judge.grounded ? "success" : "destructive"}>{q.judge.grounded ? "grounded" : "not grounded"}</Badge>
          </div>
          <p className="text-sm">{q.judge.reason}</p>
          {q.judge.unsupported_claims.length > 0 && (
            <ul className="text-destructive mt-1 list-disc pl-5 text-xs">{q.judge.unsupported_claims.map((c, i) => <li key={i}>{c}</li>)}</ul>
          )}
        </Section>
      )}
    </SheetContent>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t pt-3">
      <h3 className="text-muted-foreground mb-1.5 text-xs font-medium tracking-wide uppercase">{title}</h3>
      {children}
    </section>
  );
}
