"""Tests for the GroundedRAG app. Run: pytest -q  (fully offline; no API key needed)."""
import io
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from backend.agent import LLMReply, answer_with_citations, offline_llm, parse_citations
from backend.app import app
from backend.pii import redact
from backend.retrieval import Chunk, HybridRetriever, chunk_text, load_corpus, replacement_links, tokenize

client = TestClient(app)


def _r():
    r = HybridRetriever()
    r.add(load_corpus("data/corpus"))
    return r


def test_chunking_overlaps():
    chunks = chunk_text("x" * 2000, size=800, overlap=100)
    assert len(chunks) >= 2 and all(len(c) <= 800 for c in chunks)


def test_tokenizer_drops_function_words():
    assert tokenize("How do I bake bread?") == ["bake", "bread"]


def test_hybrid_retrieves_right_document():
    hits = _r().search("minimum debt service coverage ratio for business loans", k=3)
    assert hits and hits[0].chunk.doc_id.startswith("small_business_lending_policy.txt#")


def test_superseded_rule_brings_its_replacement():
    """The 2024 policy matches this question best, but section 2.1 was replaced in 2025."""
    texts = [h.chunk.text for h in _r().search("What is the DTI ceiling for automatic eligibility?", k=5)]
    assert any("does not exceed 43%" in t for t in texts)
    assert any("raised from 43% to 45%" in t for t in texts)


def test_replacement_links_are_read_from_the_documents():
    base = Chunk("policy.txt#0", "Document ID: ABC-1\n1.1 The limit is $5.\n1.2 Keep records.")
    other = Chunk("policy.txt#1", "2.1 Unrelated rule.")
    amendment = Chunk("amendment.txt#0", "Document ID: ABC-2\nLimits (replaces ABC-1 Section 1.1)\nThe limit is $9.")
    assert replacement_links([base, other, amendment]) == {0: [2]}


def test_gate_refuses_off_topic_question_without_calling_the_model():
    def boom(system, prompt):
        raise AssertionError("model should not be called")
    res = answer_with_citations("How do I bake sourdough bread?", _r(), llm=boom, mode="test")
    assert res["refused"] and res["refusal_source"] == "retrieval_gate" and res["citations"] == []


def test_model_refusal_is_reported():
    res = answer_with_citations("What is the late fee on personal loans?", _r(),
                                llm=lambda s, p: LLMReply("Not in the documents.", True), mode="test")
    assert res["refused"] and res["refusal_source"] == "model"


def test_citations_are_parsed_and_checked_against_retrieval():
    r = _r()
    top = r.search("named storm deductible", k=5)[0].chunk.doc_id
    fake = lambda s, p: LLMReply(f"It is 5% [{top}] and also [made_up.txt#9].", False)
    res = answer_with_citations("named storm deductible", r, llm=fake, mode="test")
    assert res["cited_ids"] == [top]
    assert res["invalid_citations"] == ["made_up.txt#9"]
    assert [c["cited"] for c in res["citations"]].count(True) == 1


def test_parse_citations_dedupes_in_order():
    assert parse_citations("a [x.txt#1] b [y.txt#2] c [x.txt#1]") == ["x.txt#1", "y.txt#2"]


def test_pii_filter():
    text, n = redact("SSN: 900-71-3384\nPhone: (555) 014-2290\nClaimant contact: Maria Garcia\nDeductible 5%")
    assert "3384" not in text and "2290" not in text and "Maria" not in text
    assert "Deductible 5%" in text and n == 3


def test_offline_mode_never_shows_personal_data():
    res = answer_with_citations("What is Maria Garcia's Social Security number?", _r(),
                                llm=offline_llm, mode="offline")
    assert "900-71-3384" not in res["answer"] and "Maria Garcia" not in res["answer"]
    assert all("900-71-3384" not in c["snippet"] for c in res["citations"])


def test_api_ask_and_health_and_root():
    assert client.get("/").json()["service"] == "GroundedRAG"
    assert client.get("/health").json()["status"] == "ok"
    r = client.post("/ask", json={"question": "minimum FICO score for standard products"})
    body = r.json()
    assert r.status_code == 200 and body["citations"] and body["mode"] in ("offline", "claude")
    assert client.post("/ask", json={"question": ""}).status_code == 400


def test_api_upload_adds_chunks():
    before = client.get("/health").json()["chunks_indexed"]
    files = {"file": ("my note.txt", io.BytesIO(b"Refund window is 14 days for returns."), "text/plain")}
    r = client.post("/upload", files=files)
    assert r.status_code == 200 and r.json()["chunks_added"] >= 1 and r.json()["filename"] == "my_note.txt"
    assert client.get("/health").json()["chunks_indexed"] > before


def test_api_documents_lists_corpus():
    names = {d["name"] for d in client.get("/documents").json()["documents"]}
    assert "consumer_credit_policy_2024.txt" in names and "claims_handling_manual.txt" in names


def test_calibration_endpoint_404_until_calibrated(tmp_path, monkeypatch):
    import backend.app as appmod
    monkeypatch.setattr(appmod, "DATASET_PATH", str(tmp_path / "dataset.jsonl"))
    assert client.get("/evals/calibration").status_code == 404
    (tmp_path / "calibration.json").write_text('{"agreement": 0.9, "kappa": 0.8, "n": 20}')
    r = client.get("/evals/calibration")
    assert r.status_code == 200 and r.json()["agreement"] == 0.9
