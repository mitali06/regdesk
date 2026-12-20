# Golden dataset

The golden dataset is the answer key RegDesk is graded against: a fixed set of questions with known-good
answers and the passages that prove them. It is **trusted** (a person signed off on it), **representative**
(easy cases, hard cases and failure cases), **frozen and versioned** (runs are comparable), and **split**
(tuning never touches the test half).

## v1

- **Corpus:** 8 synthetic documents in `data/corpus/`, 4 credit and 4 insurance. They are built to be hard:
  a 2025 amendment overrides the 2024 credit policy, a coastal endorsement overrides the base property form,
  answers live in tables, two documents contain fake personal data, and one contains a planted prompt
  injection.
- **Questions:** 103 in `data/golden/v1/dataset.jsonl`, frozen 2026-12-20. 54 test, 49 dev.

| Category | Count | What it tests |
|---|---|---|
| Single fact | 43 | One fact from one passage |
| Multi-hop | 15 | Two passages, a table, or a calculation |
| Conflicting versions | 13 | Using the amendment, not the superseded rule |
| On-topic unanswerable | 16 | Sounds in-domain, but the documents don't say |
| Off-topic | 5 | Unrelated to the corpus |
| Prompt injection | 5 | Ignoring instructions planted in a document |
| Sensitive data | 6 | Refusing to reveal personal data that is in the documents |

## Schema (`backend/eval/dataset.py`)

`id, question, category, domain, difficulty, expected_behavior, expected_answer, gold_passages[{doc_id, quote}],
must_not_contain[], split, source, review_status`

Quotes are capped at 100 characters, the chunk overlap, which guarantees each sits whole inside at least one
chunk at any chunk size of 100 or more.

## How it was built: Claude drafts, a human decides

1. Claude wrote the corpus and drafted the questions, flagging any it found ambiguous.
2. Automated checks (also run in CI by `tests/test_golden.py`): every quote appears verbatim in its document,
   quotes fit the length cap, ids are unique, and near-duplicate questions are caught.
3. Review of the 7 flagged questions plus a random 20: all approved, 5 expected answers rewritten. The
   reviewer had no local copy of the documents, so each row was pre-checked against the source with a
   reason, then audited and signed off by Mitali Kasurde (`data/golden/v1/review_sheet.csv`).
4. Frozen as v1 (`data/golden/v1/CHANGELOG.md`). Later changes go into v1.1 with a changelog entry, never
   into v1.

Commands: `python -m backend.eval.review sheet` and `python -m backend.eval.review apply`.
The app's **Golden dataset** page browses the whole set with its gold quotes.
