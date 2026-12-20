import { useRef, useState } from "react";
import { FileText, Loader2, RefreshCw, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
          <p className="text-muted-foreground mt-1 text-sm">The synthetic credit and insurance corpus GroundedRAG answers from, split into overlapping 800-character chunks.</p>
        </div>
        <div className="ml-auto">
          <input ref={input} type="file" accept=".txt,.md,.pdf" className="hidden" onChange={e => e.target.files?.[0] && upload(e.target.files[0])} />
          <Button onClick={() => input.current?.click()} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Upload />} Upload a document</Button>
        </div>
      </div>
      {msg && <p role="status" className="bg-secondary rounded-md p-3 text-sm">{msg}</p>}

      {docs.error ? (
        <Card><CardContent className="flex items-center gap-3 text-sm">Couldn't load documents. The API may be waking up.
          <Button variant="outline" size="sm" onClick={docs.reload}><RefreshCw /> Retry</Button></CardContent></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {docs.loading && [0, 1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-24" />)}
          {list.map(d => (
            <Card key={d.name} className="py-4">
              <CardHeader className="px-4">
                <div className="flex items-start gap-2.5">
                  <FileText className="text-primary mt-0.5 size-5 shrink-0" />
                  <div className="min-w-0">
                    <CardTitle className="text-sm capitalize leading-snug">{prettyDoc(d.name)}</CardTitle>
                    <CardDescription className="mt-1 truncate font-mono text-xs">{d.name}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex gap-2 px-4">
                <Badge variant="secondary">{DOMAIN(d.name)}</Badge>
                <Badge variant="muted">{d.chunks} chunks</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <p className="text-muted-foreground text-xs">
        All documents and personal details in them are synthetic. Two contain fake personal data and one contains a planted prompt injection, on purpose, so the safety evals have something to catch.
      </p>
    </div>
  );
}
