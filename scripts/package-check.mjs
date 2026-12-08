import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
const scratch = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "ops-package-")));
const runtime = process.env.npm_execpath;
if (!runtime) throw new Error("Run package-check through npm or pnpm.");
const pnpm = /pnpm/i.test(runtime);
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", timeout: 120000, ...options });
  assert.equal(result.status, 0, result.stderr || result.stdout || String(result.error));
  return result.stdout;
}
function filesUnder(directory, prefix = directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const relative = path.posix.join(prefix, entry.name);
    return entry.isDirectory() ? filesUnder(path.join(directory, entry.name), relative) : [relative];
  });
}
try {
  const version = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
  const expected = [
    "LICENSE",
    "README.md",
    "action.yml",
    "package.json",
    "docs/execution-model.md",
    "docs/source-family-integration.md",
    "web/README.md", "web/app.js", "web/index.html", "web/report.js", "web/styles.css", "web/tokens.css",
    ...filesUnder("src"),
    ...filesUnder("integrations")
  ].sort();
  for (const name of expected) {
    const data = fs.readFileSync(name);
    assert.equal(data.includes(Buffer.from("\r\n")), false, name + " must use canonical LF line endings");
  }
  if (!pnpm) {
    const dry = JSON.parse(run(process.execPath, [runtime, "pack", "--dry-run", "--json"]));
    assert.deepEqual(dry[0].files.map(x => x.path).sort(), expected);
  }
  run(process.execPath, [runtime, "pack", "--pack-destination", scratch]);
  const archive = path.join(scratch, fs.readdirSync(scratch).find(x => x.endsWith(".tgz")));
  const files = run("tar", ["-tf", archive]).trim().split(/\r?\n/).sort();
  const allowed = new Set(expected.map(name => "package/" + name));
  assert.deepEqual(files, [...allowed].sort());
  const sha256 = crypto.createHash("sha256").update(fs.readFileSync(archive)).digest("hex");
  const project = path.join(scratch, "second-repository"); fs.mkdirSync(project);
  fs.writeFileSync(path.join(project, "package.json"), '{"name":"ops-pack-smoke","private":true}');
  run(process.execPath, [runtime, pnpm ? "add" : "install", "--offline", "--ignore-scripts", ...(pnpm ? [] : ["--no-audit", "--no-fund"]), archive], { cwd: project });
  const installed = path.join(project, "node_modules/ops-drift-gate/src");
  assert.equal(run(process.execPath, [path.join(installed, "cli.js"), "--version"]).trim(), version);
  fs.writeFileSync(path.join(project, "import-smoke.mjs"), "import { auditRepository } from \"ops-drift-gate\";\nimport { TOOL_VERSION } from \"ops-drift-gate/src/version.js\";\nimport { createSourceFamilyReceipt } from \"ops-drift-gate/integrations/source-family\";\nimport schema from \"ops-drift-gate/integrations/source-family/schema.json\" with { type: \"json\" };\nif (typeof auditRepository !== \"function\" || typeof TOOL_VERSION !== \"string\" || typeof createSourceFamilyReceipt !== \"function\" || schema.properties.schema_version.const !== 1) throw new Error(\"missing export\");\n");
  run(process.execPath, ["import-smoke.mjs"], { cwd: project });
  const target = path.join(scratch, "hostile-target"); fs.mkdirSync(target);
  fs.writeFileSync(path.join(target, "package.json"), '{"dependencies":{"resend":"*"},"scripts":{"install":"exit 99"}}');
  const cli = spawnSync(process.execPath, [path.join(installed, "cli.js"), target, "--ci", "--json"], { encoding: "utf8" });
  const report = JSON.parse(cli.stdout);
  assert.equal(cli.status, 2); assert.equal(report.status, "fail"); assert.equal(report.tool.version, version);
  const action = run(process.execPath, [path.join(installed, "action.js")], { env: { ...process.env, GITHUB_WORKSPACE: target, INPUT_PATH: ".", INPUT_MANIFEST: "", INPUT_FAIL_ON_UNDOCUMENTED: "false", INPUT_REQUIRE_CUSTODY: "false", GITHUB_OUTPUT: path.join(scratch, "output"), GITHUB_STEP_SUMMARY: path.join(scratch, "summary") } });
  assert.match(action, /Gate status: PASS/);
  const viewer = spawn(process.execPath, [path.join(installed, "cli.js"), "--view"], { stdio: ["ignore", "pipe", "inherit"] });
  try {
    const url = await new Promise((resolve, reject) => {
      let output = "";
      const timer = setTimeout(() => reject(new Error("Viewer did not start")), 6000);
      viewer.once("error", reject);
      viewer.once("exit", code => reject(new Error("Viewer exited: " + code)));
      viewer.stdout.on("data", chunk => {
        output += chunk;
        if (output.includes("\n")) resolve(output.trim());
      });
      viewer.stdout.once("close", () => clearTimeout(timer));
      timer.unref();
    });
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    const response = await fetch(url);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Dependency review/);
    for (const asset of ["app.js", "report.js", "styles.css", "tokens.css"]) {
      const staticResponse = await fetch(new URL(asset, url));
      assert.equal(staticResponse.status, 200);
      await staticResponse.arrayBuffer();
    }
    assert.equal((await fetch(new URL("package.json", url))).status, 404);
    assert.equal((await fetch(url, { method: "POST", body: "{}" })).status, 405);
  } finally {
    viewer.kill();
  }
  console.log(JSON.stringify({ sha256, packed_viewer: "pass", files, packed_cli: "pass", packed_action: "pass", offline_install: "pass", line_endings: "lf", runtime: process.version }));
} finally { fs.rmSync(scratch, { recursive: true, force: true }); }
