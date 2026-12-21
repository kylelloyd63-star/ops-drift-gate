# Ops Drift Gate

**You inherited the code. Who can recover the production Stripe account?**

Ops Drift Gate checks a repository for signs of external services and compares them with a file your team maintains. When a pull request adds a payment processor, hosting provider, or email service, CI can flag the change until someone records who owns it, who pays, and how to recover access.

[GitHub Action](#github-action) · [Report viewer](#try-the-02-preview) · [Supported providers](#what-it-detects) · [Example manifest](#the-custody-manifest) · [Troubleshooting](#troubleshooting)

## Quick start

Use the stable npm CLI **0.1.2** with **Node.js 24+**. Run this in a fresh checkout of your project before running its scripts or starting any file watchers. [Compare versions](#choose-a-version) for the GitHub release or viewer preview.

```bash
npx --yes ops-drift-gate@0.1.2 .
```

The first scan is read-only. After npm downloads the tool, scanning works offline with zero runtime dependencies. It needs no provider credentials, runs no project code, and sends no telemetry. See [supported execution and limits](docs/execution-model.md).

**Want to try a sample first?** From a checkout of Ops Drift Gate, run `npm run demo`. It walks through the Stripe example below in a temporary directory and cleans up afterward. No install step is needed.

For example, a project with `stripe` in `package.json` and no custody manifest produces this finding.

```text
! Stripe [payments] (strong) — undocumented
    package.json — package dependency matching stripe
```

The scanner can point to Stripe in the code. Only your team can confirm which accounts you use and who controls them.

### Turn a finding into a handoff

When the report suggests `ops-drift init`, use the command below to create a starter `ops.yaml` from strong and corroborated findings. Skip this step if you already have `ops.yaml`, `ops.yml`, or `ops.json`. The command refuses to overwrite an existing manifest.

```bash
npx --yes ops-drift-gate@0.1.2 init .
```

Replace each placeholder with the service's purpose, production status, owner, billing owner, transferability, and a reference to a protected recovery procedure. Keep credentials and recovery codes out of Git. See the [Stripe example](#the-custody-manifest).

```bash
npx --yes ops-drift-gate@0.1.2 . --ci --require-custody
```

| What changed in the Stripe example | `--ci` | `--ci --require-custody` |
| --- | --- | --- |
| Stripe is in the code only | FAIL | FAIL |
| `init` recorded Stripe with empty custody fields | PASS | FAIL |
| The team filled in the production account's custody fields | PASS | PASS |

Without `--ci`, a complete scan exits `0` even if the report says FAIL. With `--ci`, blocking findings exit `2`. An error or incomplete scan exits `1` in either mode. Use `--json` for automation.

### Choose a version

| Channel | What you get |
| --- | --- |
| [npm stable 0.1.2](https://www.npmjs.com/package/ops-drift-gate/v/0.1.2) | The commands above, including `init`, JSON output and strict custody checks |
| [GitHub release and Action v0.1.5](https://github.com/kylelloyd63-star/ops-drift-gate/releases/tag/v0.1.5) | The same gates, missing fields for every blocking account, and a list of [unevaluated candidates](#unevaluated-candidates) |
| [npm preview 0.2.0-rc.0](https://www.npmjs.com/package/ops-drift-gate/v/0.2.0-rc.0) | A [local report viewer](#try-the-02-preview) built before the 0.1.3 diagnostics |

The npm tags are `latest` for stable and `next` for the preview. Verify them with `npm view ops-drift-gate dist-tags`. Only the preview below includes `--view`. The [changelog](https://github.com/kylelloyd63-star/ops-drift-gate/blob/main/CHANGELOG.md) also covers GitHub-only versions.

### Run the GitHub release

To run the **0.1.5 CLI**, use its attached archive directly.

```bash
npx --yes --package=https://github.com/kylelloyd63-star/ops-drift-gate/releases/download/v0.1.5/ops-drift-gate-0.1.5.tgz ops-drift .
```

To check the download before running it, save the [archive](https://github.com/kylelloyd63-star/ops-drift-gate/releases/download/v0.1.5/ops-drift-gate-0.1.5.tgz) and [SHA256SUMS](https://github.com/kylelloyd63-star/ops-drift-gate/releases/download/v0.1.5/SHA256SUMS) in a new directory. Run `sha256sum -c SHA256SUMS` on Linux or `shasum -a 256 -c SHA256SUMS` on macOS. On Windows compare `(Get-FileHash .\ops-drift-gate-0.1.5.tgz -Algorithm SHA256).Hash` with the file. The expected SHA-256 for this archive is `609ab2648ce5076f7bfc0d7f5cd7a12771213f3422ec8e97f44bf71b60e60eda`.

## Try the 0.2 preview

The preview runs a local report viewer. In the built-in sample below, Stripe has an owner and a billing contact, but the recovery procedure is missing.

![The preview lists four sample services. The selected Stripe account has an incomplete custody record because the recovery procedure is missing.](https://raw.githubusercontent.com/kylelloyd63-star/ops-drift-gate/main/docs/viewer-preview.png)

To review your own project, save the report **outside** the checkout and start the viewer.

```bash
npx --yes ops-drift-gate@0.2.0-rc.0 . --json > ../ops-drift-report.json
npx --yes ops-drift-gate@0.2.0-rc.0 --view
```

Open the printed URL and select **Review JSON report**. Load `ops-drift-report.json`, then choose **Download handoff brief** to export Markdown. Review the brief before sharing it. Repository-relative paths can reveal project details.

## What it detects

The scanner looks for evidence of these providers and operational dependencies.

- **Hosting:** Vercel, Netlify, GitHub Pages, Cloudflare Pages
- **Backend, data, and cloud:** Supabase, Firebase, AWS, Cloudflare
- **Payments, email, and messaging:** Stripe, Resend, Twilio
- **Forms:** FormSubmit, Formspree, Netlify Forms, Getform, Web3Forms
- **Observability and AI:** Sentry, OpenAI API
- **Automation and release:** GitHub Actions, scheduled jobs, the npm registry, PyPI
- **DNS:** custom domains

**A PASS applies only to the enabled checks and the files in scope.** Unknown providers can go undetected. Weak evidence alone stays informational, and a team can explicitly ignore findings with a reason. Review the [confidence model](#confidence-model) before enforcing a gate.

## The custody manifest

Each service key identifies **one instance**. Use the `provider` field to connect that instance to a scanner finding. For example, separate production and test accounts can share the provider ID `stripe`.

```yaml
version: 1
services:
  stripe-production:
    provider: stripe
    purpose: production payments
    required_for_production: true
    custody:
      owner: Payments team
      billing_owner: Finance
      transferable: true
      recovery_procedure: "Protected runbook: PAYMENTS-01"

  stripe-test:
    provider: stripe
    purpose: payment testing
    required_for_production: false
    custody:
      owner: Engineering
      billing_owner: Engineering
      transferable: true
      recovery_procedure: "Protected runbook: PAYMENTS-TEST"
```

The v0.1 parser deliberately supports a small mapping-only YAML subset: nested key/value mappings, strings, booleans, numbers, and nulls. No arrays, anchors, tags, or executable YAML features.

Indent with exactly two spaces per level. Tabs and other widths are rejected. Put a value in double quotes when it contains a colon followed by a space, as the recovery procedures above do, so that other YAML tools read the file the same way. Starting with 0.1.3, manifest errors include locations such as `INVALID_YAML_INDENTATION (ops.yaml line 7)`.

Test and fixture paths are skipped unless the manifest opts in:

```yaml
scan:
  include_tests: true
```

`scan.include_tests` accepts only a boolean. The CLI flag `--include-tests` forces those paths on for one run. Omitted, the default is to skip directories named `test`, `tests`, `__tests__`, or `fixtures`, and files named `*.test.*` or `*.spec.*`.

### Reasoned ignores

A detected provider can be explicitly acknowledged as a false positive or intentionally irrelevant, but an ignore must carry a reason:

```yaml
ignores:
  legacy-sentry-fixture:
    provider: sentry
    path_prefix: test/fixtures/legacy/
    reason: SDK appears only in a dead migration fixture
```

The prefix matches a complete path component, not similarly named siblings. Ignored evidence remains visible; confidence and enforcement are recalculated from the remaining evidence. A provider-wide ignore requires `provider`, `reason`, and the explicit acknowledgement `scope: all`. Legacy provider-keyed ignores must be migrated; implicit broad ignores are errors.

Unknown ordinary fields are errors at the root, service, custody, and ignore levels. `x-*` fields accept bounded inert scalar/mapping metadata; they never alter policy and are not echoed in machine reports. Arrays are unsupported. IDs are 1–128 ASCII letters, digits, dots, underscores, or hyphens, starting with a letter or digit. Duplicate YAML or JSON keys and prototype-shaped keys are errors. Multiple default manifests are ambiguous and fail. An explicitly selected missing manifest fails. Custody text must be a nonempty string or null. Strict custody checks every declared production-required or unknown-production instance, including manifest-only inventory; only `required_for_production: false` exempts an instance.

## Confidence model

Evidence is classified deterministically.

- **strong** — package dependency, environment-variable name, known operational file, workflow file, or an explicit integration signature such as a form action, a script source, a `fetch` or HTTP call whose URL argument or top-level object `url` is a form endpoint, a package-registry publish step, or a hosting configuration key. A publish command that names another registry, a `publishConfig.registry` value for the package being published, or a plain publish while that registry is the one in effect is not the public npm Registry. A private registry on one package does not change a publish of a different package. A later registry setting does not change an earlier publish.
- **corroborated** — multiple non-strong signals agree.
- **weak** — one content signature only, including a bare hostname.

Weak findings are reported but do **not** fail the undocumented-provider gate until corroborated. A stray hostname or class name does not break CI by itself.

## Unevaluated candidates

The scanner collects environment variable **names** from source, workflow files, and the three env templates. Starting with 0.1.3, it lists names that look like credentials or service endpoints and have no matching provider rule. These include names with parts such as `KEY`, `SECRET`, `TOKEN`, `PASSWORD`, `DSN`, `URL`, `URI`, `ENDPOINT`, `WEBHOOK`, `CREDENTIALS`, `CLIENT_ID`, or `API`.

```text
Unevaluated candidates: 2
  Credential-shaped environment variable names that no provider rule covers. Informational; they never change the gate.
    CLERK_SECRET_KEY — src/auth.js:4
    DATABASE_URL — src/db.js:1
Gate status: PASS
PASS covers the providers this version knows. Review the 2 unevaluated candidate(s) listed above yourself.
```

Candidates are informational. They never create provider evidence and never change the status, the blocking findings, or the exit code. Only names are reported, never values. `GITHUB_*` names and an application's own address (`BASE_URL`, `NEXT_PUBLIC_APP_URL`, and similar) are left out. A provider that is used only through a package, with no environment variable in the scanned files, does not appear here.

## GitHub Action

See the [v0.1.5 Action source](https://github.com/kylelloyd63-star/ops-drift-gate/tree/v0.1.5). Start with a report on each pull request. Save this as `.github/workflows/ops-drift.yml`. It uses read-only permissions and runs in a separate job before any project scripts. The report appears in the job summary. Scan errors still fail the job.

```yaml
name: Operational custody check
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  ops-drift:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7
        with:
          persist-credentials: false
      - uses: kylelloyd63-star/ops-drift-gate@v0.1.5
        with:
          path: .
          fail_on_undocumented: false
          require_custody: false
```

**Adding the workflow introduces a dependency on GitHub Actions itself.** Add the workflow before running `init`, or add a service with `provider: github-actions` to your existing manifest. You can see how this project records it in [ops.yaml](https://github.com/kylelloyd63-star/ops-drift-gate/blob/main/ops.yaml).

To enforce coverage, change `fail_on_undocumented` to `true`. Once your team has reviewed ownership and recovery details, also set `require_custody` to `true`. To pin the Action immutably, replace the version tag with the full commit SHA you reviewed.

### Action inputs

- `path` — repository path confined to `GITHUB_WORKSPACE`; links and junctions are rejected.
- `manifest` — optional path confined to the scan root. Blank discovers `ops.yaml`, `ops.yml`, or `ops.json`.
- `fail_on_undocumented` — fail for strong/corroborated providers with no manifest instance.
- `require_custody` — also fail when production-required documented instances lack owner, billing owner, transferability, or a recovery-procedure reference.
- `hygiene` — added in `v0.1.2`. Also run the optional secret-pattern, personal-email, and absolute-local-path checks. Default `false`.
- `include_tests` — added in `v0.1.2`. Set to `true` or `false` to override the manifest. Leave it blank to use `scan.include_tests`.

The Action uses the Node 24 JavaScript Action runtime.

Action booleans accept exactly `true` or `false`. Outputs include `complete`, `status` (`pass`, `fail`, or `error`), `undocumented_count`, and `unknown_custody_count`. The last count stays zero when `require_custody` is disabled. Incomplete scanning is an error even when the undocumented-provider gate is disabled. The scanner needs no write permissions, provider credentials, or outbound network.

## Evidence model

A provider can be detected from evidence such as:

- a package dependency (`stripe`, `@supabase/supabase-js`)
- a known operational file (`vercel.json`, `wrangler.toml`, GitHub workflows)
- an environment-variable **name** (`STRIPE_SECRET_KEY`, `SUPABASE_URL`)
- a provider-specific hostname, form action, script source, or API signature
- a package registry publish signal (`publishConfig`, an npm publish workflow, or a PyPI upload workflow)
- a hosting or custom-domain file (`vercel.json`, `netlify.toml`, `wrangler.toml`, GitHub Pages `CNAME`)
- scheduled-job configuration

Each finding records repository-relative evidence and, when possible, a line number.

All four Node dependency groups (runtime, development, peer, optional) remain strong evidence of repository use. This does not assert production use or account ownership. Documentation `.md`/`.txt` files do not supply signals; dependency `requirements*.txt` files remain candidates.

## Completion, limits, and machine output

Exit codes: `0` for a complete scan with enabled policies passing; `1` for path, manifest, I/O, encoding, resource, or incomplete-scan errors; `2` for a complete scan with blocking policy findings under `--ci`. Without `--ci`, policy findings remain visible and do not change the CLI exit code. `--json` emits schema v1 with `status`, `complete`, relative paths, findings, hygiene results, manifest-only inventory, active blocking findings, and warning codes. Since 0.1.3 it also carries `unevaluated_candidates` and `summary.unevaluated_candidate_count`, and a warning can carry a repository-relative `path`, a manifest `line`, or, for a command-line mistake, a `message`. These fields are additions; nothing was removed or renamed. A command-line mistake has the code `USAGE_ERROR` and a scan path that does not exist has `SCAN_ROOT_NOT_FOUND`; both previously appeared as `SCAN_OR_CONFIGURATION_ERROR`. `tool.version` is the `version` field of this package's `package.json`. A finding's `confidence` is recalculated after scoped ignores; `activeConfidence` remains as a deprecated compatibility alias with the same value. Custody values and raw source lines are not echoed. Diagnostics do not include raw exceptions or stack traces.

Default limits: 100,000 visited entries; 10,000 candidate files; 1 MiB per candidate; 256 MiB total candidate bytes; 64 path components; 20,000 evidence/variable-name records; one million ignore comparisons and 20,000 matched-ignore annotations; 30 seconds of scan traversal; manifest 256 KiB, 10,000 keys, depth 16, text fields 2,048 characters; path input 4,096 characters. Limits cause an explicit incomplete error, never a pass. The scan-time budget is checked between files and between pattern checks inside a file. It is cooperative and cannot preempt a blocking filesystem call or a single pattern match. Node API callers may lower traversal limits but cannot raise them.

Excluded directory names: `.git`, `node_modules`, `dist`, `build`, `.next`, `.cache`, `coverage`, `vendor`, plus test and fixture directories (`test`, `tests`, `__tests__`, `fixtures`) unless inclusion is requested. Sensitive files and documentation are outside the declared detection scope. Links, junctions, hardlinked candidates, relevant unreadable/malformed inputs, and invalid UTF-8 or NUL bytes in a provider candidate produce errors. With `--hygiene`, a documentation or extra config file that is not valid UTF-8 is skipped and noted, and that file does not fail the scan. Resource bounds count included entries before content reads. Traversal is iterative and streams directory entries.

Run on a stable checkout with no concurrent writer. Audit-wide metadata checks include files read earlier and the manifest; Linux also verifies opened descriptors through `/proc/self/fd`. Portable Node APIs are not an atomic sandbox. Active-writer inputs are outside the supported deployment contract. See SECURITY.md and docs/execution-model.md.

Git index metadata is checked before source reads. Tracked symlinks are rejected even when Windows materializes them as ordinary text placeholders. Normal index versions 2/3/4 and SHA-1/SHA-256 are supported. Linked worktrees, split/sparse indexes, unmerged entries and submodules are explicitly unsupported and error. The metadata limit is 32 MiB / 100,000 entries; no Git configuration, hooks, target code or link target content is read. Ordinary non-Git directories are supported.

## Secret and privacy handling

Ops Drift Gate is intentionally conservative, but it is **not a secrets scanner**.

- Known secret-bearing files are skipped without reading their contents. This includes real `.env*` files except the three exact example templates, exact or dot-suffixed `secret` / `secrets` / `credential` / `credentials` path components, hyphen/underscore-prefixed secret/credential data files, private-key/container formats, Docker auth config, common service-account JSON, `auth.json`, `.npmrc`, `.pypirc`, `.netrc`, and common SSH private-key filenames. Secret-like source names such as `secretsManager.js` are scanned normally.
- `.env.example`, `.env.sample`, and `.env.template` may be scanned for variable names.
- The scanner does not intentionally extract or report secret values.
- Ordinary source/config files are read for signatures. A secret hardcoded in ordinary source is therefore still in a file the scanner reads.
- JSON/report output uses repository-relative evidence paths and does not include the local absolute repository root.
- Do not put passwords, recovery codes, private keys, or sensitive billing details in `ops.yaml`. Reference protected runbooks instead.

### Optional hygiene checks

`--hygiene` is off by default. When enabled, provider candidates are checked, and so are documentation (`.md` and `.txt`, other than `requirements*.txt`) plus `.cfg`, `.ini`, and `.xml` files. Those extra files do not supply provider evidence. The checks look for:

- secret-shaped tokens (cloud access-key prefixes, GitHub and Slack token prefixes, live Stripe secret prefixes, private-key headers, and quoted assignments to common secret names). A value that is only a GitHub Actions secret or variable expression is not treated as a hardcoded secret. A literal fallback inside that expression, including a quoted string, still counts. An empty string, or a secrets, vars, or github.token reference, does not. A hardcoded value beside an expression still counts.
- personal email providers such as Gmail, Outlook, iCloud, Yahoo, AOL, and Proton, only when the domain ends there
- absolute local paths: a Windows drive path with either slash when the first folder is at least two characters, a Unix or macOS home directory, and the root user's home directory, including an assignment with no space before the path. The Emscripten placeholder home directory and the GitHub-hosted runner home directory are ignored. A shell tilde is not treated as an absolute path. A root-relative `href` or `action`, and a Markdown link to a home or root route, are left out of this check. Lockfiles are not checked for these paths.

These checks report the rule, repository-relative path, and line number. They do not copy the matched secret, address, or path into text or JSON output. They are not a secrets scanner and do not read files the sensitive-path policy already skips. With `--ci`, hygiene findings are blocking.

## Troubleshooting

The source and Action at v0.1.5 include location hints and identify each blocking account. The npm CLI at 0.1.2 reports fewer details. Use `--json` and inspect `blocking` to identify every failing instance, including services listed only in your manifest.

| You see | What it means | What to do |
|---|---|---|
| `SYMLINK_OR_JUNCTION at <path>` | The scan found a symbolic link or junction. Links are rejected, never followed. A Python `.venv`, CocoaPods, and Flutter build folders contain them. | Scan a fresh checkout, or remove the folder named in the message. |
| `SYMLINK_OR_JUNCTION (<your path>)` | The path you passed runs through a link. On macOS, `/tmp` and `/var` are links. | `cd` into the folder and scan `.`. |
| `GIT_DIRECTORY_FILE_UNSUPPORTED` | The folder is a linked Git worktree or a submodule checkout. | Scan an ordinary clone. |
| `INVALID_YAML_INDENTATION (ops.yaml line N)` | The manifest is not indented with two spaces per level, or contains a tab. | Fix the indentation on that line. |
| `UNKNOWN_MANIFEST_FIELD (ops.yaml line N)` | The field is not part of the schema. | Remove it, or rename it with an `x-` prefix. |
| `CANDIDATE_COUNT_LIMIT` or `ENTRY_COUNT_LIMIT` | The folder holds more files than one scan accepts, usually build output or installed dependencies. | Scan a fresh checkout. |
| `npm warn EBADENGINE` | The installed Node is older than 24. | Install Node 24 or newer. |
| The report says FAIL but the command succeeded | Without `--ci` the exit code stays `0`. | Add `--ci` where the gate should stop a build. |

## CLI

```text
ops-drift [path] [--ci] [--json] [--manifest ops.yaml] [--require-custody] [--hygiene] [--include-tests]
ops-drift init [path] [--include-tests]

--ci                exit 2 when the gate has blocking findings
--json              emit machine-readable JSON
--manifest <path>   use a specific manifest path
--require-custody   fail for incomplete custody on production-required instances
--hygiene           check for secret patterns, personal emails, and absolute local paths
--include-tests     scan test and fixture paths that are skipped by default
--help              show help
--version           show version

init                write a starter ops.yaml; refuses to overwrite an existing manifest
```

## Scope

**Operational custody drift** happens when a project gains a dependency and the handoff record falls behind. Ops Drift Gate checks that record against evidence in a checkout. Keep using dedicated tools for secret detection, vulnerability scanning, software bills of materials, and live cloud inventory.

## Design principles

- deterministic core
- evidence before inference
- human confirmation for custody facts
- no intentional secret-value collection
- small attack surface
- multiple real-world service instances supported from v0.1
- weak evidence does not break builds by itself
- useful locally before any hosted service exists
- CI catches operational drift at the PR boundary

## Development

From a checkout of Ops Drift Gate, use Node.js 24+, Git, npm and tar.

```bash
npm ci
npm run check
npm run package-check
```

Run `npm run benchmark` on a quiet machine for the separate latency checks. The ordinary test suite still exercises every stress input and checks the results. The package check installs a local tarball offline and exercises the CLI, imports and Action. Before sharing installation instructions, run `npm run distribution-check` to check the README examples against npm tags, GitHub tags and both release downloads. A separate GitHub workflow runs that network check when installation examples change.

[Contribute a change](https://github.com/kylelloyd63-star/ops-drift-gate/blob/main/CONTRIBUTING.md) · [Report a bug or request a provider](https://github.com/kylelloyd63-star/ops-drift-gate/issues/new/choose) · [Report a security issue privately](https://github.com/kylelloyd63-star/ops-drift-gate/blob/main/SECURITY.md#reporting)

CI runs the full syntax/test check on Linux, Windows, and macOS, **and** exercises the repository as an actual local GitHub Action with `uses: ./`.

## Releases

**Upgrading from 0.1.1.** Version 0.1.2 added blocking detectors for form integrations, hosting files, package publishing and custom domains. Review new findings before enabling enforcement.

1. Test the candidate and tag its commit on `main` with `v<version>`. Create a GitHub release draft at that tag. On Linux, set `umask 022` **before cloning**, use Node 24.22.3 and its bundled npm, and record the SHA-256 from `npm run package-check`. File permissions affect archive bytes.
2. Run **Verify draft assets** on the tagged `main` commit with the numeric draft ID and that digest. This verifies the uploaded archive and checksum before the release becomes immutable. Check both files and publish the GitHub release.
3. Run **Publish npm** on `main` with staging unchecked. It verifies the published release for the version in `package.json`, confirms the tag is in `main` history, rebuilds that exact commit, compares both public downloads and checks npm. This also supports a retry after documentation changes without moving the tag. A successful check does not stage a package.
4. Check `npm trust list ops-drift-gate` and `npm stage list ops-drift-gate` as a signed-in maintainer. The trusted GitHub publisher needs stage permission for `kylelloyd63-star/ops-drift-gate`, workflow `publish-npm.yml`, with no environment. If no stage is pending, run **Publish npm** again with staging checked. Only the separate staging job receives OIDC permission. It checks the downloaded archive against the verified digest and asks npm to stage it.
5. Inspect the pending package, version, contents and tag. Approve it on npm with 2FA. Stable releases use `latest` and prereleases use `next`. Verify the public version, integrity, provenance and an empty-cache install before updating the channel table, matching examples and distribution tests.

Check the provenance statement on the npm page of the version you install. The registry does not list attestations for the 0.1.2 stable release or the 0.2.0-rc.0 preview.

## Roadmap

### v0.1

- deterministic local scanner
- instance-aware `ops.yaml`
- evidence/confidence reporting
- reasoned ignores
- strict optional custody gate
- GitHub Action
- initial service rule set

### v0.2

- local report viewer and Markdown handoff brief (in the `0.2.0-rc.0` preview)
- baseline/diff mode for PRs
- baseline comparison of acknowledgements
- additional ecosystems/providers
- JSON Schema/editor assistance
- measured public-repository accuracy benchmark

### Later: Takeover

A possible paid layer could add private-repository dashboards, organization-wide operational inventories, provider integrations, historical drift, employee/offboarding checks, handoff packets, disaster-recovery reports, and acquisition due-diligence exports.

The open-source scanner should remain independently useful even if that hosted product never exists.

## License

MIT.
