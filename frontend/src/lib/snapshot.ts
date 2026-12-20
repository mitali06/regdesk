// Eval results bundled at build time by scripts/snapshot.mjs. Pages render these instantly
// and swap in the API's answer when it arrives, so a sleeping API never shows empty numbers.
import latestJson from "@/data/latest.json";
import type { Run } from "./api";

export const SNAPSHOT_LATEST = latestJson as unknown as Run;
