"""Human review workflow for the golden dataset.

    python -m backend.eval.review sheet   # checks + splits, writes review_sheet.csv
    python -m backend.eval.review apply   # reads your decisions, writes dataset.jsonl

The sheet lists only the items worth a human's time: everything Claude flagged as ambiguous,
plus a random sample of the rest (a spot check on the unflagged items). Fill the `decision`
column with approve or reject, and optionally `corrected_answer`. Unlisted items that passed
the automated checks are approved as drafted.
"""
from __future__ import annotations

import csv
import os
import random
import sys

from .dataset import assign_splits, check, load, load_docs, save

V1 = os.path.join("data", "golden", "v1")
DRAFT = os.path.join(V1, "draft.jsonl")
SHEET = os.path.join(V1, "review_sheet.csv")
FINAL = os.path.join(V1, "dataset.jsonl")
CORPUS = os.path.join("data", "corpus")
SPOT_CHECK = 20

COLUMNS = ["id", "why_review", "category", "expected_behavior", "question", "expected_answer",
           "gold_quotes", "decision", "corrected_answer", "comment"]


def _checked_draft():
    items = load(DRAFT)
    problems = check(items, load_docs(CORPUS))
    if problems:
        sys.exit("Automated checks failed:\n  " + "\n  ".join(problems))
    assign_splits(items)
    return items


def make_sheet(seed: int = 11) -> None:
    items = _checked_draft()
    save(items, DRAFT)  # persist the split assignment
    flagged = [it for it in items if it.review_flag]
    rest = [it for it in items if not it.review_flag]
    sample = random.Random(seed).sample(rest, min(SPOT_CHECK, len(rest)))
    rows = [(it, it.review_flag) for it in flagged] + [(it, "Random spot check") for it in sample]
    with open(SHEET, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        for it, why in rows:
            w.writerow({
                "id": it.id, "why_review": why, "category": it.category.value,
                "expected_behavior": it.expected_behavior.value, "question": it.question,
                "expected_answer": it.expected_answer,
                "gold_quotes": " | ".join(f"[{g.doc_id}] {g.quote}" for g in it.gold_passages),
                "decision": "", "corrected_answer": "", "comment": "",
            })
    print(f"{len(items)} items passed checks. Review sheet: {SHEET} "
          f"({len(flagged)} flagged + {len(sample)} spot checks)")


def apply_sheet() -> None:
    items = _checked_draft()
    with open(SHEET, newline="", encoding="utf-8") as f:
        decisions = {r["id"]: r for r in csv.DictReader(f)}
    missing = [i for i, r in decisions.items() if r["decision"].strip().lower() not in ("approve", "reject")]
    if missing:
        sys.exit(f"Every row needs decision = approve or reject. Missing: {', '.join(missing)}")
    kept = []
    for it in items:
        r = decisions.get(it.id)
        if r is None:
            it.review_status = "approved_unsampled"
        elif r["decision"].strip().lower() == "reject":
            continue
        elif r["corrected_answer"].strip():
            it.expected_answer = r["corrected_answer"].strip()
            it.review_status, it.source = "edited", "claude+human"
        else:
            it.review_status = "approved"
        if r is not None and r["comment"].strip():
            it.notes = (it.notes + " " + r["comment"].strip()).strip()
        it.review_flag = None
        kept.append(it)
    save(kept, FINAL)
    print(f"Wrote {len(kept)} items to {FINAL} ({len(items) - len(kept)} rejected)")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    {"sheet": make_sheet, "apply": apply_sheet}.get(cmd, lambda: sys.exit(__doc__))()
