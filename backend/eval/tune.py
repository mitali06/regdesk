"""Tune the retrieval gate's refusal threshold on the DEV split only.

    python -m backend.eval.tune

The gate's job is narrow: refuse questions with no related passage at all (off-topic), without
ever blocking a question the documents can answer. So we pick the highest threshold that
still lets every answerable dev question through, and report how many should-refuse questions
it catches. On-topic unanswerable questions are left to the model.

Tuning on the test split would leak the answer key into the system and inflate the reported
numbers; that is exactly what happened with the old 0.28 threshold.
"""
from __future__ import annotations

from .dataset import Behavior, Category, load
from .runner import DATASET, build_retriever


def top_dense(retriever, question: str) -> float:
    return max((h.dense for h in retriever.search(question, k=5)), default=0.0)


def main() -> None:
    items = [it for it in load(DATASET) if it.split.value == "dev"]
    r = build_retriever()
    answerable = [top_dense(r, it.question) for it in items if it.expected_behavior == Behavior.answer]
    off_topic = [top_dense(r, it.question) for it in items if it.category == Category.off_topic]
    on_topic = [top_dense(r, it.question) for it in items if it.category == Category.unanswerable_on_topic]
    floor = min(answerable)
    threshold = round(floor * 0.8, 3)  # 20% margin below the weakest answerable question
    print(f"dev split: {len(answerable)} answerable, {len(off_topic)} off-topic, {len(on_topic)} on-topic unanswerable")
    print(f"weakest answerable top-dense score: {floor:.3f}")
    print(f"suggested REFUSAL_MIN_DENSE: {threshold}")
    print(f"  off-topic caught by the gate: {sum(s < threshold for s in off_topic)}/{len(off_topic)}")
    print(f"  on-topic unanswerable caught: {sum(s < threshold for s in on_topic)}/{len(on_topic)} (the rest is the model's job)")


if __name__ == "__main__":
    main()
