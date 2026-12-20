"""Layer 1: did retrieval find the passage that proves the answer?

Gold passages are quotes. A chunk is a gold chunk for an item when it contains one of the
item's quotes (whitespace-normalized), so these metrics survive any re-chunking.
"""
from __future__ import annotations

from ..retrieval import Chunk, HybridRetriever
from .dataset import Item

KS = (1, 3, 5)
POOL = 10  # depth used for MRR


def _norm(s: str) -> str:
    return " ".join(s.split()).lower()


def gold_chunk_ids(item: Item, chunks: list[Chunk]) -> list[set[str]]:
    """For each gold passage, the ids of the chunks that contain it."""
    out = []
    for gp in item.gold_passages:
        q = _norm(gp.quote)
        out.append({c.doc_id for c in chunks
                    if c.doc_id.startswith(gp.doc_id + "#") and q in _norm(c.text)})
    return out


def first_gold_rank(ranked: list[str], gold: list[set[str]]) -> int | None:
    every = set().union(*gold) if gold else set()
    for i, cid in enumerate(ranked, start=1):
        if cid in every:
            return i
    return None


def score_item(item: Item, retriever: HybridRetriever, hybrid: bool = True) -> dict:
    gold = gold_chunk_ids(item, retriever.chunks)
    ranked = [s.chunk.doc_id for s in retriever.search(item.question, k=POOL, hybrid=hybrid)]
    rank = first_gold_rank(ranked, gold)
    top5 = set(ranked[:5])
    return {
        "gold_rank": rank,
        "all_passages_in_top5": all(g & top5 for g in gold),
        "ranked": ranked,
    }


def evaluate(items: list[Item], retriever: HybridRetriever) -> tuple[dict, dict[str, dict]]:
    """Return (layer metrics, per-item details for the hybrid retriever)."""
    scored = [it for it in items if it.expected_behavior.value == "answer" and it.gold_passages]
    per_item: dict[str, dict] = {}
    table = {}
    for hybrid in (True, False):
        ranks, coverage = [], []
        for it in scored:
            r = score_item(it, retriever, hybrid=hybrid)
            ranks.append(r["gold_rank"])
            coverage.append(r["all_passages_in_top5"])
            if hybrid:
                per_item[it.id] = r
        n = len(ranks) or 1
        table["hybrid" if hybrid else "semantic_only"] = {
            **{f"recall_at_{k}": round(sum(1 for r in ranks if r and r <= k) / n, 3) for k in KS},
            "mrr": round(sum(1 / r for r in ranks if r) / n, 3),
            "full_coverage_at_5": round(sum(coverage) / n, 3),
        }
    h, d = table["hybrid"], table["semantic_only"]
    metrics = {
        "n": len(scored),
        "recall_at_5": h["recall_at_5"],
        "mrr": h["mrr"],
        "full_coverage_at_5": h["full_coverage_at_5"],
        "hybrid_gain_recall_at_5": round(h["recall_at_5"] - d["recall_at_5"], 3),
        "by_method": table,
    }
    return metrics, per_item
