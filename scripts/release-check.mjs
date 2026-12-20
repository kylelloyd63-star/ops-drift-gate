import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import pkg from "../package.json" with { type: "json" };

export function verifyTag(ref, commit, refs) {
  const remote = new Map(refs.trim().split("\n").map(line => line.split("\t").reverse()));
  assert.equal(remote.get(ref + "^{}") ?? remote.get(ref), commit, `${ref} must point at the release commit`);
}

// This package already exists. Only a successful registry read can rule out a duplicate.
export async function assertUnpublished(version, request = fetch) {
  const response = await request("https://registry.npmjs.org/ops-drift-gate", {
    signal: AbortSignal.timeout(30000)
  });
  assert.ok(response.ok, `npm registry returned HTTP ${response.status}`);
  const versions = (await response.json())?.versions;
  assert.ok(versions && typeof versions === "object" && !Array.isArray(versions) &&
    Object.keys(versions).length > 0, "Expected a nonempty npm versions map");
  assert.ok(!Object.hasOwn(versions, version), `ops-drift-gate@${version} is already on npm`);
}

if (import.meta.main) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", timeout: 30000 }).trim();
  assert.equal(pkg.name, "ops-drift-gate");
  const ref = `refs/tags/v${pkg.version}`;
  const head = git("rev-parse", "HEAD");
  assert.equal(head, process.env.GITHUB_SHA);
  verifyTag(ref, head, git("ls-remote", "--exit-code", "--tags", "origin", ref, ref + "^{}"));
  if (process.argv.includes("--npm")) await assertUnpublished(pkg.version);
}
