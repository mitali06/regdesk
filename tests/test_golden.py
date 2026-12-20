"""Golden dataset v1: the draft must always pass the automated checks."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.eval.dataset import Category, MAX_QUOTE_CHARS, assign_splits, check, load, load_docs
from backend.retrieval import load_corpus

DRAFT = "data/golden/v1/draft.jsonl"


def test_draft_passes_automated_checks():
    assert check(load(DRAFT), load_docs("data/corpus")) == []


def test_every_category_is_represented():
    cats = {it.category for it in load(DRAFT)}
    assert cats == set(Category)


def test_every_gold_quote_fits_inside_a_chunk():
    """Quotes <= the chunk overlap always land whole in at least one chunk."""
    chunks = load_corpus("data/corpus")
    norm = lambda s: " ".join(s.split()).lower()
    for it in load(DRAFT):
        for gp in it.gold_passages:
            assert len(gp.quote) <= MAX_QUOTE_CHARS
            assert any(c.doc_id.startswith(gp.doc_id + "#") and norm(gp.quote) in norm(c.text)
                       for c in chunks), (it.id, gp.quote)


def test_splits_are_stratified_and_stable():
    a, b = load(DRAFT), load(DRAFT)
    assign_splits(a)
    assign_splits(b)
    assert [x.split for x in a] == [x.split for x in b]
    for cat in Category:
        group = [x for x in a if x.category == cat]
        n_test = sum(x.split.value == "test" for x in group)
        assert abs(n_test - (len(group) - n_test)) <= 1


def test_check_catches_a_bad_quote():
    items = load(DRAFT)[:1]
    items[0].gold_passages[0].quote = "this sentence is not in any document"
    assert check(items, load_docs("data/corpus"))
