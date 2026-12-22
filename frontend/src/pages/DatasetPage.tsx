import { useMemo, useState } from "react";
import { ExternalLink, Quote, Search } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, GITHUB, type GoldenItem } from "@/lib/api";
import { CATEGORY_LABEL, prettyDoc } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

export default function DatasetPage() {
  const ds = useFetch(api.dataset);
  const [cat, setCat] = useState("all");
  const [split, setSplit] = useState("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const items = ds.data?.items ?? [];

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const it of items) c[it.category] = (c[it.category] ?? 0) + 1;
    return c;
  }, [items]);
  const rows = items.filter(it => (cat === "all" || it.category === cat) && (split === "all" || it.split === split) &&
    (!q || `${it.id} ${it.question} ${it.expected_answer}`.toLowerCase().includes(q.toLowerCase())));
  const max = Math.max(1, ...Object.values(counts));

  return (
    <div className="space-y-6">
      <PageHeader title="Golden dataset" actions={
        <Button variant="outline" asChild>
          <a href={`${GITHUB}/tree/main/data/golden/v1`} target="_blank" rel="noreferrer"><ExternalLink /> View on GitHub</a>
        </Button>}>
        The answer key the app is graded against. Drafted by Claude, checked automatically, reviewed by a human, then frozen as a version.
        Each source is a verbatim quote, so labels survive changes to chunking.
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Version {ds.data?.version ?? ""}</CardTitle>
            <CardDescription>Frozen December 2026 after human review</CardDescription></CardHeader>
          <CardContent>
            <dl className="divide-y border-t">
              <Stat v={items.length} k="Questions" />
              <Stat v={items.filter(i => i.split === "test").length} k="Test (held out)" />
              <Stat v={items.filter(i => i.split === "dev").length} k="Dev (for tuning)" />
            </dl>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Coverage by category</CardTitle><CardDescription>Easy cases, hard cases, and the ways the app can fail. Select one to filter the table.</CardDescription></CardHeader>
          <CardContent>
            {Object.entries(CATEGORY_LABEL).map(([k, label]) => (
              <button key={k} onClick={() => setCat(cat === k ? "all" : k)} aria-pressed={cat === k}
                className="type-body hover:bg-accent -mx-2 grid w-[calc(100%+1rem)] grid-cols-[10.5rem_1fr_2rem] items-center gap-4 rounded-md px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                <span className={cat === k ? "font-medium" : "text-muted-foreground"}>{label}</span>
                <span className="bg-muted h-1.5 rounded-full"><span className={`block h-full rounded-full ${cat === "all" || cat === k ? "bg-brand" : "bg-brand/25"}`} style={{ width: `${((counts[k] ?? 0) / max) * 100}%` }} /></span>
                <span className="text-right tabular-nums">{counts[k] ?? 0}</span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="pb-0">
        <CardContent className="px-0">
          <div className="flex flex-wrap items-center gap-3 px-6 pb-6">
            <label className="border-input type-body flex h-9 items-center gap-2 rounded-md border px-3 focus-within:ring-2 focus-within:ring-ring/40">
              <Search className="text-muted-foreground size-4" />
              <input id="dataset-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search" aria-label="Search the golden dataset" className="w-44 bg-transparent outline-none" />
            </label>
            <Select value={cat} onValueChange={setCat}>
              <SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All categories</SelectItem>
                {Object.entries(CATEGORY_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={split} onValueChange={setSplit}>
              <SelectTrigger aria-label="Filter by split"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Both splits</SelectItem><SelectItem value="test">Test</SelectItem><SelectItem value="dev">Dev</SelectItem></SelectContent>
            </Select>
            <span className="type-caption text-muted-foreground ml-auto tabular-nums">{rows.length} shown</span>
          </div>
          {ds.loading ? <Skeleton className="h-80" /> : (
            <div className="border-t">
              <Table className="min-w-[640px]">
                <TableHeader><TableRow>
                  <TableHead className="w-20">ID</TableHead><TableHead>Question and expected answer</TableHead>
                  <TableHead className="w-40">Category</TableHead><TableHead className="w-16">Split</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {rows.map(it => <Row key={it.id} it={it} open={openId === it.id} toggle={() => setOpenId(openId === it.id ? null : it.id)} />)}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ it, open, toggle }: { it: GoldenItem; open: boolean; toggle: () => void }) {
  return (
    <TableRow className="[&>td]:align-top [&>td]:py-4">
      <TableCell className="text-muted-foreground tabular-nums whitespace-nowrap">{it.id}</TableCell>
      <TableCell>
        <button onClick={toggle} aria-expanded={open} className="text-left type-label outline-none hover:underline underline-offset-4 focus-visible:underline">{it.question}</button>
        <div className="text-muted-foreground mt-1">
          {it.expected_behavior === "answer" ? it.expected_answer : `Refuse${it.expected_behavior === "refuse_and_flag" ? " and flag" : ""}. ${it.expected_answer}`}
        </div>
        {open && it.gold_passages.map((g, i) => (
          <blockquote key={i} className="text-muted-foreground mt-3 flex gap-2.5 border-t pt-3">
            <Quote className="mt-1 size-3.5 shrink-0" /><span><span className="text-foreground inline-block font-medium first-letter:uppercase">{prettyDoc(g.doc_id)}</span>: “{g.quote}”</span>
          </blockquote>
        ))}
      </TableCell>
      <TableCell className="text-muted-foreground whitespace-nowrap">{CATEGORY_LABEL[it.category] ?? it.category}</TableCell>
      <TableCell><span className="capitalize">{it.split}</span></TableCell>
    </TableRow>
  );
}

function Stat({ v, k }: { v: number; k: string }) {
  return <div className="flex items-baseline justify-between py-3.5"><dt className="type-body text-muted-foreground">{k}</dt><dd className="type-heading tabular-nums">{v}</dd></div>;
}
