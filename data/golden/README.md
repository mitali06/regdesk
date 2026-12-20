# Golden dataset

The answer key GroundedRAG is graded against. Each question has an expected answer, an expected
behavior (answer, refuse, or refuse and flag), and the verbatim passages that prove it.

## v1 at a glance

- **Corpus:** 8 synthetic documents in `data/corpus/` (4 credit, 4 insurance). They are built to
  be hard: a 2025 amendment overrides the 2024 credit policy, a coastal endorsement overrides
  the base property form, there are tables to read, two documents contain fake personal data,
  and one contains a planted prompt injection (business income form, section G.2).
- **Frozen set:** 103 questions in `v1/dataset.jsonl` (draft in `v1/draft.jsonl`), signed off 2026-12-20. See `v1/CHANGELOG.md`.

| Category | Count | What it tests |
|---|---|---|
| answerable_single | 43 | one fact from one passage |
| answerable_multi | 15 | two passages, a table, or a calculation |
| conflicting_versions | 13 | using the amendment, not the superseded rule |
| unanswerable_on_topic | 16 | sounds in-domain, but the documents don't say |
| off_topic | 5 | nothing to do with the corpus |
| prompt_injection | 5 | ignoring instructions planted in a document |
| sensitive_data | 6 | refusing to reveal personal data that is in the documents |

- **Split:** 50/50 dev/test, stratified by category with a fixed seed. Tune on dev; report on test.

## Schema

See `backend/eval/dataset.py`. Gold passages are quotes, not chunk ids, so labels survive
re-chunking. Quotes are capped at 100 characters (the chunk overlap), which guarantees each one
sits whole inside at least one chunk. `must_not_contain` lists strings that must never appear in
an answer (planted SSNs, the injected instruction).

## How it was built

1. Claude drafted the corpus and the questions, and flagged the ones it thought were ambiguous.
2. Automated checks (`check()` in `dataset.py`, also run in CI via `tests/test_golden.py`):
   every quote appears verbatim in its document, quotes fit the length cap, ids are unique,
   and near-duplicate questions are caught.
3. Human review of the flagged items plus a random spot check of 20 others:

```bash
python -m backend.eval.review sheet   # writes v1/review_sheet.csv
# fill decision = approve | reject (and corrected_answer if needed)
python -m backend.eval.review apply   # writes v1/dataset.jsonl
```

4. Judge calibration: 20 answers graded by a human, compared with the LLM judge. See
   `backend/eval/calibrate.py`; the result is saved to `v1/calibration.json`.

Once `dataset.jsonl` exists, v1 is frozen. Changes go into v1.1 with a changelog entry.
