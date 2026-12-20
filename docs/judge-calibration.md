# Judge calibration

GroundedRAG uses an LLM judge (Claude, with a versioned prompt in `backend/eval/judge.py`) to grade answer
correctness and groundedness. A judge is only useful if its grades match what a careful person would
decide, so that agreement is measured and shown on the dashboard.

## Procedure

1. Run the full evaluation on the dev split: `python -m backend.eval.runner --full --split dev`.
2. Build a grading sheet of 20 judged answers with `python -m backend.eval.calibrate sheet`. The judge's
   verdicts are written to `data/golden/v1/calibration_judge.json`, which the grader does not open.
3. The grader marks each row as `correct`, `partial` or `wrong` in the `human_verdict` column, comparing
   the answer with the expected answer and the source documents.
4. Run `python -m backend.eval.calibrate score`. This writes `data/golden/v1/calibration.json`, which
   contains the agreement rate, Cohen's kappa, the confusion matrix and any disagreements. The dashboard
   and the `judge.agreement` gate both read this file.
5. If agreement is below 85%, revise the judge prompt, increase `JUDGE_PROMPT_VERSION`, and repeat. A
   calibration result only applies to the prompt version it was measured on.

## How the v1 grades were produced

The source documents are synthetic and stored in this repository. For v1, the human grades were produced
in two steps.

1. A separate Claude pass checked each of the 20 answers against the source documents and recorded a
   reason and a supporting quote for every row. This pass did not have access to the judge's verdicts;
   `calibration_judge.json` was not opened until scoring.
2. Mitali Kasurde reviewed every row, with the option to change any grade, and confirmed all 20.

## Caveats

This is weaker evidence than a fully independent human grade. The pre-fill and the judge are both Claude
and may share blind spots, and a reviewer checking a pre-filled sheet can be influenced by it. The v1
agreement figure should be read as an upper bound. For v2, a person will grade blind, without seeing the
pre-fill.

All 20 answers sampled in v1 were graded correct. The sample therefore shows that the judge does not
penalize good answers, but not that it catches bad ones. Cohen's kappa cannot be computed when every grade
has the same label, which is why the dashboard reports it as unavailable. The v2 sample should include more
answers that the judge marked partial or wrong.
