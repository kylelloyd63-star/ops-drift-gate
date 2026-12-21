import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { auditRepository, formatReport, machineReport, parseManifestJson, parseSimpleYaml, scanRepository, validateManifest } from "../src/index.js";
import { hintFor } from "../src/hints.js";

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(repo, "src", "cli.js");
const packageVersion = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8")).version;

function temp(run) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "ops-diagnostics-")));
  const write = (name, data) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
    return file;
  };
  try { return run(root, write); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
}
function run(args, options = {}) { return spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", timeout: 20000, ...options }); }
function caught(action) {
  try { action(); } catch (error) { return error; }
  assert.fail("expected an error");
}

test("DIAG-01 command-line mistakes name the mistake and point at --help", () => {
  for (const [args, expected] of [
    [["--bogus"], /Unknown option: --bogus/],
    [[".", "--manifest"], /--manifest requires a path/],
    [[".", "--manifest", "--ci"], /--manifest requires a path/],
    [["one", "two"], /Unexpected extra argument: two/],
    [["init", "--bogus"], /Unknown option for init: --bogus/]
  ]) {
    const result = run(args);
    assert.equal(result.status, 1, args.join(" "));
    assert.equal(result.stdout, "");
    assert.match(result.stderr, expected);
    assert.match(result.stderr, /ops-drift --help/);
    assert.doesNotMatch(result.stderr, /SCAN_OR_CONFIGURATION_ERROR|\n\s+at /);
  }
});

test("DIAG-02 echoed arguments are escaped and shortened", () => {
  const result = run(["--" + "x".repeat(500) + "\u001b[31m::error::"]);
  assert.equal(result.status, 1);
  assert.equal(/[\u0000-\u0008\u000b-\u001f\u007f]/.test(result.stderr), false);
  assert.equal(result.stderr.includes("::error::"), false);
  assert.ok(result.stderr.length < 300, String(result.stderr.length));
});

test("DIAG-03 JSON mode keeps schema v1 and exit 1 for a command-line mistake", () => {
  const result = run(["--json", "--bogus"]);
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.schema_version, 1);
  assert.equal(report.status, "error");
  assert.equal(report.complete, false);
  assert.equal(report.tool.version, packageVersion);
  assert.deepEqual(report.warnings, [{ code: "USAGE_ERROR", message: "Unknown option: --bogus" }]);
});

test("DIAG-04 a scan path that does not exist says so", () => temp(root => {
  const missing = path.join(root, "no-such-folder");
  const text = run([missing]);
  assert.equal(text.status, 1);
  assert.match(text.stderr, /^ops-drift: SCAN_ROOT_NOT_FOUND /);
  assert.match(text.stderr, /does not exist/);
  const json = run([missing, "--json"]);
  assert.equal(json.status, 1);
  assert.equal(json.stdout.includes(root), false, "JSON output must not contain the absolute path");
  assert.deepEqual(JSON.parse(json.stdout).warnings, [{ code: "SCAN_ROOT_NOT_FOUND" }]);
  fs.writeFileSync(path.join(root, "a-file"), "x");
  assert.match(run([path.join(root, "a-file")]).stderr, /^ops-drift: INVALID_SCAN_ROOT /);
}));

test("DIAG-05 a rejected link is named in the text report and the scan still fails closed", () => temp((root, write) => {
  write("src/app.js", "console.log('ok');\n");
  write("real/readme.txt", "x\n");
  fs.symlinkSync(path.join(root, "real"), path.join(root, "src", "linked"), process.platform === "win32" ? "junction" : "dir");
  const result = auditRepository(root);
  assert.equal(result.complete, false);
  assert.equal(result.status, "error");
  assert.deepEqual(result.scan.warnings, [{ code: "SYMLINK_OR_JUNCTION", path: "src/linked" }]);
  const report = formatReport(result);
  assert.match(report, /Gate status: ERROR — incomplete scan \(SYMLINK_OR_JUNCTION\)/);
  assert.match(report, /SYMLINK_OR_JUNCTION at src\/linked/);
  assert.match(report, /never followed/);
  assert.equal(report.includes(root), false, "the report must not contain the absolute root");
  assert.equal(run([root]).status, 1);
  assert.equal(run([root, "--ci"]).status, 1);
}));

