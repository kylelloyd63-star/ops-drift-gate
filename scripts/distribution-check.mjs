// Check public availability separately from the offline build. A source version
// or Git tag alone does not establish that an npm release exists.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const readme = readFileSync("README.md", "utf8");
const npmPins = new Set([...readme.matchAll(/^npx --yes ops-drift-gate@(\S+)/gm)].map(match => match[1]));
const actionPins = new Set([...readme.matchAll(/uses: kylelloyd63-star\/ops-drift-gate@(\S+)/g)].map(match => match[1]));
assert.ok(npmPins.size && actionPins.size, "Missing npm or Action examples in README.md");

const options = { encoding: "utf8", timeout: 30000 };
const versions = JSON.parse(execFileSync(process.execPath, [
  process.env.npm_execpath, "view", "ops-drift-gate", "versions", "--json",
  "--registry=https://registry.npmjs.org", "--prefer-online", "--fetch-retries=1"
], options));
for (const version of npmPins) {
  assert.ok(versions.includes(version), `README.md recommends ops-drift-gate@${version}, which is missing from npm`);
  console.log(`Found ops-drift-gate@${version} on npm`);
}

for (const tag of actionPins) {
  assert.match(tag, /^v\d+\.\d+\.\d+$/);
  const ref = `refs/tags/${tag}`;
  const tags = execFileSync("git", [
    "ls-remote", "--exit-code", "--tags", "https://github.com/kylelloyd63-star/ops-drift-gate.git", ref, `${ref}^{}`
  ], options);
  console.log(tags.trim());
}
