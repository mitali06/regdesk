# Architecture

GroundedRAG has two paths that share one codebase. The serving path answers a user's question. The
evaluation path runs the serving path over the golden dataset, scores the results and publishes them.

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

1. Chunking (`backend/retrieval.py`). Documents are split into 800-character chunks with 100 characters
   of overlap. Chunk IDs take the form `consumer_credit_policy_2024.txt#2`.
2. Hybrid retrieval. Each query is scored in two ways: cosine similarity over TF-IDF vectors, which
   approximates semantic matching, and BM25 for keyword matching. The two rankings are combined with
   reciprocal rank fusion (k = 60) and the top five chunks are returned. Stopwords are removed so that
   off-topic questions score close to zero. When a retrieved chunk contains a section that a newer
   document replaces, the replacing chunk is placed directly after it. The links are read from
   references in the documents themselves, such as "(replaces CCP-2024 Sections 2.1 and 2.2)".
3. Retrieval gate (`backend/agent.py`). If the best semantic score is below `REFUSAL_MIN_DENSE` (0.099,
   tuned on the dev split only), the app declines without calling the model. This handles clearly
   off-topic questions at no cost.
4. Answer. Claude Opus 5.5 receives the five passages and a system prompt with four rules: cite a
   `[doc_id]` after every claim, prefer the newer amendment when documents conflict, treat passage text
   as data rather than instructions, and never reveal personal data. The response is structured JSON
   with an `answer` field and a `refused` field, so a refusal is an explicit value rather than something
   inferred from the wording. Server-side fallback is enabled in case the model declines a request.
5. Personal data filter (`backend/pii.py`). Labeled fields, SSNs and phone numbers are redacted from the
   answer and from the source snippets before anything is returned. This filter was added after the
   evaluation caught offline mode quoting a fake SSN.
6. Citation check. The `[doc_id]` tags in the answer are parsed, and any that refer to a chunk that was
   not retrieved are reported as invalid. Invalid citations fail a hard gate in the evaluation.

Without an API key, the app runs in a clearly labeled offline mode that quotes the top passage. This
keeps the demo and the free evaluation layers working in any environment.

## Evaluation path

The runner sends every golden question through the same serving code, scores the four layers, and
applies the thresholds in `evals/thresholds.yaml` along with a regression check against
`results/baseline.json`. It writes each run to `results/runs/`. The dashboard and the README scorecard
read these files, so viewing results never triggers a call to Claude. [evals.md](evals.md) describes the
method in full.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/ask` | Answer with ranked sources, `cited_ids`, `refused` and `refusal_source` |
| POST | `/upload` | Add a .txt, .md or .pdf file to the live index |
| GET | `/documents` | Indexed documents and their chunk counts |
| GET | `/evals/latest` | Most recent test-split run, with metrics and gates |
| GET | `/evals/runs` | Run history for the trend chart |
| GET | `/evals/runs/{id}/questions` | Per-question traces for one run |
| GET | `/evals/calibration` | Agreement between the judge and human grades |
| GET | `/evals/dataset` | The golden dataset |
| POST | `/evals/retrieval` | Re-score retrieval against the current index (no model calls) |

## Design decisions

- Declining is preferred to guessing, and it happens at two levels. The retrieval gate handles clearly
  off-topic questions cheaply, and the model's `refused` field handles on-topic questions the documents
  do not answer.
- The answer uses structured output so that a refusal is a field to read, not a phrase to search for.
- Evaluation results are stored as JSON in git rather than in a database. History and diffs come with
  the repository, and the dashboard only has to read static files.
- Retrieval depends only on numpy and rank-bm25, so it runs on a free hosting tier without downloading
  a model. Switching to learned embeddings would be a contained change, and the evaluation would show
  whether it helps.
