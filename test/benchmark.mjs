import assert from "node:assert/strict";

// Every test exercises the full input. The serial benchmark reuses that run
// as a warmup and measures three more runs to limit scheduling noise.
export function withBudget(label, budgetMs, run) {
  const result = run();
  if (process.env.OPS_DRIFT_BENCHMARK !== "1") return result;

  const times = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    const sample = run();
    times.push(performance.now() - start);
    assert.deepEqual(sample, result, `${label} produced inconsistent results`);
  }
  const median = times.sort((a, b) => a - b)[1];
  const message = `${label} median ${median.toFixed(1)} ms, budget < ${budgetMs} ms`;
  console.log(message);
  assert.ok(median < budgetMs, message);
  return result;
}
