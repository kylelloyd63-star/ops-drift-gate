import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { verifyExamples } from "../scripts/distribution-check.mjs";
import { releaseAssets, assertUnpublished } from "../scripts/release-check.mjs";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const registry = {
  versions: ["0.1.2", "0.2.0-rc.0"],
  "dist-tags": { latest: "0.1.2", next: "0.2.0-rc.0" }
};

test("each channel needs a real pin, including indented examples and npx -y", () => {
  const { version, sha256 } = verifyExamples(readme, registry);
  assert.equal(version, "0.1.5");
  assert.match(sha256, /^[a-f0-9]{64}$/);
  for (const example of ["  npx -y ops-drift-gate@0.1.5 .", "npx ops-drift-gate@latest .",
    "npx --yes ops-drift-gate .", "npx --yes ops-drift-gate@0.1.2 --view"]) {
    assert.throws(() => verifyExamples(readme + "\n" + example, registry));
  }
  for (const bad of [
    readme.replace("@v0.1.5", "@v0.1.4"),
    readme.replace("--package=https://github.com", "--package=https://example.com"),
    readme.replaceAll("0.2.0-rc.0", "0.2.0-rc.1"),
    readme.replace("npm stable 0.1.2", "npm stable 0.1.5"),
    readme.replace("ops-drift-gate-0.1.5.tgz", "ops-drift-gate-0.1.3.tgz")
  ]) assert.throws(() => verifyExamples(bad, registry));
  assert.throws(() => verifyExamples(readme, { ...registry, "dist-tags": {latest: "0.1.5"} }));
});

test("npm staging binds the tarball and the checksum file to an immutable release", () => {
  const hash = "1".repeat(64);
  const name = "ops-drift-gate-0.1.5.tgz";
  const sums = createHash("sha256").update(hash + "  " + name + "\n").digest("hex");
  const assets = [{name, digest: "sha256:" + hash}, {name: "SHA256SUMS", digest: "sha256:" + sums}];
  const release = {tag_name: "v0.1.5", immutable: true, draft: false, prerelease: false, assets};
  assert.equal(releaseAssets("0.1.5", release), hash);
  for (const patch of [{tag_name: "v0.1.4"}, {immutable: false}, {draft: true}, {prerelease: true},
    {assets: []}, {assets: [assets[0]]}, {assets: [assets[1], assets[1]]},
    {assets: [assets[0], {...assets[1], digest:"sha256:" + hash}]}]) {
    assert.throws(() => releaseAssets("0.1.5", {...release, ...patch}));
  }
  for (const version of ["0.1.5\nother=1", "latest", "0.1.5/other"]) {
    assert.throws(() => releaseAssets(version, {...release,tag_name:"v"+version}));
  }
});

test("a delayed stable release cannot roll back npm latest", async () => {
  await assert.rejects(assertUnpublished("0.1.5", async () => Response.json({
    versions: {"0.1.12": {}}, "dist-tags": { latest: "0.1.12" }
  })), /latest/);
});