test("DIAG-06 YAML manifest errors carry the line they occur on", () => {
  for (const [text, code, line] of [
    ["version: 1\nservices:\n  a:\n      provider: stripe\n", /INVALID_YAML_INDENTATION/, 4],
    ["version: 1\nservices:\n\ta: 1\n", /INVALID_YAML_INDENTATION/, 3],
    ["version: 1\nservices:\n  - stripe\n", /INVALID_YAML_MAPPING/, 3],
    ["version: 1\nservices:\n  a:\n    provider: stripe\n    owner: me\n", /UNKNOWN_MANIFEST_FIELD/, 5],
    ["# comment\n\nversion: 2\nservices:\n", /Manifest version must be 1\./, 3],
    ["version: 1\nservices:\n  a:\n    provider: stripe\n    required_for_production: yes\n", /INVALID_PRODUCTION_FLAG/, 5],
    ["version: 1\nservices:\n  a:\n    purpose: x\n", /MANIFEST_PROVIDER_REQUIRED/, 3],
    ["version: 1\nservices:\n  a:\n    provider: stripe\n  a:\n    provider: stripe\n", /DUPLICATE_MANIFEST_KEY/, 5],
    ["version: 1\nservices:\n  a:\n    provider: stripe\n    purpose: \"unclosed\n", /INVALID_YAML_STRING/, 5],
    ["version: 1\nservices:\n  a:\n    provider: stripe\n    custody:\n      transferable: maybe\n", /INVALID_TRANSFERABILITY/, 6],
    ["version: 1\nservices:\nignores:\n  x:\n    provider: sentry\n    reason: r\n", /IGNORE_EXPLICIT_SCOPE_REQUIRED/, 4],
    ["version: 1\r\nservices:\r\n  a:\r\n    provider: stripe\r\n    owner: me\r\n", /UNKNOWN_MANIFEST_FIELD/, 5],
    ["version: 1\nservices:\nscan:\n  include_tests: yes\n", /INVALID_SCAN_OPTION/, 4]
  ]) {
    const error = caught(() => validateManifest(parseSimpleYaml(text)));
    assert.match(error.code, code, text);
    assert.equal(error.line, line, `${error.code} in ${JSON.stringify(text)}`);
  }
});

test("DIAG-07 JSON manifest errors carry the line they occur on", () => {
  for (const [text, code, line] of [
    ['{\n "version": 1,\n "services": {\n  "a": {"provider": "stripe",\n   "bogus": 1}\n }\n}', /UNKNOWN_MANIFEST_FIELD/, 5],
    ['{\n "version": 1,\n "services": {\n  "a": [1]\n }\n}', /INVALID_MANIFEST_JSON/, 4],
    ['{\n "version": 1,\n "services": {},\n "services": {}\n}', /DUPLICATE_MANIFEST_KEY/, 4],
    ['{\n "version": 3,\n "services": {}\n}', /Manifest version must be 1\./, 2]
  ]) {
    const error = caught(() => validateManifest(parseManifestJson(text)));
    assert.match(error.code, code, text);
    assert.equal(error.line, line, `${error.code} in ${JSON.stringify(text)}`);
  }
});

