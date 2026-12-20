import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../src/cli.js", import.meta.url));
const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "ops-drift-demo-")));

function run(args, expectedExit) {
  console.log(`$ ops-drift ${args.join(" ")}`);
  const result = spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: "utf8", timeout: 10000 });
  process.stdout.write(result.stdout);
  assert.equal(result.status, expectedExit, result.stderr || String(result.error));
}

try {
  const strict = [".", "--ci", "--require-custody"];
  console.log("1. A sample project adds Stripe. The first two checks should fail.\n");
  fs.writeFileSync(path.join(root, "package.json"), '{"dependencies":{"stripe":"*"}}');
  run(strict, 2);

  console.log("\n2. The starter records Stripe. Ownership and recovery are still unknown.\n");
  run(["init", "."], 0);
  run(strict, 2);

  console.log("\n3. The team fills in the accounts using the README example.\n");
  const readme = fs.readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const example = readme.match(/```yaml\r?\n(version: 1\r?\n[\s\S]*?)```/);
  assert.ok(example, "Missing example manifest in README.md");
  fs.writeFileSync(path.join(root, "ops.yaml"), example[1]);
  run(strict, 0);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
