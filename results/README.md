# Eval results

Written by `python -m backend.eval.runner`; read by the API (`/evals/*`) and the dashboard.

- `runs/<run_id>.json`: one file per run. Run ids are `<UTC timestamp>-<git sha>`.
- `latest.json`: the most recent run on the held-out **test** split (what the dashboard shows).
- `latest_dev.json`: the most recent dev-split run (tuning and judge calibration only).
- `baseline.json`: the run that regression gates compare against (`--promote` sets it).

Each run records the dataset version and split, the mode (`offline` or `claude`), the full
config (retriever settings, refusal threshold, answer and judge models, judge prompt version),
metrics for each layer, every gate with its threshold and pass/fail, latency, tokens, and a row
per question with the retrieved chunks, the answer, its citations and the judge's verdict.

Git is the database: the history of this folder is the history of the system's quality.