test("DIAG-08 the CLI prints the manifest file, the line, and a hint", () => temp((root, write) => {
  write("app.js", "console.log('ok');\n");
  write("ops.yaml", "version: 1\nservices:\n  stripe-production:\n      provider: stripe\n");
  const text = run([root]);
  assert.equal(text.status, 1);
  assert.match(text.stderr, /^ops-drift: INVALID_YAML_INDENTATION \(ops\.yaml line 4\)\n {2}Indent the manifest with two spaces/);
  const json = run([root, "--json"]);
  assert.equal(json.status, 1);
  assert.deepEqual(JSON.parse(json.stdout).warnings, [{ code: "INVALID_YAML_INDENTATION", path: "ops.yaml", line: 4 }]);
  assert.equal(json.stdout.includes(root), false);
}));

test("DIAG-09 validation of objects that were not parsed from text still works without a line", () => {
  const error = caught(() => validateManifest({ version: 1, services: { a: { provider: "stripe", owner: "me" } } }));
  assert.equal(error.code, "UNKNOWN_MANIFEST_FIELD");
  assert.equal(error.line, undefined);
});

test("CAND-01 credential-shaped names that no rule covers are listed, with negative controls", () => temp((root, write) => {
  write("src/app.js", [
    "const a = process.env.CLERK_SECRET_KEY;",
    "const b = process.env.DATABASE_URL;",
    "const c = process.env.STRIPE_SECRET_KEY;",
    "const d = process.env.NODE_ENV, e = process.env.PORT, f = process.env.LOG_LEVEL;",
    "const g = process.env.NEXT_PUBLIC_APP_URL, h = process.env.BASE_URL;",
    "const i = process.env.GITHUB_TOKEN;",
    "const j = process.env.NEXT_PUBLIC_ANALYTICS_KEY;"
  ].join("\n") + "\n");
  write("src/second.js", "const again = process.env.CLERK_SECRET_KEY;\n");
  const scan = scanRepository(root);
  assert.equal(scan.complete, true);
  assert.deepEqual(scan.unevaluated, [
    { name: "CLERK_SECRET_KEY", path: "src/app.js", line: 1 },
    { name: "DATABASE_URL", path: "src/app.js", line: 2 },
    { name: "NEXT_PUBLIC_ANALYTICS_KEY", path: "src/app.js", line: 7 }
  ]);
  assert.deepEqual(scan.services.map(item => item.id), ["stripe"], "candidates must not create provider evidence");
}));

test("CAND-02 candidates are informational: they never change status, blocking, or exit codes", () => temp((root, write) => {
  write("src/app.js", "const a = process.env.CLERK_SECRET_KEY, b = process.env.ANTHROPIC_API_KEY;\n");
  const result = auditRepository(root, undefined, { requireCustody: true, hygiene: true });
  assert.equal(result.status, "pass");
  assert.deepEqual(result.blocking, []);
  assert.deepEqual(result.undocumented, []);
  assert.equal(result.unevaluatedCandidates.length, 2);
  const report = formatReport(result);
  assert.match(report, /Unevaluated candidates: 2\n {2}Credential-shaped/);
  assert.match(report, / {4}ANTHROPIC_API_KEY — src\/app\.js:1\n {4}CLERK_SECRET_KEY — src\/app\.js:1/);
  assert.match(report, /Gate status: PASS\nPASS covers the providers this version knows\. Review the 2 unevaluated candidate\(s\)/);
  const machine = machineReport(result);
  assert.equal(machine.schema_version, 1);
  assert.equal(machine.status, "pass");
  assert.equal(machine.summary.unevaluated_candidate_count, 2);
  assert.deepEqual(machine.unevaluated_candidates.map(item => item.name), ["ANTHROPIC_API_KEY", "CLERK_SECRET_KEY"]);
  assert.equal(run([root, "--ci", "--require-custody", "--hygiene"]).status, 0);
}));

test("CAND-03 a scan with no candidates says zero and adds no caveat", () => temp((root, write) => {
  write("src/app.js", "console.log(process.env.NODE_ENV);\n");
  const report = formatReport(auditRepository(root));
  assert.match(report, /Unevaluated candidates: 0\nGate status: PASS$/);
  assert.equal(machineReport(auditRepository(root)).summary.unevaluated_candidate_count, 0);
}));

