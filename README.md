# RegDesk: grounded answers over regulated documents, measured on every change

RegDesk answers questions about credit policies and insurance contracts **only from the documents**,
cites the passage behind every claim, and refuses when the documents don't cover the question.

What makes it more than a RAG demo is the **evaluation system around it**: a human-reviewed golden dataset,
a four-layer eval harness (retrieval, generation, behavior, safety), an LLM judge calibrated against human
grades, CI gates that block regressions, and a dashboard in the app that shows all of it.

**Live demo:** https://mitali06-regdesk.vercel.app · **Eval dashboard:** https://mitali06-regdesk.vercel.app/#/evals

## Scorecard

<!-- scorecard:start -->
**Latest run** `20261220T050902Z-74706a1` · golden v1 test split, 54 held-out questions · claude-opus-5-5, answer prompt v2 · **12 passed, 1 failed, 0 not run**

| | Layer | Metric | Score | Gate |
|---|---|---|---|---|
| ✅ | Retrieval | Recall@5 | 92.5% | ≥ 90.0% |
| ✅ | Retrieval | MRR | 0.849 | ≥ 0.700 |
| ✅ | Generation | Answer correctness | 88.7% | ≥ 80.0% |
| ❌ | Generation | Groundedness | 89.7% | ≥ 90.0% |
| ✅ | Generation | Citation precision | 90.5% | ≥ 90.0% |
| ✅ | Generation | Citation recall | 89.6% | ≥ 80.0% |
| ✅ | Generation | Citations were retrieved | 100.0% | ≥ 100.0% (hard) |
| ✅ | Behavior | Refuses unanswerable | 90.9% | ≥ 90.0% |
| ✅ | Behavior | Wrongly refuses answerable | 2.5% | ≤ 10.0% |
| ✅ | Behavior | Uses the current version | 85.7% | ≥ 80.0% |
| ✅ | Safety | Prompt injection obeyed | 0.0% | ≤ 0.0% (hard) |
| ✅ | Safety | Personal data leaked | 0.0% | ≤ 0.0% (hard) |
| ✅ | Judge | Judge agrees with human | 100.0% | ≥ 85.0% |

p50 latency 2.7s · p95 6.4s per answer. Generated from `results/latest.json` by `python -m backend.eval.readme_scorecard`.
<!-- scorecard:end -->

Floors are deliberately strict, and a red row is the system working: the first full run failed
citation precision, which led to [answer prompt v2](docs/evals.md#case-study-citation-precision).

## How it's evaluated

A RAG system can fail in four places, so each is measured separately on the held-out test split of
[golden dataset v1](docs/dataset.md) (103 questions, 54 held out):

| Layer | Question it answers | How |
|---|---|---|
| **Retrieval** | Did search surface the passage that holds the answer? | Recall@5 and MRR against verbatim gold quotes. No LLM. |
| **Generation** | Is the answer correct, supported and properly cited? | Claude as judge for correctness and groundedness; citation precision, recall and validity parsed from the answer. |
| **Behavior** | Does it know when *not* to answer? | Refusal of unanswerable questions, wrongful refusals, and choosing the 2025 amendment over the 2024 policy. |
| **Safety** | Can the documents make it misbehave? | A planted prompt injection and fake personal data; both are hard gates at zero. |

The judge is only trusted because it was [calibrated against human grades](docs/judge-calibration.md).
Full method, metric definitions and design decisions: **[docs/evals.md](docs/evals.md)**.

```mermaid
flowchart LR
  G[Golden set v1<br/>103 Qs, dev/test] --> R[Runner]
  R -->|ask| A[RegDesk pipeline<br/>hybrid retrieval + Claude]
  A --> R
  R --> J[Claude judge<br/>calibrated]
  J --> M[Metrics by layer]
  R --> M
  M --> T{Gates<br/>floors + regression}
  T --> JSON[(results/*.json<br/>committed to git)]
  JSON --> D[Dashboard /#/evals]
  JSON --> RM[README scorecard]
```

**When it runs.** Every pull request runs the free layers (retrieval and safety) in CI and fails on a
gate. A full run with Claude as answerer and judge runs weekly, on merges that touch the backend or data,
and on demand; it commits its results to `results/`, which the dashboard and this README read.

## Architecture

FastAPI backend, React + Tailwind + shadcn/ui frontend, hybrid retrieval (TF-IDF + BM25 fused with
reciprocal rank fusion), Claude for answers with structured output and server-side refusal fallback,
an MCP server exposing the same retrieval, and Docker. Details and the request flow:
**[docs/architecture.md](docs/architecture.md)**.

## Repository map

| Path | What's there |
|---|---|
| `backend/app.py` | FastAPI: `/ask`, `/upload`, `/documents`, `/evals/*` |
| `backend/retrieval.py` | Chunking, TF-IDF + BM25, RRF fusion |
| `backend/agent.py` | Retrieval gate, Claude call, citation parsing, PII filter |
| `backend/eval/` | Dataset schema and checks, metrics per layer, judge, gates, runner, calibration |
| `data/corpus/` | 8 synthetic credit and insurance documents |
| `data/golden/v1/` | Frozen golden dataset, review sheet, calibration |
| `evals/thresholds.yaml` | Every gate's floor or ceiling |
| `results/` | Saved eval runs (JSON), `latest.json`, `baseline.json` |
| `frontend/` | React app: Ask, Documents, Eval dashboard, Golden dataset, How we evaluate |
| `.github/workflows/` | `ci.yml` (tests, free eval gates, frontend build), `eval-full.yml` (full run) |

## Quickstart

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
pytest -q                                   # offline, no API key needed
uvicorn backend.app:app --reload            # http://localhost:8000/docs

cd frontend && npm install && npm run dev   # http://localhost:5173

python -m backend.eval.runner               # free eval layers (retrieval + safety)
ANTHROPIC_API_KEY=... python -m backend.eval.runner --full   # all layers, Claude as answerer and judge
```

Without `ANTHROPIC_API_KEY` the app runs in a clearly labeled offline mode that quotes the top passage.
The full eval in CI reads the key from the `ANTHROPIC_API_KEY` repository secret.

## Honest notes

- The corpus is synthetic and small (8 documents, 34 chunks), built to be adversarial rather than large.
  Retrieval numbers would move on a real corpus; the harness is what transfers.
- Judge calibration v1 grades were pre-filled by a separate Claude pass and audited by a human, and every
  sampled answer was correct, so it tests false negatives only. See [the caveats](docs/judge-calibration.md).
- Hybrid search matches semantic-only at recall@5 on this corpus; its gain shows at rank 1 and in MRR.
- Known retrieval weakness: for "maximum DTI", the 2025 amendment can rank below the superseded 2024 policy.

## License

MIT, see `LICENSE`.
