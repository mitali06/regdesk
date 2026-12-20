"""FastAPI backend for GroundedRAG.

Routes:
  GET  /                              service info
  GET  /health                        liveness
  GET  /documents                     indexed source documents
  POST /ask                           grounded answer with citations (or refusal)
  POST /upload                        ingest a .txt/.md/.pdf into the live corpus
  GET  /evals/latest                  latest eval run on the test split (metrics + gates)
  GET  /evals/runs                    run history, newest first
  GET  /evals/runs/{run_id}           one run (metrics + gates)
  GET  /evals/runs/{run_id}/questions per-question results, filterable
  POST /evals/retrieval               run the free retrieval layer live (nothing saved)
  GET  /evals/dataset                 the golden dataset
  GET  /evals                         legacy scorecard shape, read from the latest run

Eval results are files written by `python -m backend.eval.runner` (see results/). The API only
reads them, so viewing the dashboard never triggers model calls.
Observability: each /ask logs latency + tokens as a structured line.
"""
from __future__ import annotations
import io
import json
import logging
import os
import re
import time

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .retrieval import HybridRetriever, load_corpus, chunk_text, Chunk
from .agent import answer_with_citations
from .eval import retrieval_metrics
from .eval.dataset import load as load_dataset

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("groundedrag")

app = FastAPI(title="GroundedRAG", description="Turns critical business documents into accurate answers, measured by built-in evals.", version="0.3.0")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)

CORPUS_DIR = "data/corpus"
DATASET_PATH = "data/golden/v1/dataset.jsonl"
RESULTS_DIR = os.getenv("RESULTS_DIR", "results")

retriever = HybridRetriever()
retriever.add(load_corpus(CORPUS_DIR))


class AskRequest(BaseModel):
    question: str
    top_k: int = 5
    hybrid: bool = True


class Citation(BaseModel):
    doc_id: str
    snippet: str
    score: float
    dense: float
    lexical: float
    cited: bool = False  # did the answer actually cite this passage?


class AskResponse(BaseModel):
    answer: str
    citations: list[Citation]
    cited_ids: list[str] = []
    refused: bool
    refusal_source: str | None = None  # "retrieval_gate" | "model" | None
    mode: str | None = None            # "claude" | "offline"
    latency_ms: int
    input_tokens: int
    output_tokens: int


@app.get("/")
def root() -> dict:
    return {
        "service": "GroundedRAG",
        "what": "Turns critical business documents into accurate answers, measured by built-in evals.",
        "chunks_indexed": len(retriever.chunks),
        "endpoints": ["/health", "/documents", "/ask (POST)", "/upload (POST)",
                      "/evals/latest", "/evals/runs", "/evals/dataset", "/docs"],
    }


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "chunks_indexed": len(retriever.chunks)}


@app.get("/documents")
def documents() -> dict:
    """List the source documents currently indexed (sample corpus + uploads)."""
    counts: dict[str, int] = {}
    for ch in retriever.chunks:
        name = ch.doc_id.split("#")[0]
        counts[name] = counts.get(name, 0) + 1
    return {"documents": [{"name": n, "chunks": c} for n, c in sorted(counts.items())]}


@app.post("/ask", response_model=AskResponse)
def ask(req: AskRequest) -> AskResponse:
    if not req.question.strip():
        raise HTTPException(400, "Empty question")
    t0 = time.time()
    try:
        result = answer_with_citations(
            req.question, retriever, top_k=req.top_k, hybrid=req.hybrid
        )
    except Exception as e:
        log.exception("ask failed")
        raise HTTPException(500, "Internal error answering question") from e
    latency_ms = int((time.time() - t0) * 1000)
    log.info(
        "ask q_len=%d k=%d hybrid=%s refused=%s latency_ms=%d in_tok=%d out_tok=%d",
        len(req.question), req.top_k, req.hybrid, result["refused"], latency_ms,
        result["input_tokens"], result["output_tokens"],
    )
    return AskResponse(latency_ms=latency_ms, **result)


def _extract_text(filename: str, raw: bytes) -> str:
    name = filename.lower()
    if name.endswith(".pdf"):
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(raw))
        return "\n".join((page.extract_text() or "") for page in reader.pages)
    return raw.decode("utf-8", errors="ignore")


@app.post("/upload")
async def upload(file: UploadFile = File(...)) -> dict:
    if not file.filename:
        raise HTTPException(400, "No file")
    allowed = (".txt", ".md", ".pdf")
    if not file.filename.lower().endswith(allowed):
        raise HTTPException(400, f"Unsupported type. Allowed: {', '.join(allowed)}")
    raw = await file.read()
    if len(raw) > 5_000_000:
        raise HTTPException(413, "File too large (max 5MB for this demo)")
    text = _extract_text(file.filename, raw)
    if not text.strip():
        raise HTTPException(422, "Could not extract any text from the file")
    name = re.sub(r"[^A-Za-z0-9._-]", "_", os.path.basename(file.filename))
    chunks = [Chunk(doc_id=f"{name}#{i}", text=p)
              for i, p in enumerate(chunk_text(text))]
    added = retriever.add(chunks)
    log.info("upload file=%s chunks=%d", name, added)
    return {"filename": name, "chunks_added": added,
            "total_chunks": len(retriever.chunks)}


