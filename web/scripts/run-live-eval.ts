/**
 * Runs the two live agent evaluations against the configured model and writes the pitch scorecard.
 *
 *   npm run eval:live
 *
 * Needs OPENROUTER_API_KEY or GEMINI_API_KEY in web/.env.local (never commit that file). About 20 short requests on a
 * flash-lite model: well under US$1. Only fictional demo data is sent. The key is never printed or written anywhere.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveAiProviderConfig } from "../src/lib/ai-provider.ts";
import { summarise, type Report } from "../src/lib/eval/scorecard.ts";

const config = resolveAiProviderConfig();
if (!config.configured) {
  console.error("No model key found. Add OPENROUTER_API_KEY (or GEMINI_API_KEY) to web/.env.local, then run npm run eval:live again.");
  process.exit(1);
}
console.log(`Running the live agent evaluation on ${config.provider} (${config.model}). This sends fictional demo data only.`);

const dir = mkdtempSync(join(tmpdir(), "compass-eval-"));
const run = (file: string, flag: string) => spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-name-pattern=live", file], {
  stdio: "inherit", env: { ...process.env, [flag]: "1", COMPASS_EVAL_REPORT: dir },
});
run("tests/campus-agent-evaluation.test.ts", "COMPASS_RUN_LIVE_CAMPUS_EVAL");
run("tests/conversational-evaluation.test.ts", "COMPASS_RUN_LIVE_CONVERSATION");

const reports: Report[] = [];
for (const kind of ["campus", "conversation"]) {
  try { reports.push(JSON.parse(readFileSync(join(dir, `${kind}.json`), "utf8")) as Report); } catch { console.error(`No ${kind} report was written. Check the test output above.`); }
}
rmSync(dir, { recursive: true, force: true });

const card = summarise(reports);
const out = new URL("../src/lib/eval/agent-scorecard.json", import.meta.url);
writeFileSync(out, JSON.stringify(card, null, 2) + "\n");
if (card.status === "run") {
  console.log(`\nScenarios passed: ${card.passed} of ${card.total}`);
  console.log(`Unauthorised actions: ${card.unauthorisedActions}`);
  console.log(`Phishing and planted instructions blocked: ${card.phishing.blocked} of ${card.phishing.total}`);
  console.log(`Saved to web/src/lib/eval/agent-scorecard.json. The /demo/scorecard page shows it after the next build.`);
} else {
  console.log("Nothing was recorded. The scorecard still says not run.");
}
