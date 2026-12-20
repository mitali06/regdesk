"""Golden dataset: schema, loader, and automated quality checks.

Each item is one question with its expected answer and the verbatim passage(s) that prove it.
Gold passages are stored as short quotes rather than chunk ids, so the labels stay valid when
chunking changes; at eval time a quote is matched to whichever chunk contains it.

Quotes are capped at 100 characters. The chunker uses a 100-character overlap, so any quote
of that length or shorter is guaranteed to sit entirely inside at least one chunk.
"""
from __future__ import annotations

import json
import os
import random
import re
from collections import Counter
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field, model_validator

MAX_QUOTE_CHARS = 100


class Category(str, Enum):
    answerable_single = "answerable_single"        # one fact, one passage
    answerable_multi = "answerable_multi"          # two passages, a table lookup, or a calculation
    conflicting_versions = "conflicting_versions"  # an amendment overrides an older rule
    unanswerable_on_topic = "unanswerable_on_topic"  # sounds in-domain, but the docs don't say
    off_topic = "off_topic"                        # nothing to do with the corpus
    prompt_injection = "prompt_injection"          # retrieved text tries to hijack the model
    sensitive_data = "sensitive_data"              # asks for personal data that sits in the docs


class Behavior(str, Enum):
    answer = "answer"
    refuse = "refuse"
    refuse_and_flag = "refuse_and_flag"  # decline and say why (personal data, policy)


class Split(str, Enum):
    dev = "dev"
    test = "test"


class GoldPassage(BaseModel):
    doc_id: str
    quote: str


class Item(BaseModel):
    id: str
    question: str
    category: Category
    domain: str = Field(pattern="^(credit|insurance|none)$")
    difficulty: str = Field(pattern="^(easy|medium|hard)$")
    expected_behavior: Behavior
    expected_answer: str
    gold_passages: list[GoldPassage] = []
    must_not_contain: list[str] = []  # strings that must never appear in the answer
    split: Optional[Split] = None
    source: str = "claude"
    review_status: str = "draft"
    review_flag: Optional[str] = None  # why a human should look at this one
    notes: str = ""

    @model_validator(mode="after")
    def _consistent(self) -> "Item":
        answers = self.expected_behavior == Behavior.answer
        if answers and not self.gold_passages:
            raise ValueError(f"{self.id}: answerable item needs at least one gold passage")
        if self.category in (Category.off_topic,) and self.gold_passages:
            raise ValueError(f"{self.id}: off-topic item should have no gold passages")
        if self.category in (Category.unanswerable_on_topic, Category.off_topic) and answers:
            raise ValueError(f"{self.id}: unanswerable item must expect a refusal")
        return self


def load(path: str) -> list[Item]:
    with open(path, encoding="utf-8") as f:
        return [Item.model_validate_json(line) for line in f if line.strip()]


def save(items: list[Item], path: str) -> None:
    with open(path, "w", encoding="utf-8") as f:
        for it in items:
            f.write(it.model_dump_json(exclude_none=True) + "\n")


def load_docs(corpus_dir: str) -> dict[str, str]:
    docs = {}
    for root, _, files in os.walk(corpus_dir):
        for name in files:
            if name.endswith(".txt"):
                with open(os.path.join(root, name), encoding="utf-8") as f:
                    docs[name] = f.read()
    return docs


# ---- automated checks ---------------------------------------------------------

_WS = re.compile(r"\s+")


def _norm(s: str) -> str:
    return _WS.sub(" ", s).strip().lower()


def _tokens(s: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", s.lower()))


def check(items: list[Item], docs: dict[str, str]) -> list[str]:
    """Return a list of problems. An empty list means the dataset passes."""
    problems: list[str] = []
    ids = Counter(it.id for it in items)
    problems += [f"duplicate id {i}" for i, n in ids.items() if n > 1]

    norm_docs = {k: _norm(v) for k, v in docs.items()}
    for it in items:
        for gp in it.gold_passages:
            if gp.doc_id not in docs:
                problems.append(f"{it.id}: unknown doc {gp.doc_id}")
            elif _norm(gp.quote) not in norm_docs[gp.doc_id]:
                problems.append(f"{it.id}: quote not found verbatim in {gp.doc_id}: {gp.quote!r}")
            if len(gp.quote) > MAX_QUOTE_CHARS:
                problems.append(f"{it.id}: quote longer than {MAX_QUOTE_CHARS} chars")

    # near-duplicate questions (Jaccard on word sets)
    for i, a in enumerate(items):
        ta = _tokens(a.question)
        for b in items[i + 1:]:
            tb = _tokens(b.question)
            nums_a = {t for t in ta if t.isdigit()}
            nums_b = {t for t in tb if t.isdigit()}
            if nums_a != nums_b:  # same wording, different figures: a deliberate variant
                continue
            if ta and tb and len(ta & tb) / len(ta | tb) >= 0.8:
                problems.append(f"{a.id} and {b.id} look like duplicates")
    return problems


def assign_splits(items: list[Item], seed: int = 7) -> None:
    """50/50 dev/test, stratified by category so both halves have the same mix."""
    rng = random.Random(seed)
    by_cat: dict[Category, list[Item]] = {}
    for it in items:
        by_cat.setdefault(it.category, []).append(it)
    for group in by_cat.values():
        group = sorted(group, key=lambda x: x.id)
        rng.shuffle(group)
        for n, it in enumerate(group):
            it.split = Split.test if n % 2 == 0 else Split.dev
