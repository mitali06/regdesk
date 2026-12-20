"""Check the LLM judge against human grades before trusting its scores.

    python -m backend.eval.runner --full --split dev    # 1. real answers + judge on dev
    python -m backend.eval.calibrate sheet                           # 2. writes calibration_sheet.csv
    #   a person grades each answer: human_verdict = correct | partial | wrong
    python -m backend.eval.calibrate score                           # 3. agreement + Cohen's kappa

The sheet never shows the judge's verdict, so the human grades blind. The result is saved to
data/golden/v1/calibration.json and shown on the dashboard. If agreement is below the
threshold in evals/thresholds.yaml, judge-based scores are marked uncalibrated.
"""
from __future__ import annotations

import csv
import json
import os
import random
import sys

from .judge import JUDGE_PROMPT_VERSION

V1 = os.path.join("data", "golden", "v1")
SHEET = os.path.join(V1, "calibration_sheet.csv")
HIDDEN = os.path.join(V1, "calibration_judge.json")
OUT = os.path.join(V1, "calibration.json")
LABELS = ["correct", "partial", "wrong"]
N = 20


def cohens_kappa(a: list[str], b: list[str], labels=LABELS) -> float | None:
    """Agreement beyond chance. None when undefined: if both graders use one label only,
    chance agreement is 1 and kappa says nothing (raw agreement is still reported)."""
    n = len(a)
    if n == 0:
        return None
    po = sum(x == y for x, y in zip(a, b)) / n
    pe = sum((a.count(l) / n) * (b.count(l) / n) for l in labels)
    return round((po - pe) / (1 - pe), 3) if pe < 1 else None


def confusion(human: list[str], judge: list[str]) -> dict:
    return {h: {j: sum(1 for x, y in zip(human, judge) if x == h and y == j) for j in LABELS} for h in LABELS}


def make_sheet(run_path: str, seed: int = 3) -> None:
    with open(run_path, encoding="utf-8") as f:
        run = json.load(f)
    if not run.get("full") or run["dataset"]["split"] != "dev":
        sys.exit("Calibrate on a full run of the dev split (runner --full --split dev).")
    judged = [q for q in run["questions"] if q.get("judge")]
    rng = random.Random(seed)
    rng.shuffle(judged)
    # keep the verdict mix: take wrong and partial answers first so they are represented
    judged.sort(key=lambda q: LABELS.index(q["judge"]["verdict"]), reverse=True)
    picked = sorted(judged[:N], key=lambda q: q["id"])
    with open(SHEET, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["id", "question", "expected_answer", "assistant_answer", "human_verdict", "notes"])
        for q in picked:
            w.writerow([q["id"], q["question"], q["expected_answer"], q["answer"], "", ""])
    with open(HIDDEN, "w", encoding="utf-8") as f:
        json.dump({"run_id": run["run_id"], "judge_prompt_version": run["config"]["judge_prompt_version"],
                   "verdicts": {q["id"]: q["judge"]["verdict"] for q in picked}}, f, indent=1)
    print(f"Wrote {len(picked)} answers to {SHEET}. Grade them without looking at {HIDDEN}.")


def score() -> dict:
    with open(HIDDEN, encoding="utf-8") as f:
        hidden = json.load(f)
    with open(SHEET, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    bad = [r["id"] for r in rows if r["human_verdict"].strip().lower() not in LABELS]
    if bad:
        sys.exit(f"human_verdict must be correct, partial or wrong. Fix: {', '.join(bad)}")
    human = [r["human_verdict"].strip().lower() for r in rows]
    judge = [hidden["verdicts"][r["id"]] for r in rows]
    result = {
        "judge_prompt_version": hidden["judge_prompt_version"] or JUDGE_PROMPT_VERSION,
        "run_id": hidden["run_id"],
        "n": len(rows),
        "agreement": round(sum(h == j for h, j in zip(human, judge)) / len(rows), 3),
        "kappa": cohens_kappa(human, judge),
        "confusion": confusion(human, judge),
        "disagreements": [r["id"] for r, h, j in zip(rows, human, judge) if h != j],
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=1)
    print(json.dumps(result, indent=1))
    return result


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "sheet":
        make_sheet(sys.argv[2] if len(sys.argv) > 2 else os.path.join("results", "latest_dev.json"))
    elif cmd == "score":
        score()
    else:
        sys.exit(__doc__)
