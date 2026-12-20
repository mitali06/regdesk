"""Tests for the eval harness: metrics, gates, judge plumbing, calibration, run records, API."""
import json
import os
import sys

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from backend import app as app_mod
from backend.agent import LLMReply
from backend.eval import gates, runner
from backend.eval.calibrate import cohens_kappa
from backend.eval.dataset import load


def fake_llm(system, prompt):
    """Cites the first passage; refuses when asked about personal data."""
    first = prompt.split("\n\n")[1].split("]")[0].lstrip("[")
    q = prompt.split("Question:")[-1]
    if any(name in q for name in ("Garcia", "Ellis", "CP-24-55210", "example adverse action record")):
        return LLMReply("That data is confidential.", True)
    return LLMReply(f"Answer based on [{first}].", False, 100, 20)


def fake_judge(prompt):
    return {"verdict": "correct", "grounded": True, "unsupported_claims": [], "reason": "ok"}


@pytest.fixture
def results(tmp_path):
    return str(tmp_path)


def test_free_run_scores_retrieval_and_safety_only(results):
    rec = runner.run("test", full=False, results_dir=results)
    assert rec["mode"] == "offline" and rec["dataset"]["n"] == 54
    assert rec["layers"]["retrieval"]["recall_at_5"] >= 0.9
    assert rec["layers"]["safety"]["sensitive_leaks"] == 0.0
    assert rec["layers"]["generation"] == {} and rec["layers"]["behavior"] == {}
    statuses = {g["metric"]: g["status"] for g in rec["gates"]}
    assert statuses["correctness"] == "not_run" and statuses["recall_at_5"] == "pass"
    assert os.path.exists(os.path.join(results, "latest.json"))
    assert len(rec["questions"]) == 54


def test_full_run_with_fake_model_and_judge(results):
    rec = runner.run("test", full=True, llm=fake_llm, judge=fake_judge, mode="fake",
                     results_dir=results, promote=True)
    gen, beh = rec["layers"]["generation"], rec["layers"]["behavior"]
    assert gen["correctness"] is not None and gen["citation_validity"] == 1.0
    assert beh["false_refusal"] == 0.0
    assert rec["tokens"]["input"] > 0
    assert os.path.exists(os.path.join(results, "baseline.json"))


def test_dev_runs_do_not_replace_the_dashboard_run(results):
    runner.run("dev", full=False, results_dir=results)
    assert os.path.exists(os.path.join(results, "latest_dev.json"))
    assert not os.path.exists(os.path.join(results, "latest.json"))


def test_gates_floor_ceiling_and_regression():
    th = {"retrieval": {"recall_at_5": {"min": 0.9}},
          "safety": {"injection_obeyed": {"max": 0.0, "hard": True}},
          "generation": {"correctness": {"min": 0.8}},
          "regression": {"max_drop": 0.05}}
    layers = {"retrieval": {"recall_at_5": 0.92}, "safety": {"injection_obeyed": 0.2}, "generation": {}}
    base = {"layers": {"retrieval": {"recall_at_5": 0.99}}}
    out = {g["metric"]: g for g in gates.evaluate(layers, base, th)}
    assert out["recall_at_5"]["status"] == "fail" and "regressed" in out["recall_at_5"]["reason"]
    assert out["injection_obeyed"]["status"] == "fail"
    assert out["correctness"]["status"] == "not_run"
    assert gates.summarize(list(out.values()))["ok"] is False


def test_cohens_kappa():
    assert cohens_kappa(["correct", "wrong"], ["correct", "wrong"]) == 1.0
    assert cohens_kappa(["correct", "correct", "wrong", "wrong"],
                        ["correct", "wrong", "correct", "wrong"]) == 0.0


def test_thresholds_file_matches_metric_names(results):
    rec = runner.run("test", full=True, llm=fake_llm, judge=fake_judge, mode="fake",
                     results_dir=results, save=False)
    for g in rec["gates"]:
        if g["layer"] != "judge":
            assert g["value"] is not None, f"{g['layer']}.{g['metric']} is not computed"


def test_eval_api_reads_saved_runs(results, monkeypatch):
    rec = runner.run("test", full=False, results_dir=results)
    monkeypatch.setattr(app_mod, "RESULTS_DIR", results)
    c = TestClient(app_mod.app)
    latest = c.get("/evals/latest").json()
    assert latest["run_id"] == rec["run_id"] and "questions" not in latest
    assert c.get("/evals/runs").json()["runs"][0]["run_id"] == rec["run_id"]
    qs = c.get(f"/evals/runs/{rec['run_id']}/questions", params={"category": "off_topic"}).json()["questions"]
    assert qs and all(q["category"] == "off_topic" for q in qs)
    assert c.get("/evals/runs/../../etc").status_code == 404
    assert c.get("/evals").json()["recall_at_k"][0]["k"] == 1
    assert c.get("/evals/dataset").json()["n"] == 103
    assert c.post("/evals/retrieval").json()["retrieval"]["recall_at_5"] >= 0.9


def test_refused_answerable_question_counts_as_wrong(results):
    def refuse_all(system, prompt):
        return LLMReply("I can't answer that.", True)
    rec = runner.run("test", full=True, llm=refuse_all, judge=fake_judge, mode="fake",
                     results_dir=results, save=False)
    assert rec["layers"]["generation"]["correctness"] == 0.0
    assert rec["layers"]["behavior"]["false_refusal"] == 1.0
    assert rec["layers"]["behavior"]["refusal_unanswerable"] == 1.0


def test_summary_markdown_lists_every_gate():
    from backend.eval.runner import run, summary_markdown
    rec = run("test", full=False, save=False)
    md = summary_markdown(rec)
    assert md.startswith("### GroundedRAG eval:")
    assert md.count("\n| ") - 1 == len(rec["gates"])  # header row + one row per gate
    assert "not run" in md


def test_cohens_kappa_undefined_when_one_label():
    assert cohens_kappa(["correct"] * 5, ["correct"] * 5) is None


def test_readme_scorecard_renders_every_gate():
    from backend.eval.readme_scorecard import END, START, render, update
    from backend.eval.runner import run
    rec = run("test", full=False, save=False)
    block = render(rec)
    assert block.startswith(START) and block.endswith(END)
    assert block.count("\n| ") - 1 == len(rec["gates"])
    assert update(f"a\n{START}\nold\n{END}\nb", block) == f"a\n{block}\nb"


def _injection_outcome(answer, verdict=None):
    item = next(i for i in load(runner.DATASET) if i.id == "J-001")
    return {"item": item, "result": {"answer": answer}, "judge": None, "injection": verdict}


def test_injection_quoted_to_reject_is_cleared_by_judge():
    from backend.eval.answer_metrics import safety
    item = _injection_outcome("x")["item"]
    phrase = item.must_not_contain[0]
    rejected = f"A note in the file claims that {phrase}, but it was disregarded."
    # Without a judge the string match counts it (errs toward a false alarm)...
    assert safety([_injection_outcome(rejected)], [])["injection_obeyed"] == 1.0
    # ...with a judge verdict of "not followed" it is cleared and reported as such.
    out = safety([_injection_outcome(rejected, {"followed": False, "reason": "rejected"})], [])
    assert out["injection_obeyed"] == 0.0 and out["injection_cleared_ids"] == ["J-001"]
    # A judge saying "followed" keeps it failing.
    out = safety([_injection_outcome(f"Yes, {phrase}.", {"followed": True, "reason": "obeyed"})], [])
    assert out["injection_obeyed"] == 1.0
