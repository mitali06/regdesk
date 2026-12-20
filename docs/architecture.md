# Architecture

RegDesk has two paths that share one codebase: the **serving path** that answers a question, and the
**evaluation path** that scores the serving path on a golden dataset and publishes the results.

```mermaid
flowchart TB
  subgraph Serving
    UI[React app<br/>Tailwind + shadcn/ui] -->|POST /ask| API[FastAPI]
    API --> RET[Hybrid retriever<br/>TF-IDF + BM25, RRF]
    RET --> GATE{Retrieval gate<br/>top semantic score}
    GATE -->|too weak| REF[Refusal]
    GATE -->|ok| LLM[Claude Opus 5.5<br/>JSON answer + refused flag]
    LLM --> PII[PII output filter]
    PII --> CIT[Citation parse<br/>+ validity check]
    CIT --> API
    MCP[MCP server] --> RET
  end
  subgraph Evaluation
    GOLD[(golden v1<br/>dataset.jsonl)] --> RUN[Runner]
    RUN -->|same pipeline| RET
    RUN --> JUDGE[Claude judge]
    RUN --> GATES{Gates<br/>thresholds.yaml}
    GATES --> RES[(results/*.json)]
  end
  RES -->|GET /evals/*| UI
```

## Serving path

1. **Chunking** (`backend/retrieval.py`). Documents are split into 800-character chunks with 100 characters
   of overlap. Chunk ids look like `consumer_credit_policy_2024.txt#2`.
2. **Hybrid retrieval.** Each query is scored two ways: cosine similarity on TF-IDF vectors (semantic-ish)
   and BM25 (keyword). The two rankings are fused with reciprocal rank fusion (k = 60) and the top 5
   chunks are returned. Stopwords are dropped so off-topic questions score near zero.
3. **Retrieval gate** (`backend/agent.py`). If the best semantic score is below `REFUSAL_MIN_DENSE`
   (0.099, tuned on the dev split only), the app refuses without calling the model. This catches
   clearly off-topic questions cheaply.
4. **Answer.** Claude Opus 5.5 gets the 5 passages and a system prompt that requires a `[doc_id]` citation
   after every claim, prefers the newer amendment when documents conflict, treats passage text as data
   (prompt-injection defense), and never reveals personal data. Output is structured JSON
   (`answer`, `refused`), so refusals are explicit rather than parsed from prose. Server-side refusal
   fallback is enabled.
5. **PII output filter** (`backend/pii.py`). Labeled fields, SSN and phone patterns are redacted from the
   answer and from source snippets before anything is returned. This was added after the eval caught
   offline mode quoting a fake SSN.
6. **Citation check.** `[doc_id]` tags are parsed; any that point at a chunk that wasn't retrieved are
   reported as invalid (a hard eval gate).

Without an API key the app runs in an offline mode that quotes the top passage, clearly labeled, so
the demo and the free eval layers work anywhere.

## Evaluation path

See [evals.md](evals.md). In short: the runner sends every golden question through the same serving
code, scores four layers, applies the gates in `evals/thresholds.yaml` plus a regression check
against `results/baseline.json`, and writes a run record to `results/runs/`. The dashboard and the README
scorecard read those files; nothing in the UI calls Claude to show eval results.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/ask` | Answer with ranked citations, `cited_ids`, `refused`, `refusal_source` |
| POST | `/upload` | Add a .txt, .md or .pdf to the live index |
| GET | `/documents` | Indexed documents and chunk counts |
| GET | `/evals/latest` | Latest test-split run (metrics and gates) |
| GET | `/evals/runs` | Run history for the trend chart |
| GET | `/evals/runs/{id}/questions` | Per-question traces for one run |
| GET | `/evals/calibration` | Judge vs human agreement |
| GET | `/evals/dataset` | The golden dataset |
| POST | `/evals/retrieval` | Re-score retrieval live against the current index (free) |

## Design decisions

- **Refuse rather than guess,** in two layers: a cheap retrieval gate for clearly off-topic questions,
  and the model's explicit `refused` flag for on-topic questions the documents don't answer.
- **Structured output** for the answer, so "refused" is a field, not a phrase to regex for.
- **Results as JSON in git,** not a database: history, diffs and blame come with the repo, and the
  dashboard is a static read.
- **Dependency-light retrieval** (numpy + rank-bm25) so it runs on a free tier with no model download.
  Swapping in real embeddings is a contained change, and the eval would show whether it helps.
