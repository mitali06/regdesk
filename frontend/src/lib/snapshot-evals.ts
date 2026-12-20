// The larger part of the build-time snapshot (run history, per-question rows, judge
// calibration). Imported only by the eval dashboard, which is lazy loaded.
import evalsJson from "@/data/evals.json";
import type { Calibration, QuestionRow, RunSummary } from "./api";

const data = evalsJson as unknown as { runs: RunSummary[]; questions: QuestionRow[]; calibration: Calibration | null };
export const SNAPSHOT_RUNS = { runs: data.runs };
// Rows belong to the bundled latest run (see snapshot.ts).
export const SNAPSHOT_QUESTIONS = { questions: data.questions };
export const SNAPSHOT_CALIBRATION = data.calibration;
