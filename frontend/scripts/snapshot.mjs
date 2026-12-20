// Copies the latest saved eval results into the frontend bundle, so the site shows real
// numbers instantly instead of waiting for the free-tier API to wake up. The API still
// refreshes them once it answers. If ../results is missing (for example a build that only
// sees frontend/), the committed snapshot is kept as is.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const results = path.resolve(here, "../../results");
const out = path.resolve(here, "../src/data");
const read = p => JSON.parse(fs.readFileSync(p, "utf8"));

if (!fs.existsSync(path.join(results, "latest.json"))) {
  console.log("snapshot: ../results not found, keeping the committed snapshot");
  process.exit(0);
}

const latest = read(path.join(results, "latest.json"));
const { questions, ...run } = latest;

const runsDir = path.join(results, "runs");
const runs = fs.readdirSync(runsDir).filter(n => n.endsWith(".json")).sort().reverse().slice(0, 30).map(n => {
  const r = read(path.join(runsDir, n));
  return {
    run_id: r.run_id, created_at: r.created_at, git_sha: r.git_sha, mode: r.mode, full: r.full,
    split: r.dataset.split, summary: r.summary,
    metrics: Object.fromEntries(Object.entries(r.layers).map(([layer, m]) =>
      [layer, Object.fromEntries(Object.entries(m).filter(([, v]) => typeof v === "number"))])),
    judge_prompt_version: r.config.judge_prompt_version ?? null,
  };
});

const calPath = path.resolve(here, "../../data/golden/v1/calibration.json");
const calibration = fs.existsSync(calPath) ? read(calPath) : null;

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "latest.json"), JSON.stringify(run));
fs.writeFileSync(path.join(out, "evals.json"), JSON.stringify({ runs, questions, calibration }));
console.log(`snapshot: run ${run.run_id}, ${runs.length} runs, ${questions.length} questions`);
