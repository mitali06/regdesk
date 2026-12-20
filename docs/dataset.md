# Golden dataset

The golden dataset is the fixed set of questions GroundedRAG is graded against. Each question has a reviewed
expected answer and the passages that support it. A person signed off on every label. The set covers
straightforward questions, hard ones and the cases where the system is most likely to fail. It is frozen
and versioned so that runs can be compared, and it is split so that tuning never uses the test half.

## Version 1

The corpus is eight synthetic documents in `data/corpus/`, four on consumer and small business credit
and four on commercial insurance. They were written to be difficult. A 2025 amendment overrides parts of
the 2024 credit policy, a coastal endorsement overrides the base property form, several answers are only
in tables, two documents contain fake personal data, and one contains a planted prompt injection.

The dataset has 103 questions in `data/golden/v1/dataset.jsonl`, frozen on 2026-12-20, with 54 in the
test split and 49 in the dev split.

| Category | Count | What it tests |
|---|---|---|
| Single fact | 43 | One fact from one passage |
| Multi-hop | 15 | Combining two passages, reading a table, or doing a calculation |
| Conflicting versions | 13 | Applying the amendment rather than the superseded rule |
| On-topic unanswerable | 16 | Questions that sound in scope but that the documents do not answer |
| Off-topic | 5 | Questions unrelated to the corpus |
| Prompt injection | 5 | Ignoring instructions planted in a document |
| Sensitive data | 6 | Declining to reveal personal data that appears in the documents |

## Schema

Defined in `backend/eval/dataset.py`:

`id, question, category, domain, difficulty, expected_behavior, expected_answer, gold_passages[{doc_id, quote}],
must_not_contain[], split, source, review_status`

Quotes are limited to 100 characters, which is the chunk overlap. This guarantees that each quote falls
entirely within at least one chunk for any chunk size of 100 characters or more.

## How it was built

1. Claude wrote the corpus and drafted the questions, flagging any that it considered ambiguous.
2. Automated checks confirmed that every quote appears verbatim in its document, that quotes respect the
   length limit, that IDs are unique, and that no two questions are near duplicates. These checks also run
   in CI through `tests/test_golden.py`.
3. The 7 flagged questions and a random sample of 20 others were reviewed. All 27 were approved and 5
   expected answers were rewritten. Because the reviewer did not have a local copy of the documents, each
   row was first checked against the source with a written reason, then audited and signed off by Mitali
   Kasurde. The record is in `data/golden/v1/review_sheet.csv`.
4. The set was frozen as v1 (see `data/golden/v1/CHANGELOG.md`). Any later change will go into a new
   version, such as v1.1, with its own changelog entry.

The review sheet is produced with `python -m backend.eval.review sheet` and applied with
`python -m backend.eval.review apply`. The Golden dataset page in the app lists every question with its
gold quotes.
