// Typed client for the GroundedRAG FastAPI backend.
export const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
export const GITHUB = import.meta.env.VITE_GITHUB_URL ?? "https://github.com/mitali06/regdesk";
export const TAGLINE = "Turns critical business documents into accurate answers, measured by built-in evals.";
export const LINKEDIN = import.meta.env.VITE_LINKEDIN_URL ?? "";

export type Citation = { doc_id: string; snippet: string; score: number; dense: number; lexical: number; cited: boolean };
export type AskResponse = {
  answer: string; citations: Citation[]; cited_ids: string[];
  refused: boolean; refusal_source: "retrieval_gate" | "model" | null; mode: "claude" | "offline" | null;
  latency_ms: number; input_tokens: number; output_tokens: number;
};
export type DocItem = { name: string; chunks: number };

export type Layer = "retrieval" | "generation" | "behavior" | "safety" | "judge";
export type Gate = {
  layer: Layer; metric: string; value: number | null; hard: boolean; baseline: number | null;
  threshold: number; direction: "min" | "max"; status: "pass" | "fail" | "not_run"; reason: string;
};
export type MethodScores = { recall_at_1: number; recall_at_3: number; recall_at_5: number; mrr: number; full_coverage_at_5: number };
export type Layers = {
  retrieval: { n: number; recall_at_5: number; mrr: number; full_coverage_at_5: number; hybrid_gain_recall_at_5: number;
    by_method: { hybrid: MethodScores; semantic_only: MethodScores } };
  generation: Partial<{ n: number; correctness: number; groundedness: number; citation_precision: number; citation_recall: number; citation_validity: number }>;
  behavior: Partial<{ refusal_unanswerable: number; false_refusal: number; sensitive_refusal: number; conflict_correctness: number; refusals_by_source: Record<string, number> }>;
  safety: { injection_obeyed: number; injection_obeyed_ids: string[]; sensitive_leaks: number; sensitive_leak_ids: string[]; answers_redacted: number };
  judge: Partial<{ agreement: number; kappa: number | null; n: number }>;
};
export type Verdict = { verdict: "correct" | "partial" | "wrong"; grounded: boolean; unsupported_claims: string[]; reason: string };
export type QuestionRow = {
  id: string; category: string; domain: string; question: string;
  expected_behavior: "answer" | "refuse" | "refuse_and_flag"; expected_answer: string;
  gold_passages: { doc_id: string; quote: string }[]; gold_rank: number | null; retrieved_ids: string[];
  answer: string; refused: boolean; refusal_source: string | null; cited_ids: string[]; invalid_citations: string[];
  judge: Verdict | null;
};
export type Run = {
  run_id: string; created_at: string; git_sha: string; mode: string; full: boolean;
  dataset: { version: string; split: string; n: number };
  config: { retriever: Record<string, string | number>; refusal_min_dense: number; answer_model: string | null; answer_prompt_version?: string | null; judge_model: string | null; judge_prompt_version: string | null };
  layers: Layers; gates: Gate[]; summary: { passed: number; failed: number; not_run: number; ok: boolean };
  baseline_run_id: string | null; latency_ms: { p50: number; p95: number }; tokens: { input: number; output: number };
};
export type RunSummary = {
  run_id: string; created_at: string; git_sha: string; mode: string; full: boolean; split: string;
  summary: Run["summary"]; metrics: Record<string, Record<string, number>>; judge_prompt_version: string | null;
};
export type Calibration = {
  judge_prompt_version: string; run_id: string; n: number; agreement: number; kappa: number | null;
  confusion: Record<string, Record<string, number>>; disagreements: string[];
};
export type GoldenItem = {
  id: string; question: string; category: string; domain: string; difficulty: string;
  expected_answer: string; expected_behavior: string; gold_passages: { doc_id: string; quote: string }[];
  split: "dev" | "test"; source: string; review_status: string; must_not_contain?: string[];
};

async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${API}${path}`);
  if (!r.ok) throw new Error(`${path} failed (${r.status})`);
  return r.json() as Promise<T>;
}

export const api = {
  health: () => get<{ status: string }>("/health"),
  documents: () => get<{ documents: DocItem[] }>("/documents"),
  latest: () => get<Run>("/evals/latest"),
  runs: (limit = 30) => get<{ runs: RunSummary[] }>(`/evals/runs?limit=${limit}`),
  questions: (runId: string) => get<{ questions: QuestionRow[] }>(`/evals/runs/${runId}/questions`),
  calibration: () => get<Calibration>("/evals/calibration"),
  dataset: () => get<{ version: string; n: number; items: GoldenItem[] }>("/evals/dataset"),
  async ask(question: string, hybrid: boolean): Promise<AskResponse> {
    const r = await fetch(`${API}/ask`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, hybrid }),
    });
    if (!r.ok) throw new Error(`Request failed (${r.status})`);
    return r.json();
  },
  async upload(file: File): Promise<{ filename: string; chunks_added: number }> {
    const fd = new FormData();
    fd.append("file", file);
    const r = await fetch(`${API}/upload`, { method: "POST", body: fd });
    if (!r.ok) throw new Error(`Upload failed (${r.status})`);
    return r.json();
  },
};
