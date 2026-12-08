import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("npm publishing is restricted to the main branch", () => {
  const workflow = fs.readFileSync(path.join(repo, ".github", "workflows", "publish-npm.yml"), "utf8");
  assert.match(workflow, /^  publish:\n    if: github\.ref == 'refs\/heads\/main'$/m);
});

test("stable versions publish to latest and prereleases to next, from one publish command", () => {
  const workflow = fs.readFileSync(path.join(repo, ".github", "workflows", "publish-npm.yml"), "utf8");
  assert.match(workflow, /version\.includes\('-'\) \? 'next' : 'latest'/);
  assert.match(workflow, /npm stage publish --access public --tag "\$tag"/);
  assert.equal((workflow.match(/npm (?:stage )?publish/g) ?? []).length, 1);
});

test("the publish job refuses a repeated version and an untagged commit, with minimal permissions", () => {
  const workflow = fs.readFileSync(path.join(repo, ".github", "workflows", "publish-npm.yml"), "utf8");
  assert.match(workflow, /is already on npm"; exit 1/);
  assert.match(workflow, /refs\/tags\/v\$version/);
  assert.match(workflow, /^on:\n  workflow_dispatch:\n\npermissions:\n  contents: read\n  id-token: write\n/m);
});
