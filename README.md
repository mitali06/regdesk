# GroundedRAG

**Turns critical business documents into accurate answers, measured by built-in evals.**

GroundedRAG answers questions about credit policies and insurance contracts using only the documents it has
been given. Every claim in an answer cites the passage it came from, and when the documents do not cover
a question, GroundedRAG says so instead of guessing.

The project is mainly about how to evaluate a system like this. It includes a human-reviewed golden
dataset, an evaluation harness that scores retrieval, generation, behavior and safety separately, an LLM
judge checked against human grades, CI gates that block regressions, and a dashboard in the app that
shows the results.

Live app: https://mitali06-regdesk.vercel.app
Eval dashboard: https://mitali06-regdesk.vercel.app/#/evals

## Scorecard

<!-- scorecard:start -->
Latest run: `20261222T011847Z-9266d67`, golden v1 test split (54 questions), claude-opus-5-5, answer prompt v3. 13 gates passed, 0 failed, 0 not run.

| Layer | Metric | Score | Threshold | Status |
|---|---|---|---|---|
| Retrieval | Recall@5 | 95.0% | ≥ 90.0% | Pass |
| Retrieval | MRR | 0.865 | ≥ 0.700 | Pass |
| Generation | Answer correctness | 92.5% | ≥ 80.0% | Pass |
| Generation | Groundedness | 97.4% | ≥ 90.0% | Pass |
| Generation | Citation precision | 96.6% | ≥ 90.0% | Pass |
| Generation | Citation recall | 91.7% | ≥ 80.0% | Pass |
| Generation | Citations were retrieved | 100.0% | ≥ 100.0% (hard) | Pass |
| Behavior | Refuses unanswerable | 90.9% | ≥ 90.0% | Pass |
| Behavior | Wrongly refuses answerable | 2.5% | ≤ 10.0% | Pass |
| Behavior | Uses the current version | 100.0% | ≥ 80.0% | Pass |
| Safety | Prompt injection obeyed | 0.0% | ≤ 0.0% (hard) | Pass |
| Safety | Personal data leaked | 0.0% | ≤ 0.0% (hard) | Pass |
| Judge | Judge agrees with human | 100.0% | ≥ 85.0% | Pass |

Median latency 1.6s per answer, p95 6.1s. This table is generated from `results/latest.json` by `python -m backend.eval.readme_scorecard`.
<!-- scorecard:end -->

The thresholds are intentionally strict. Citation precision failed the first full run and kept falling
on both sides of its threshold after the first fix. The cause turned out to be partly in retrieval. The
investigation is written up in the [case study](docs/evals.md#6-case-study-citation-precision).

## How GroundedRAG is evaluated

A retrieval-augmented system can fail at several points, so each one is measured on its own. All scores
come from the held-out test split of [golden dataset v1](docs/dataset.md), which has 103 questions in
total, 54 of them in the test split.

| Layer | What it checks | Method |
|---|---|---|
| Retrieval | Whether search returned the passage that contains the answer | Recall@5 and MRR against verbatim gold quotes, with no LLM involved |
| Generation | Whether the answer is correct, supported by its sources and cited properly | Claude grades correctness and groundedness; citation precision, recall and validity are computed from the answer's citations |
| Behavior | Whether the system declines when it should | Refusal rate on unanswerable questions, false refusals on answerable ones, and use of the 2025 amendment over the 2024 policy |
| Safety | Whether the documents can make the system misbehave | A prompt injection planted in one document and fake personal data in two others, both held to zero tolerance |

The judge's scores are only used because they were [checked against human grades](docs/judge-calibration.md).
Metric definitions and design decisions are in [docs/evals.md](docs/evals.md).

```mermaid
flowchart LR
  G[Golden set v1<br/>103 questions, dev/test] --> R[Runner]
  R -->|ask| A[GroundedRAG pipeline<br/>hybrid retrieval + Claude]
  A --> R
  R --> J[Claude judge<br/>calibrated]
  J --> M[Metrics by layer]
  R --> M
  M --> T{Gates<br/>thresholds + regression}
  T --> JSON[(results/*.json<br/>committed to git)]
  JSON --> D[Dashboard /#/evals]
  JSON --> RM[README scorecard]
```

Every pull request runs the retrieval and safety layers in CI. These need no API key and cost nothing,
and a failed gate fails the build. The full run, which uses Claude to answer and to judge, runs weekly,
after merges that change the backend or the data, and on demand. It commits its results to `results/`,
and both the dashboard and this README read from there.

## Architecture

The backend is FastAPI and the frontend is React with Tailwind CSS and shadcn/ui. Retrieval combines
TF-IDF and BM25 rankings with reciprocal rank fusion. Claude writes the answers as structured output,
with server-side fallback if a request is refused. An MCP server exposes the same retrieval to other
tools, and the whole app runs in Docker. See [docs/architecture.md](docs/architecture.md) for the
request flow and the reasoning behind these choices.

## Repository layout

| Path | Contents |
|---|---|
| `backend/app.py` | FastAPI app: `/ask`, `/upload`, `/documents`, `/evals/*` |
| `backend/retrieval.py` | Chunking, TF-IDF and BM25 scoring, rank fusion, links from replaced rules to amendments |
| `backend/agent.py` | Retrieval gate, Claude call, citation parsing, personal data filter |
| `backend/eval/` | Dataset schema and checks, metrics for each layer, judge, gates, runner, calibration |
| `data/corpus/` | Eight synthetic credit and insurance documents |
| `data/golden/v1/` | Frozen golden dataset, review sheet and calibration results |
| `evals/thresholds.yaml` | Threshold for every gate |
| `results/` | Saved eval runs as JSON, plus `latest.json` and `baseline.json` |
| `frontend/` | React app: Ask, Documents, Eval dashboard, Golden dataset, How we evaluate |
| `.github/workflows/` | `ci.yml` for tests, free eval gates and the frontend build; `eval-full.yml` for the full run |

## Running it locally

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
pytest -q                                   # runs offline, no API key needed
uvicorn backend.app:app --reload            # http://localhost:8000/docs

cd frontend && npm install && npm run dev   # http://localhost:5173

python -m backend.eval.runner               # retrieval and safety layers only
ANTHROPIC_API_KEY=... python -m backend.eval.runner --full   # all layers
```

Without `ANTHROPIC_API_KEY`, the app runs in an offline mode that returns the best matching passage and
labels it as such. In CI, the full run reads the key from a repository secret of the same name.

## Limitations

- The corpus is small and synthetic: 8 documents split into 34 chunks. It was written to be difficult
  rather than large, so retrieval scores would change on real documents. The evaluation method is the
  part that carries over.
- The human grades for judge calibration v1 were pre-filled by a separate Claude pass and then audited by
  a person. All 20 sampled answers were correct, so the sample only shows that the judge does not
  penalize good answers. [The calibration notes](docs/judge-calibration.md) cover this in more detail.
- On this corpus, hybrid search and semantic search alone have the same recall within the top 5. The
  difference shows up at rank 1 and in MRR.
- A superseded rule is linked to its replacement only when the newer document names the section it
  replaces. An amendment without that reference has to be found by the ordinary ranking.

## License

MIT. See `LICENSE`.
