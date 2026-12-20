import { lazy, Suspense, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { TooltipProvider } from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { useHashRoute } from "@/lib/hooks";
import AskPage from "@/pages/AskPage";
import DatasetPage from "@/pages/DatasetPage";
import DocumentsPage from "@/pages/DocumentsPage";
import MethodPage from "@/pages/MethodPage";
import { Skeleton } from "@/components/ui/skeleton";

// Charts (Recharts) only load with the dashboard.
const EvalsPage = lazy(() => import("@/pages/EvalsPage"));

export default function App() {
  const [route, go] = useHashRoute();
  const [health, setHealth] = useState<"live" | "wake" | "unknown">("unknown");

  useEffect(() => {
    api.health().then(() => setHealth("live")).catch(() => setHealth("wake"));
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [route]);

  return (
    <TooltipProvider delayDuration={150}>
      <AppShell route={route} go={go} health={health}>
        {route === "ask" && <AskPage go={go} />}
        {route === "evals" && <Suspense fallback={<Skeleton className="h-96" />}><EvalsPage go={go} /></Suspense>}
        {route === "dataset" && <DatasetPage />}
        {route === "docs" && <DocumentsPage />}
        {route === "method" && <MethodPage go={go} />}
      </AppShell>
    </TooltipProvider>
  );
}
