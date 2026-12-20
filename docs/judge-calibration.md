# Judge calibration

RegDesk grades answer **correctness** and **groundedness** with an LLM judge (Claude, prompt version in
`backend/eval/judge.py`). An LLM judge is only useful if it agrees with people, so we measure that agreement
and show it on the dashboard ("Can we trust the judge?").

## Procedure

1. Run the full eval on the **dev** split: `python -m backend.eval.runner --full --split dev`.
2. Build a blind sheet of 20 judged answers: `python -m backend.eval.calibrate sheet`.
   The judge's verdicts go to `data/golden/v1/calibration_judge.json`, which the grader does not open.
3. A grader marks each row `correct`, `partial` or `wrong` in `human_verdict`, comparing the answer with the
   expected answer and the source documents.
4. Score: `python -m backend.eval.calibrate score`. This writes `data/golden/v1/calibration.json`
   (agreement, Cohen's kappa, confusion matrix, disagreements), which the dashboard and the `judge.agreement`
   gate read.
5. If agreement is below 85%, revise the judge prompt, bump `JUDGE_PROMPT_VERSION`, and repeat. A calibration
   only counts for the prompt version it was measured on.

## Calibration v1: how the human grades were produced

The source documents are synthetic and live in this repo, so for v1 the human grades were produced in two steps:

1. **Pre-fill by a separate Claude pass.** Each of the 20 answers was checked line by line against the source
   documents, with a reason and the supporting quote recorded per row. This pass did **not** see the judge's
   verdicts (`calibration_judge.json` was not opened until scoring).
2. **Human audit.** Mitali Kasurde reviewed every row and corrected any grade she disagreed with.

**Caveat.** This is weaker than a fully independent human grade: the pre-fill and the judge are both Claude,
so they may share blind spots, and a reviewer auditing a pre-filled sheet can anchor on it. Treat v1 agreement
as an upper bound. The plan for v2 is a blind grade by a person who does not see the pre-fill.

**Sample limitation.** In v1 all 20 sampled answers were graded correct. The sample therefore tests whether
the judge wrongly penalises good answers, but not whether it catches bad ones, and Cohen's kappa is not
meaningful when one grader uses a single label. v2 should oversample answers the judge marked partial or wrong.