test("CAND-04 candidate reporting prints names only, never values", () => temp((root, write) => {
  const value = ["sk", "live", "4eC39HqLyjWDarjtT1zdp7dc"].join("_");
  write(".env.example", `CLERK_SECRET_KEY=${value}\nACME_API_TOKEN=${value}\n`);
  const result = auditRepository(root);
  assert.deepEqual(result.unevaluatedCandidates.map(item => item.name), ["ACME_API_TOKEN", "CLERK_SECRET_KEY"]);
  for (const output of [formatReport(result), JSON.stringify(machineReport(result)), run([root]).stdout, run([root, "--json"]).stdout]) {
    assert.equal(output.includes(value), false);
    assert.equal(output.includes(root), false);
  }
}));

test("CAND-05 more than ten candidates are summarised in text and complete in JSON", () => temp((root, write) => {
  write("src/app.js", Array.from({ length: 14 }, (_, index) => `process.env.SERVICE${String(index).padStart(2, "0")}_API_KEY;`).join("\n") + "\n");
  const result = auditRepository(root);
  assert.match(formatReport(result), /\+4 more \(see --json\)/);
  assert.equal(machineReport(result).unevaluated_candidates.length, 14);
}));

test("DOC-01 every manifest example in the README is accepted by the manifest parser", () => {
  const readme = fs.readFileSync(path.join(repo, "README.md"), "utf8");
  const blocks = [...readme.matchAll(/```yaml\n([\s\S]*?)```/g)].map(match => match[1]).filter(block => /^version: 1$/m.test(block));
  assert.ok(blocks.length >= 1);
  for (const block of blocks) assert.equal(validateManifest(parseSimpleYaml(block)).version, 1);
  for (const name of ["ops.yaml", "ops.example.yaml"]) assert.equal(validateManifest(parseSimpleYaml(fs.readFileSync(path.join(repo, name), "utf8"))).version, 1);
});

test("DOC-02 show both published npm channels and the independent Action tag", () => {
  const readme = fs.readFileSync(path.join(repo, "README.md"), "utf8");
  const pins = [...readme.matchAll(/^\s*npx\s+(?:--yes|-y)\s+ops-drift-gate@(\S+)(.*)$/gm)];
  assert.deepEqual(new Set(pins.map(match => match[1])), new Set(["0.1.2", "0.2.0-rc.0"]));
  assert.ok(pins.some(match => match[1] === "0.1.2" && match[2].trim() === "."));
  assert.ok(pins.some(match => match[1] === "0.2.0-rc.0" && match[2].trim() === "--view"));
  for (const [, version, args] of pins) {
    if (args.includes("--view")) assert.equal(version, "0.2.0-rc.0");
  }
  const tag = readme.match(/github\.com\/kylelloyd63-star\/ops-drift-gate\/tree\/(v\d+\.\d+\.\d+)/)?.[1];
  assert.ok(tag);
  const actions = [...readme.matchAll(/uses: kylelloyd63-star\/ops-drift-gate@(\S+)/g)].map(match => match[1]);
  assert.deepEqual(new Set(actions), new Set([tag]));
});

test("DOC-03 the codes this release makes visible each have a hint", () => {
  for (const code of ["USAGE_ERROR", "SCAN_ROOT_NOT_FOUND", "INVALID_SCAN_ROOT", "SYMLINK_OR_JUNCTION", "GIT_DIRECTORY_FILE_UNSUPPORTED", "INVALID_YAML_INDENTATION", "INVALID_YAML_MAPPING", "UNKNOWN_MANIFEST_FIELD", "EXPLICIT_MANIFEST_MISSING", "Manifest version must be 1."]) {
    assert.equal(typeof hintFor(code), "string", code);
  }
  assert.equal(hintFor("NO_SUCH_CODE"), null);
});
