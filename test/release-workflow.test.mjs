import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { assertUnpublished, verifyTag } from "../scripts/release-check.mjs";

const read = name => fs.readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), "utf8");
const publish = read("publish-npm");
const assets = read("release-assets");

test("both release steps require a manual main dispatch and an exact version tag", () => {
  for (const workflow of [assets, publish]) {
    assert.match(workflow, /^on:\n  workflow_dispatch:/m);
    assert.match(workflow, /^    if: github\.ref == 'refs\/heads\/main'$/m);
    assert.match(workflow, /node (?:--use-env-proxy )?scripts\/release-check\.mjs/);
    assert.match(workflow, /persist-credentials: false/);
  }
  const ref = "refs/tags/v0.1.5";
  const sha = "a".repeat(40), object = "b".repeat(40);
  const annotated = `${object}\t${ref}\n${sha}\t${ref}^{}\n`;
  verifyTag(ref, sha, annotated);
  verifyTag(ref, sha, `${sha}\t${ref}\n`);
  for (const bad of ["", `${object}\t${ref}`, `${sha}\t${ref}0`]) {
    assert.throws(() => verifyTag(ref, sha, bad), /must point/);
  }
  assert.throws(() => verifyTag(ref, object, annotated), /must point/);
});

test("a registry outage or malformed response never authorizes a staging attempt", async () => {
  const check = (data, status = 200) => assertUnpublished("0.1.5", async () => Response.json(data, { status }));
  await check({ versions: { "0.1.2": {} }, "dist-tags": {latest: "0.1.2"} });
  await assert.rejects(check({ versions: { "0.1.2": {} } }), /latest/);
  await assert.rejects(check({ versions: { "0.1.5": {} } }), /already on npm/);
  for (const status of [404, 429, 503]) await assert.rejects(check({}, status), /registry/);
  for (const data of [null, {}, { versions: {} }, { versions: [] }, { versions: "error" }]) {
    await assert.rejects(check(data), /versions/);
  }
  await assert.rejects(assertUnpublished("0.1.5", async () => { throw Error("timeout"); }), /timeout/);
});

test("only the npm job has OIDC and stages the tested archive for later approval", () => {
  const [verifyJob, stageJob] = publish.split("\n  publish:\n");
  assert.match(verifyJob, /default: false/);
  assert.match(verifyJob, /release-check\.mjs --npm/);
  assert.match(verifyJob, /git clone --no-local --no-checkout/);
  assert.match(verifyJob, /checkout --detach "\$SOURCE"/);
  assert.match(verifyJob, /cmp "\$archive" downloaded\.tgz/);
  assert.doesNotMatch(verifyJob, /id-token:|npm stage publish/);
  assert.match(stageJob, /needs: verify/);
  assert.match(stageJob, /&& inputs\.stage/);
  assert.match(stageJob, /id-token: write/);
  assert.match(stageJob, /NPM_CONFIG_IGNORE_SCRIPTS: "true"/);
  assert.match(stageJob, /needs\.verify\.outputs\.sha256/);
  assert.doesNotMatch(stageJob, /checkout@|npm run |npm ci/);
  assert.ok(stageJob.indexOf("sha256sum --check") >= 0 &&
    stageJob.indexOf("sha256sum --check") < stageJob.indexOf("npm stage publish"));
  assert.match(publish, /npm stage publish --access public --tag "\$tag" "\$archive"/);
  assert.equal((publish.match(/npm (?:stage )?publish\b/g) ?? []).length, 1);
  assert.doesNotMatch(publish, /stage approve|NODE_AUTH_TOKEN|registry-url:/);
});

test("the asset job only writes to a draft and compares both downloaded files", () => {
  assert.doesNotMatch(assets, /id-token:|draft=false|--clobber/);
  assert.match(assets, /\.draft == true/);
  assert.match(assets, /SHA256SUMS/);
  assert.match(assets, /application\/octet-stream/);
  assert.match(assets, /cmp /);
});