# ---- evals --------------------------------------------------------------------

_RUN_ID = re.compile(r"^[0-9]{8}T[0-9]{6}Z-[A-Za-z0-9]+$")


def _read_json(path: str) -> dict | None:
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _without_questions(run: dict) -> dict:
    return {k: v for k, v in run.items() if k != "questions"}


def _run_or_404(run_id: str) -> dict:
    if not _RUN_ID.match(run_id):
        raise HTTPException(404, "Unknown run")
    run = _read_json(os.path.join(RESULTS_DIR, "runs", f"{run_id}.json"))
    if run is None:
        raise HTTPException(404, "Unknown run")
    return run


@app.get("/evals/latest")
def evals_latest() -> dict:
    run = _read_json(os.path.join(RESULTS_DIR, "latest.json"))
    if run is None:
        raise HTTPException(404, "No eval run saved yet. Run: python -m backend.eval.runner")
    return _without_questions(run)


@app.get("/evals/runs")
def evals_runs(limit: int = 30) -> dict:
    folder = os.path.join(RESULTS_DIR, "runs")
    names = sorted((n for n in os.listdir(folder) if n.endswith(".json")), reverse=True) if os.path.isdir(folder) else []
    out = []
    for n in names[:limit]:
        r = _read_json(os.path.join(folder, n))
        out.append({
            "run_id": r["run_id"], "created_at": r["created_at"], "git_sha": r["git_sha"],
            "mode": r["mode"], "full": r["full"], "split": r["dataset"]["split"],
            "summary": r["summary"],
            "metrics": {layer: {k: v for k, v in m.items() if isinstance(v, (int, float))}
                        for layer, m in r["layers"].items()},
            "judge_prompt_version": r["config"].get("judge_prompt_version"),
        })
    return {"runs": out}


@app.get("/evals/runs/{run_id}")
def evals_run(run_id: str) -> dict:
    return _without_questions(_run_or_404(run_id))


@app.get("/evals/runs/{run_id}/questions")
def evals_run_questions(run_id: str, category: str | None = None) -> dict:
    qs = _run_or_404(run_id)["questions"]
    if category:
        qs = [q for q in qs if q["category"] == category]
    return {"questions": qs}


@app.post("/evals/retrieval")
def evals_retrieval_live() -> dict:
    """Free and fast: re-score retrieval on the test split against the current index."""
    items = [it for it in load_dataset(DATASET_PATH) if it.split.value == "test"]
    fresh = HybridRetriever()
    fresh.add(load_corpus(CORPUS_DIR))
    metrics, _ = retrieval_metrics.evaluate(items, fresh)
    return {"split": "test", "retrieval": metrics}


@app.get("/evals/dataset")
def evals_dataset() -> dict:
    items = load_dataset(DATASET_PATH)
    return {"version": "v1", "n": len(items),
            "items": [it.model_dump(mode="json", exclude={"review_flag"}) for it in items]}


@app.get("/evals/calibration")
def evals_calibration() -> dict:
    """Judge-vs-human agreement from the last calibration (see docs/judge-calibration.md)."""
    cal = _read_json(os.path.join(os.path.dirname(DATASET_PATH), "calibration.json"))
    if cal is None:
        raise HTTPException(404, "Judge not calibrated yet. Run: python -m backend.eval.calibrate sheet")
    return cal


@app.get("/evals")
def evals_legacy() -> dict:
    """Old scorecard shape, kept until the new dashboard ships. Reads the latest saved run."""
    run = _read_json(os.path.join(RESULTS_DIR, "latest.json"))
    if run is None:
        raise HTTPException(404, "No eval run saved yet")
    by = run["layers"]["retrieval"]["by_method"]
    qs = run["questions"]
    answerable = sum(q["expected_behavior"] == "answer" for q in qs)
    return {
        "run_id": run["run_id"],
        "examples": len(qs),
        "answerable": answerable,
        "unanswerable": len(qs) - answerable,
        "recall_at_k": [{"k": k, "dense_only": by["semantic_only"][f"recall_at_{k}"],
                         "hybrid": by["hybrid"][f"recall_at_{k}"]} for k in (1, 3, 5)],
        "citation_accuracy": run["layers"]["generation"].get("citation_recall"),
        "refusal_correctness": run["layers"]["behavior"].get("refusal_unanswerable"),
        "avg_latency_ms": run["latency_ms"]["p50"],
    }
