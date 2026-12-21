import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import pkg from "../package.json" with { type: "json" };

const versionPattern = /^\d+\.\d+\.\d+(?:-[a-zA-Z0-9]+(?:\.[a-zA-Z0-9]+)*)?$/;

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
  const data = await response.json();
  const versions = data?.versions;
  assert.ok(versions && typeof versions === "object" && !Array.isArray(versions) &&
    Object.keys(versions).length > 0, "Expected a nonempty npm versions map");
  assert.ok(!Object.hasOwn(versions, version), `ops-drift-gate@${version} is already on npm`);
  if (!version.includes("-")) {
    const latest = data["dist-tags"]?.latest;
    assert.match(latest, /^\d+\.\d+\.\d+$/, "Expected a stable npm latest tag");
    assert.ok(Object.hasOwn(versions, latest), "npm latest must exist");
    const base = latest.split(".").map(Number);
    const delta = version.split(".").map((v, i) => Number(v) - base[i]).find(n => n !== 0);
    assert.ok(delta > 0, "Refusing to roll back latest");
  }
}

export function releaseAssets(version, release) {
  assert.match(version, versionPattern);
  assert.equal(release.tag_name, "v" + version);
  assert.equal(release.immutable, true, "Staging requires an immutable GitHub release");
  assert.equal(release.draft, false);
  assert.equal(release.prerelease, version.includes("-"));
  const file = `ops-drift-gate-${version}.tgz`;
  function digest(name) {
    const matches = release.assets.filter(asset => asset.name === name);
    assert.equal(matches.length, 1, "Expected one " + name);
    assert.match(matches[0].digest, /^sha256:[0-9a-f]{64}$/);
    return matches[0].digest.slice(7);
  }
  const hash = digest(file);
  const sums = createHash("sha256").update(hash + "  " + file + "\n").digest("hex");
  assert.equal(digest("SHA256SUMS"), sums, "Checksum asset differs from archive digest");
  return hash;
}

if (import.meta.main) {
  const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8", timeout: 30000 }).trim();
  const git = (...args) => run("git", ...args);
  assert.equal(pkg.name, "ops-drift-gate");
  assert.match(pkg.version, versionPattern);
  const ref = `refs/tags/v${pkg.version}`;
  const head = git("rev-parse", "HEAD");
  assert.equal(head, process.env.GITHUB_SHA);
  const npm = process.argv.includes("--npm");
  // Draft uploads must still originate at the tagged HEAD. A later npm retry
  // can rebuild an immutable release from the same version in main's history.
  const commit = npm ? git("rev-parse", ref + "^{commit}") : head;
  verifyTag(ref, commit, git("ls-remote", "--exit-code", "--tags", "origin", ref, ref + "^{}"));
  if (npm) {
    assert.equal(process.env.GITHUB_REPOSITORY, "kylelloyd63-star/ops-drift-gate");
    git("merge-base", "--is-ancestor", commit, head);
    const release = JSON.parse(run("gh", "api", `repos/${process.env.GITHUB_REPOSITORY}/releases/tags/v${pkg.version}`));
    const sha256 = releaseAssets(pkg.version, release);
    await assertUnpublished(pkg.version);
    const tag = pkg.version.includes("-") ? "next" : "latest";
    appendFileSync(process.env.GITHUB_OUTPUT,
      `commit=${commit}\nversion=${pkg.version}\nsha256=${sha256}\ntag=${tag}\n`);
  }
}
