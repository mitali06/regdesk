import { useState, type ReactNode } from "react";
import {
  BookOpenCheck, Code2, Database, FileText, FlaskConical, FolderGit2, Menu, MessageSquareText, ShieldCheck,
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

export function AppShell({ route, go, health, children }: {
  route: Route; go: (r: Route) => void; health: "live" | "wake" | "unknown"; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const current = NAV.find(n => n.id === route)!;
  const nav = (r: Route) => { go(r); setOpen(false); };

  return (
    <div className="flex min-h-svh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside aria-label="Primary navigation"
        className={cn("bg-sidebar text-sidebar-foreground fixed inset-y-0 left-0 z-40 flex w-60 flex-col px-3 py-4 transition-transform lg:sticky lg:top-0 lg:h-svh lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full")}>
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <div className="bg-primary flex size-8 items-center justify-center rounded-lg"><ShieldCheck className="size-4.5 text-white" /></div>
          <div>
            <div className="text-sm font-semibold text-white">GroundedRAG</div>
            <div className="text-xs opacity-70">Accurate answers, measured by evals</div>
          </div>
        </div>
        {(["Workspace", "Evaluation"] as const).map(group => (
          <div key={group} className="mb-4">
            <div className="mb-1 px-2 text-[11px] font-medium tracking-wider uppercase opacity-50">{group}</div>
            {NAV.filter(n => n.group === group).map(n => (
              <button key={n.id} onClick={() => nav(n.id)} aria-current={route === n.id ? "page" : undefined}
                className={cn("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/40",
                  route === n.id ? "bg-white/10 font-medium text-white shadow-[inset_2px_0_0_var(--color-primary)]" : "hover:bg-white/5 hover:text-white")}>
                <n.icon className="size-4" /> {n.label}
              </button>
            ))}
          </div>
        ))}
        <div className="mb-1 px-2 text-[11px] font-medium tracking-wider uppercase opacity-50">Resources</div>
        <a href={`${API}/docs`} target="_blank" rel="noreferrer" className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-white/5 hover:text-white">
          <Code2 className="size-4" /> API reference
        </a>
        <a href={GITHUB} target="_blank" rel="noreferrer" className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-white/5 hover:text-white">
          <FolderGit2 className="size-4" /> Source on GitHub
        </a>
        <div className="mt-auto rounded-lg bg-white/5 p-3 text-xs leading-relaxed">
          <div className="font-medium text-white">Portfolio project</div>
          Mitali Kasurde · RAG + evals over regulated documents
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/85 sticky top-0 z-20 flex h-14 items-center gap-3 border-b px-4 backdrop-blur lg:px-8">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" aria-expanded={open} onClick={() => setOpen(o => !o)}>
            <Menu />
          </Button>
          <div className="text-muted-foreground text-sm">GroundedRAG <span className="mx-1">/</span> <span className="text-foreground font-medium">{current.label}</span></div>
          <div role="status" aria-live="polite"
            className={cn("ml-auto flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs",
              health === "live" ? "text-success" : "text-muted-foreground")}>
            <span className={cn("size-2 rounded-full", health === "live" ? "bg-success" : "bg-warning animate-pulse")} />
            {health === "live" ? "API live" : health === "wake" ? "API waking up" : "Connecting"}
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
