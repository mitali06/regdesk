import { useState, type ReactNode } from "react";
import {
  ArrowUpRight, BookOpenCheck, Code2, Database, FileText, FlaskConical, FolderGit2, Menu, MessageSquareText, ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { API, GITHUB } from "@/lib/api";
import type { Route } from "@/lib/hooks";
import { cn } from "@/lib/utils";

const NAV: { id: Route; label: string; icon: typeof FileText; group: "Workspace" | "Evaluation" }[] = [
  { id: "ask", label: "Ask", icon: MessageSquareText, group: "Workspace" },
  { id: "docs", label: "Documents", icon: FileText, group: "Workspace" },
  { id: "evals", label: "Eval dashboard", icon: FlaskConical, group: "Evaluation" },
  { id: "dataset", label: "Golden dataset", icon: Database, group: "Evaluation" },
  { id: "method", label: "How we evaluate", icon: BookOpenCheck, group: "Evaluation" },
];
const ITEM = "type-label flex h-8 w-full items-center gap-2.5 rounded-md px-2 outline-none transition-colors hover:bg-black/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 [&>svg]:size-4 [&>svg]:shrink-0";
const GROUP = "type-caption text-muted-foreground mb-1 px-2";

export function AppShell({ route, go, health, children }: {
  route: Route; go: (r: Route) => void; health: "live" | "wake" | "unknown"; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const current = NAV.find(n => n.id === route)!;
  const nav = (r: Route) => { go(r); setOpen(false); };

  return (
    <div className="flex min-h-svh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:border focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      {open && <div className="fixed inset-0 z-30 bg-black/20 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside aria-label="Primary navigation"
        className={cn("bg-sidebar text-sidebar-foreground fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r px-4 py-5 transition-transform lg:sticky lg:top-0 lg:h-svh lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full max-lg:invisible")}>
        <div className="mb-8 flex items-center gap-2.5 px-2">
          <span className="bg-brand flex size-7 items-center justify-center rounded-md"><ShieldCheck className="size-4 text-white" strokeWidth={2} /></span>
          <span className="type-label text-foreground font-semibold">GroundedRAG</span>
        </div>
        {(["Workspace", "Evaluation"] as const).map(group => (
          <div key={group} className="mb-6">
            <div className={GROUP}>{group}</div>
            <div className="space-y-0.5">
              {NAV.filter(n => n.group === group).map(n => (
                <button key={n.id} onClick={() => nav(n.id)} aria-current={route === n.id ? "page" : undefined}
                  className={cn(ITEM, route === n.id && "bg-brand/10 text-brand hover:bg-brand/10 hover:text-brand")}>
                  <n.icon strokeWidth={1.75} /> {n.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className={GROUP}>Resources</div>
        <div className="space-y-0.5">
          <a href={`${API}/docs`} target="_blank" rel="noreferrer" className={ITEM}><Code2 strokeWidth={1.75} /> API reference <ArrowUpRight className="ml-auto opacity-50" /></a>
          <a href={GITHUB} target="_blank" rel="noreferrer" className={ITEM}><FolderGit2 strokeWidth={1.75} /> Source on GitHub <ArrowUpRight className="ml-auto opacity-50" /></a>
        </div>
        <div className="type-caption text-muted-foreground mt-auto border-t px-2 pt-4">
          <div className="text-foreground font-medium">Portfolio project</div>
          Mitali Kasurde. RAG and evals over regulated documents.
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background sticky top-0 z-20 flex h-14 items-center gap-3 border-b px-4 sm:px-6 lg:px-10">
          <Button variant="ghost" size="icon" className="-ml-2 lg:hidden" aria-label="Open navigation" aria-expanded={open} onClick={() => setOpen(o => !o)}>
            <Menu />
          </Button>
          <div className="type-label text-muted-foreground"><span className="hidden sm:inline">GroundedRAG <span className="mx-1.5 opacity-50">/</span> </span><span className="text-foreground">{current.label}</span></div>
          <div role="status" aria-live="polite" className="type-caption text-muted-foreground ml-auto flex items-center gap-2">
            <span className={cn("size-1.5 rounded-full", health === "live" ? "bg-success" : "bg-warning")} />
            {health === "live" ? "API live" : health === "wake" ? "API waking up" : "Connecting"}
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-12">{children}</main>
      </div>
    </div>
  );
}

/** Every page opens the same way: title, one line of context, optional actions. */
export function PageHeader({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
      <div className="max-w-2xl min-w-0">
        <h1 className="type-title">{title}</h1>
        <p className="type-body text-muted-foreground mt-1 text-pretty">{children}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function SectionHeader({ title, id, children }: { title: string; id?: string; children?: ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className="type-heading">{title}</h2>
      {children && <p className="type-body text-muted-foreground mt-1">{children}</p>}
    </div>
  );
}
