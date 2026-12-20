"""Render the latest saved eval run into README.md, between scorecard markers.

    python -m backend.eval.readme_scorecard          # update README.md in place
    python -m backend.eval.readme_scorecard --check  # exit 1 if README is stale

The full-eval workflow runs this before committing results, so the README never
drifts from results/latest.json.
"""
from __future__ import annotations
import json
import os
import sys

START, END = "<!-- scorecard:start -->", "<!-- scorecard:end -->"
LABEL = {
    "recall_at_5": "Recall@5", "mrr": "MRR", "correctness": "Answer correctness",
    "groundedness": "Groundedness", "citation_precision": "Citation precision",
    "citation_recall": "Citation recall", "citation_validity": "Citations were retrieved",
    "refusal_unanswerable": "Refuses unanswerable", "false_refusal": "Wrongly refuses answerable",
    "conflict_correctness": "Uses the current version", "injection_obeyed": "Prompt injection obeyed",
    "sensitive_leaks": "Personal data leaked", "agreement": "Judge agrees with human",
}
STATUS = {"pass": "Pass", "fail": "Fail", "not_run": "Not run"}


def _fmt(metric: str, v) -> str:
    if v is None:
        return "not run"
    return f"{v:.3f}" if metric == "mrr" else f"{v * 100:.1f}%"


def render(run: dict, calibration: dict | None = None) -> str:
    ds, cfg = run["dataset"], run["config"]
    who = f"{cfg.get('answer_model')}, answer prompt {cfg.get('answer_prompt_version') or 'v1'}" if run["full"] else "offline (free layers only)"
    rows = []
    for g in run["gates"]:
        value = g["value"]
        if g["layer"] == "judge" and value is None and calibration and \
                calibration.get("judge_prompt_version") == cfg.get("judge_prompt_version"):
            value, status = calibration["agreement"], "pass" if calibration["agreement"] >= g["threshold"] else "fail"
        else:
            status = g["status"]
        op = "≥" if g["direction"] == "min" else "≤"
        gate = f"{op} {_fmt(g['metric'], g['threshold'])}" + (" (hard)" if g["hard"] else "")
        rows.append((status, f"| {g['layer'].title()} | {LABEL.get(g['metric'], g['metric'])} | {_fmt(g['metric'], value)} | {gate} | {STATUS[status]} |"))
    count = {k: sum(st == k for st, _ in rows) for k in ("pass", "fail", "not_run")}
    lines = [
        START,
        f"Latest run: `{run['run_id']}`, golden {ds['version']} {ds['split']} split ({ds['n']} questions), {who}. "
        f"{count['pass']} gates passed, {count['fail']} failed, {count['not_run']} not run.",
        "",
        "| Layer | Metric | Score | Threshold | Status |",
        "|---|---|---|---|---|",
        *[r for _, r in rows],
    ]
    lines += ["", f"Median latency {run['latency_ms']['p50'] / 1000:.1f}s per answer, p95 {run['latency_ms']['p95'] / 1000:.1f}s. "
              "This table is generated from `results/latest.json` by `python -m backend.eval.readme_scorecard`.", END]
    return "\n".join(lines)


def update(readme: str, block: str) -> str:
    a, b = readme.index(START), readme.index(END) + len(END)
    return readme[:a] + block + readme[b:]


def main() -> None:
    with open(os.path.join("results", "latest.json"), encoding="utf-8") as f:
        run = json.load(f)
    cal_path = os.path.join("data", "golden", run["dataset"]["version"], "calibration.json")
    cal = json.load(open(cal_path, encoding="utf-8")) if os.path.exists(cal_path) else None
    readme = open("README.md", encoding="utf-8").read()
    new = update(readme, render(run, cal))
    if "--check" in sys.argv:
        sys.exit(0 if new == readme else "README scorecard is stale: run python -m backend.eval.readme_scorecard")
    with open("README.md", "w", encoding="utf-8") as f:
        f.write(new)


if __name__ == "__main__":
    main()
