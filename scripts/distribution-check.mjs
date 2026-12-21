// Network checks stay separate from npm test and the offline package check.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const repository = "https://github.com/kylelloyd63-star/ops-drift-gate";

export function verifyExamples(text, registry) {
  const { latest, next } = registry["dist-tags"];
  assert.match(latest, /^\d+\.\d+\.\d+$/);
  assert.match(next, /^\d+\.\d+\.\d+-/);
  const pins = new Set();
  const archives = new Set();
  let viewer = false;
  for (const line of text.split(/\r?\n/)) {
    if (!/^\s*npx\s+.*ops-drift-gate/.test(line)) continue;
    const command = line.trim().replace(/^npx\s+(?:(?:--yes|-y)\s+)?/, "");
    if (command.startsWith("--package=")) {
      const match = command.match(/^--package=(\S+)\s+ops-drift\s+\.$/);
      assert.ok(match, "Unexpected archive example");
      archives.add(match[1]);
      continue;
    }
    const match = command.match(/^ops-drift-gate@(\S+)(?:\s|$)/);
    assert.ok(match, "Pin each npx command");
    const pin = match[1];
    assert.ok([latest, next].includes(pin) && registry.versions.includes(pin), `Unknown npm channel ${pin}`);
    pins.add(pin);
    if (/(?:^|\s)--view(?:\s|$)/.test(command)) {
      assert.equal(pin, next, "The viewer requires the preview");
      viewer = true;
    }
  }
  assert.ok(viewer && pins.has(latest) && pins.has(next), "Show both npm channels and the viewer");
  for (const [label, pin] of [["stable", latest], ["preview", next]]) {
    assert.ok(text.includes(`[npm ${label} ${pin}](https://www.npmjs.com/package/ops-drift-gate/v/${pin})`));
  }
  const actions = [...text.matchAll(/uses:\s*kylelloyd63-star\/ops-drift-gate@(\S+)/g)];
  const tag = actions[0]?.[1];
  assert.match(tag, /^v\d+\.\d+\.\d+$/);
  assert.ok(actions.every(match => match[1] === tag));
  const version = tag.slice(1);
  const file = `ops-drift-gate-${version}.tgz`;
  const url = `${repository}/releases/download/${tag}`;
  assert.ok(text.includes(`[GitHub release and Action ${tag}](${repository}/releases/tag/${tag})`));
  assert.deepEqual([...archives], [`${url}/${file}`]);
  assert.ok(text.includes(`[SHA256SUMS](${url}/SHA256SUMS)`));
  const sha256 = text.match(/expected SHA-256 for this archive is \x60([a-f0-9]{64})\x60/)?.[1];
  assert.ok(sha256, "Show the release digest next to the example");
  return { version, file, url, sha256 };
}

if (import.meta.main) {
  const options = { encoding: "utf8", timeout: 45000 };
  const registry = JSON.parse(execFileSync(process.execPath, [
    process.env.npm_execpath, "view", "ops-drift-gate", "versions", "dist-tags", "--json",
    "--registry=https://registry.npmjs.org", "--prefer-online", "--fetch-retries=1"
  ], options));
  const { version, file, url, sha256 } = verifyExamples(readFileSync("README.md", "utf8"), registry);
  const ref = `refs/tags/v${version}`;
  execFileSync("git", ["ls-remote", "--exit-code", "--tags", repository + ".git", ref], options);
  const download = name => execFileSync("curl", ["--fail", "--silent", "--show-error", "--location",
    "--proto", "=https", "--max-time", "40", url + "/" + name], { timeout: 45000 });
  assert.equal(download("SHA256SUMS").toString(), sha256 + "  " + file + "\n");
  assert.equal(createHash("sha256").update(download(file)).digest("hex"), sha256);
  console.log("Verified npm", registry["dist-tags"], "and GitHub tag, archive and checksum", ref);
}
