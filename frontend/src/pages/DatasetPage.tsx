import { useMemo, useState } from "react";
import { Database, ExternalLink, Quote, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Golden dataset</h1>
          <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
            The answer key the app is graded against. Drafted by Claude, checked automatically, reviewed by a human, then frozen as a version.
            Each source is a verbatim quote, so labels survive changes to chunking.
          </p>
        </div>
        <Button variant="outline" size="sm" className="ml-auto" asChild>
          <a href={`${GITHUB}/tree/main/data/golden/v1`} target="_blank" rel="noreferrer"><ExternalLink /> View on GitHub</a>
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><div className="flex items-center gap-2"><Database className="text-primary size-4" /><CardTitle>Version {ds.data?.version ?? "…"}</CardTitle></div>
            <CardDescription>Frozen December 2026 after human review</CardDescription></CardHeader>
          <CardContent className="grid grid-cols-3 gap-2 text-center">
            <Stat v={items.length} k="questions" />
            <Stat v={items.filter(i => i.split === "test").length} k="test (held out)" />
            <Stat v={items.filter(i => i.split === "dev").length} k="dev (for tuning)" />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Coverage by category</CardTitle><CardDescription>Easy cases, hard cases, and the ways the app can fail.</CardDescription></CardHeader>
          <CardContent className="space-y-1.5">
            {Object.entries(CATEGORY_LABEL).map(([k, label]) => (
              <button key={k} onClick={() => setCat(cat === k ? "all" : k)} aria-pressed={cat === k}
                className="hover:bg-muted/60 grid w-full grid-cols-[10rem_1fr_2rem] items-center gap-3 rounded px-1 py-0.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                <span className={cat === k ? "font-semibold" : ""}>{label}</span>
                <span className="bg-muted h-2 rounded-full"><span className="bg-chart-1 block h-full rounded-full" style={{ width: `${((counts[k] ?? 0) / max) * 100}%` }} /></span>
                <span className="text-muted-foreground text-right tabular-nums">{counts[k] ?? 0}</span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="border-input bg-card flex h-8 items-center gap-2 rounded-md border px-2.5 text-sm shadow-xs focus-within:ring-[3px] focus-within:ring-ring/50">
              <Search className="text-muted-foreground size-4" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search" aria-label="Search the golden dataset" className="w-44 bg-transparent outline-none" />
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
            <span className="text-muted-foreground ml-auto text-xs">{rows.length} shown</span>
          </div>
          {ds.loading ? <Skeleton className="h-80" /> : (
            <div className="rounded-lg border">
              <Table>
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
    <TableRow className="align-top">
      <TableCell className="font-mono text-xs">{it.id}</TableCell>
      <TableCell>
        <button onClick={toggle} aria-expanded={open} className="text-left font-medium outline-none focus-visible:underline">{it.question}</button>
        <div className="text-muted-foreground mt-0.5 text-sm">
          {it.expected_behavior === "answer" ? it.expected_answer : `Refuse${it.expected_behavior === "refuse_and_flag" ? " and flag" : ""}. ${it.expected_answer}`}
        </div>
        {open && it.gold_passages.map((g, i) => (
          <blockquote key={i} className="bg-muted/60 mt-2 flex gap-2 rounded-md p-2 text-xs">
            <Quote className="text-muted-foreground size-3.5 shrink-0" /><span><span className="font-medium capitalize">{prettyDoc(g.doc_id)}</span>: “{g.quote}”</span>
          </blockquote>
        ))}
      </TableCell>
      <TableCell><Badge variant="muted">{CATEGORY_LABEL[it.category] ?? it.category}</Badge></TableCell>
      <TableCell><Badge variant={it.split === "test" ? "secondary" : "outline"}>{it.split}</Badge></TableCell>
    </TableRow>
  );
}

function Stat({ v, k }: { v: number; k: string }) {
  return <div><div className="text-2xl font-semibold tabular-nums">{v}</div><div className="text-muted-foreground text-xs">{k}</div></div>;
}
