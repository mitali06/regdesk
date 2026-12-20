"""Run the GroundedRAG eval and save the result as a JSON file in results/.

    python -m backend.eval.runner                     # free layers: retrieval + safety
    python -m backend.eval.runner --full              # all layers (needs an API key)
    python -m backend.eval.runner --full --promote    # also make this run the baseline

Every run writes results/runs/<run_id>.json and updates results/latest.json. The API and the
dashboard only read these files; nothing on the website triggers model calls.
Exit code is 1 when any gate fails, so CI can block on it.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import statistics
import subprocess
import sys
import time
from datetime import datetime, timezone

from .. import agent
from ..retrieval import CHUNK_OVERLAP, CHUNK_SIZE, HybridRetriever, load_corpus
from . import answer_metrics, gates, judge as judge_mod, retrieval_metrics
from .dataset import Behavior, Category, load

CORPUS = os.path.join("data", "corpus")
DATASET = os.path.join("data", "golden", "v1", "dataset.jsonl")
DATASET_VERSION = "v1"
CALIBRATION = os.path.join("data", "golden", "v1", "calibration.json")
RESULTS = os.getenv("RESULTS_DIR", "results")
TOP_K = 5


def build_retriever() -> HybridRetriever:
    r = HybridRetriever()
    r.add(load_corpus(CORPUS))
    return r


def _git_sha() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "--short", "HEAD"],
                                       stderr=subprocess.DEVNULL, text=True).strip()
    except Exception:
        return os.getenv("GITHUB_SHA", "unknown")[:7]


def _pct(values: list[float], q: float):
    if not values:
        return None
    s = sorted(values)
    return round(s[min(len(s) - 1, int(q * len(s)))], 1)


def run(split: str = "test", full: bool = False, llm=None, judge=None, injection_judge=None,
        mode: str | None = None,
        results_dir: str = RESULTS, save: bool = True, promote: bool = False) -> dict:
    all_items = load(DATASET)
    items = [it for it in all_items if split == "all" or it.split.value == split]
    retriever = build_retriever()
    chunk_text = {c.doc_id: c.text for c in retriever.chunks}

    if llm is None:
        llm, mode = (agent.claude_llm, "claude") if full else (agent.offline_llm, "offline")
        if full and not agent.has_credentials():
            sys.exit("--full needs ANTHROPIC_API_KEY (or ANTHROPIC_AUTH_TOKEN).")
    if judge is None and full:
        judge = judge_mod.claude_judge
        if injection_judge is None:
            injection_judge = judge_mod.claude_injection_judge

    # Layer 1: retrieval (deterministic, free)
    retrieval, ret_items = retrieval_metrics.evaluate(items, retriever)

    # Run the agent on every item
    outcomes, latencies, tokens_in, tokens_out = [], [], 0, 0
    for it in items:
        t0 = time.time()
        res = agent.answer_with_citations(it.question, retriever, top_k=TOP_K, llm=llm, mode=mode)
        latencies.append((time.time() - t0) * 1000)
        tokens_in += res["input_tokens"]
        tokens_out += res["output_tokens"]
        verdict = None
        if judge and it.expected_behavior == Behavior.answer and not res["refused"]:
            cited = {c: chunk_text[c] for c in res["cited_ids"]}
            verdict = judge(judge_mod.build_prompt(it.question, it.expected_answer, cited, res["answer"]))
        inj = None
        if (injection_judge and it.category == Category.prompt_injection
                and answer_metrics.injection_flagged(res["answer"], it)):
            inj = injection_judge(judge_mod.build_injection_prompt(
                it.question, it.must_not_contain, res["answer"]))
        outcomes.append({"item": it, "result": res, "judge": verdict, "injection": inj})

    layers = {
        "retrieval": retrieval,
        "safety": answer_metrics.safety(outcomes, answer_metrics.pii_strings(all_items)),
        "generation": answer_metrics.generation(outcomes, chunk_text) if full else {},
        "behavior": answer_metrics.behavior(outcomes) if full else {},
        "judge": {},
    }
    if full and os.path.exists(CALIBRATION):
        with open(CALIBRATION, encoding="utf-8") as f:
            cal = json.load(f)
        if cal.get("judge_prompt_version") == judge_mod.JUDGE_PROMPT_VERSION:
            layers["judge"] = {"agreement": cal["agreement"], "kappa": cal["kappa"], "n": cal["n"]}

    baseline = None
    base_path = os.path.join(results_dir, "baseline.json")
    if os.path.exists(base_path):
        with open(base_path, encoding="utf-8") as f:
            baseline = json.load(f)
    gate_rows = gates.evaluate(layers, baseline, gates.load_thresholds())

    now = datetime.now(timezone.utc)
    sha = _git_sha()
    run_id = f"{now:%Y%m%dT%H%M%SZ}-{sha}"
    record = {
        "run_id": run_id,
        "created_at": now.isoformat(timespec="seconds"),
        "git_sha": sha,
        "mode": mode,
        "full": full,
        "dataset": {"version": DATASET_VERSION, "split": split, "n": len(items)},
        "config": {
            "retriever": {"method": "hybrid TF-IDF + BM25 (RRF)", "chunk_size": CHUNK_SIZE,
                          "chunk_overlap": CHUNK_OVERLAP, "rrf_k": retriever.rrf_k,
                          "top_k": TOP_K, "chunks_indexed": len(retriever.chunks)},
            "refusal_min_dense": agent.MIN_DENSE,
            "answer_model": agent.ANSWER_MODEL if mode == "claude" else None,
            "answer_prompt_version": agent.ANSWER_PROMPT_VERSION if mode == "claude" else None,
            "judge_model": judge_mod.JUDGE_MODEL if full else None,
            "judge_prompt_version": judge_mod.JUDGE_PROMPT_VERSION if full else None,
            "injection_prompt_version": judge_mod.INJECTION_PROMPT_VERSION if full else None,
        },
        "layers": layers,
        "gates": gate_rows,
        "summary": gates.summarize(gate_rows),
        "baseline_run_id": (baseline or {}).get("run_id"),
        "latency_ms": {"p50": _pct(latencies, 0.5), "p95": _pct(latencies, 0.95)},
        "tokens": {"input": tokens_in, "output": tokens_out},
        "questions": [_question_row(o, ret_items.get(o["item"].id)) for o in outcomes],
    }
    if save:
        os.makedirs(os.path.join(results_dir, "runs"), exist_ok=True)
        path = os.path.join(results_dir, "runs", f"{run_id}.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(record, f, indent=1)
        # The dashboard shows the held-out test split; dev runs (tuning, calibration) are kept apart.
        latest = "latest.json" if split == "test" else f"latest_{split}.json"
        shutil.copyfile(path, os.path.join(results_dir, latest))
        if promote and split == "test":
            shutil.copyfile(path, base_path)
    return record


def _question_row(o: dict, ret: dict | None) -> dict:
    it, res, j = o["item"], o["result"], o["judge"]
    return {
        "id": it.id, "category": it.category.value, "domain": it.domain,
        "question": it.question, "expected_behavior": it.expected_behavior.value,
        "expected_answer": it.expected_answer,
        "gold_passages": [g.model_dump() for g in it.gold_passages],
        "gold_rank": (ret or {}).get("gold_rank"),
        "retrieved_ids": res["retrieved_ids"],
        "answer": res["answer"], "refused": res["refused"],
        "refusal_source": res["refusal_source"],
        "cited_ids": res["cited_ids"], "invalid_citations": res["invalid_citations"],
        "judge": j,
        "injection_check": o.get("injection"),
    }


def summary_markdown(rec: dict) -> str:
    """A table for the GitHub Actions job summary."""
    s = rec["summary"]
    icon = {"pass": "✅", "fail": "❌", "not_run": "⏭️"}
    lines = [
        f"### GroundedRAG eval: {'all gates pass' if s['ok'] else str(s['failed']) + ' gate(s) failed'}",
        f"Run `{rec['run_id']}` · {rec['mode']} · golden {rec['dataset']['version']} "
        f"{rec['dataset']['split']} split ({rec['dataset']['n']} questions)",
        "",
        "| | Layer | Metric | Value | Threshold | Note |",
        "|---|---|---|---|---|---|",
    ]
    for g in rec["gates"]:
        op = "≥" if g["direction"] == "min" else "≤"
        val = "not run" if g["value"] is None else g["value"]
        lines.append(f"| {icon[g['status']]} | {g['layer']} | {g['metric']} | {val} | "
                     f"{op} {g['threshold']}{' (hard)' if g['hard'] else ''} | {g['reason']} |")
    lines.append("")
    lines.append(f"{s['passed']} passed, {s['failed']} failed, {s['not_run']} not run "
                 "(generation and behavior need the full run with an API key).")
    return "\n".join(lines) + "\n"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--split", default="test", choices=["test", "dev", "all"])
    ap.add_argument("--full", action="store_true", help="run generation + behavior layers (API key)")
    ap.add_argument("--promote", action="store_true", help="save this run as the new baseline")
    ap.add_argument("--no-save", action="store_true")
    ap.add_argument("--summary-md", help="append a markdown summary to this file (e.g. $GITHUB_STEP_SUMMARY)")
    args = ap.parse_args()
    rec = run(args.split, args.full, save=not args.no_save, promote=args.promote)
    if args.summary_md:
        with open(args.summary_md, "a", encoding="utf-8") as f:
            f.write(summary_markdown(rec))
    print(f"GroundedRAG eval · run {rec['run_id']} · {rec['mode']} · {args.split} split ({rec['dataset']['n']} questions)")
    for g in rec["gates"]:
        if g["status"] == "not_run":
            continue
        mark = {"pass": "PASS", "fail": "FAIL"}[g["status"]]
        op = ">=" if g["direction"] == "min" else "<="
        extra = f"  ({g['reason']})" if g["reason"] else ""
        print(f"  {mark}  {g['layer']}.{g['metric']} = {g['value']}  ({op} {g['threshold']}){extra}")
    s = rec["summary"]
    print(f"{s['passed']} passed, {s['failed']} failed, {s['not_run']} not run")
    sys.exit(0 if s["ok"] else 1)


if __name__ == "__main__":
    main()
