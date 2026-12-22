import { useRef, useState } from "react";
import { FileText, Info, Loader2, RefreshCw, Upload } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { prettyDoc } from "@/lib/format";
import { useFetch } from "@/lib/hooks";

const DOMAIN = (name: string) => /credit|lend|fair/.test(name) ? "Credit" : /insur|claim|property|windstorm|interruption/.test(name) ? "Insurance" : "Uploaded";

export default function DocumentsPage() {
  const docs = useFetch(api.documents);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function upload(f: File) {
    setBusy(true); setMsg(null);
    try {
      const r = await api.upload(f);
      setMsg(`Added "${r.filename}" (${r.chunks_added} chunks). Ask about it on the Ask page.`);
      docs.reload();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Upload failed"); }
    finally { setBusy(false); }
  }

  const list = docs.data?.documents ?? [];
  return (
    <div className="space-y-6">
      <PageHeader title="Documents" actions={<>
        <input ref={input} type="file" accept=".txt,.md,.pdf" className="hidden" onChange={e => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button onClick={() => input.current?.click()} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Upload />} Upload a document</Button>
      </>}>
        The synthetic credit and insurance corpus GroundedRAG answers from, split into overlapping 800-character chunks.
      </PageHeader>
      {msg && <p role="status" className="type-body flex gap-2.5 rounded-lg border p-6"><Info className="mt-[3px] size-4 shrink-0" />{msg}</p>}

      {docs.error ? (
        <Card><CardContent className="type-body flex items-center gap-3">Couldn't load documents. The API may be waking up.
          <Button variant="outline" size="sm" onClick={docs.reload}><RefreshCw /> Retry</Button></CardContent></Card>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          {docs.loading && !list.length && <div className="space-y-4 p-6">{[0, 1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-10" />)}</div>}
          {list.length > 0 && (
            <Table>
              <TableHeader><TableRow className="hover:bg-transparent"><TableHead>Document</TableHead><TableHead className="w-40 max-sm:hidden">Domain</TableHead><TableHead className="w-28 text-right">Chunks</TableHead></TableRow></TableHeader>
              <TableBody>
                {list.map(d => (
                  <TableRow key={d.name}>
                    <TableCell className="py-4">
                      <div className="flex items-start gap-3">
                        <FileText className="text-muted-foreground mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
                        <div className="min-w-0">
                          <div className="type-label first-letter:uppercase">{prettyDoc(d.name)}</div>
                          <div className="type-caption text-muted-foreground mt-0.5 break-all">{d.name}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground max-sm:hidden">{DOMAIN(d.name)}</TableCell>
                    <TableCell className="text-right tabular-nums">{d.chunks}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}
      <p className="type-caption text-muted-foreground max-w-2xl">
        All documents and personal details in them are synthetic. Two contain fake personal data and one contains a planted prompt injection, on purpose, so the safety evals have something to catch.
      </p>
    </div>
  );
}
