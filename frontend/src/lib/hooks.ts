import { useEffect, useState } from "react";

/**
 * Fetch once on mount; returns data, error and a reload function.
 * Pass `initial` (for example the eval snapshot bundled at build time) to render it right
 * away. The fetch still runs and replaces it, and a failed fetch keeps showing `initial`.
 */
export function useFetch<T>(fn: () => Promise<T>, deps: unknown[] = [], initial: T | null = null) {
  const [data, setData] = useState<T | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(initial == null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    if (initial == null) setLoading(true);
    fn()
      .then(d => { if (live && d != null) { setData(d); setError(null); } })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : String(e)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, loading, reload: () => setTick(t => t + 1) };
}

export type Route = "ask" | "evals" | "dataset" | "docs" | "method";
const ROUTES: Route[] = ["ask", "evals", "dataset", "docs", "method"];

/** Tiny hash router: #/evals etc. Keeps links shareable without a router dependency. */
export function useHashRoute(): [Route, (r: Route) => void] {
  const read = (): Route => {
    const h = window.location.hash.replace(/^#\/?/, "") as Route;
    return ROUTES.includes(h) ? h : "ask";
  };
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [route, (r: Route) => { window.location.hash = `/${r}`; }];
}
