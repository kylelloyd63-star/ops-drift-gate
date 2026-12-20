import { spawnSync } from "node:child_process";

const run = spawnSync(process.execPath, [
  "--test", "--test-concurrency=1", "--test-name-pattern=^benchmark:",
  "test/features.test.mjs", "test/security.test.mjs"
], {
  cwd: new URL("../", import.meta.url),
  env: { ...process.env, OPS_DRIFT_BENCHMARK: "1" },
  stdio: "inherit"
});
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
