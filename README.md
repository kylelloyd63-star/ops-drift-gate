# Ops Drift Gate

**You inherited the repo. Who owns the services that keep it running?**

**Free and open source (MIT).** Scan locally, write a custody manifest, enforce it in CI, and review and export reports without an account.

AI-assisted apps can accumulate hosting, databases, payments, email, DNS, OAuth, scheduled jobs, CI/CD, API accounts, environment variables, and billing relationships faster than anyone documents them. A repository can be perfectly clonable and still be impossible to take over safely.

Built for teams shipping and inheriting software: founders, platform engineers, agencies, and maintainers who need a reliable handoff when a repository changes owners or operators.

Ops Drift Gate makes that handoff reviewable:

- **Find the operational footprint** from known repository signals, with evidence and confidence attached.
- **Record who can keep it running** in a small, human-maintained manifest: service instances, owners, billing responsibility, transferability, and recovery references.
- **Catch drift in pull requests** with a local-first CLI or GitHub Action, without sending repository contents to a hosted service.

It is a focused operational-readiness check, not an exhaustive cloud inventory or a guarantee that every dependency will be detected. Detected evidence points to files; people confirm account ownership and custody.

Ops Drift Gate is a deterministic scanner that answers:

1. **What external operational dependencies does this repository appear to use?**
2. **Which detected providers have human-maintained service instances in the custody manifest (`ops.yaml`, `ops.yml`, or `ops.json`)?**
3. **Optionally: are production-required instances missing critical custody information?**

It never guesses account ownership. Machine-detected evidence and human-confirmed custody facts remain separate.

## Status

**This branch is under review.** Its source includes work after the published preview, even though the package version still reads `0.2.0-rc.0`. Use `npm view ops-drift-gate dist-tags` to check the registry.

- [npm stable 0.1.2](https://www.npmjs.com/package/ops-drift-gate/v/0.1.2) supplies the basic CLI and custody checks.
- [GitHub v0.1.5](https://github.com/kylelloyd63-star/ops-drift-gate/releases/tag/v0.1.5) supplies the CLI archive, checksums and [tagged Action](https://github.com/kylelloyd63-star/ops-drift-gate/tree/v0.1.5).
- [npm preview 0.2.0-rc.0](https://www.npmjs.com/package/ops-drift-gate/v/0.2.0-rc.0) supplies the local viewer and Markdown handoff. Use the exact preview version for `--view`.

v0.1.2 skips test and fixture paths by default, adds `ops-drift init`, and detects form backends, static hosting, custom domains, and package registries. `--json` reports `tool.version` from `package.json`. In 0.2, `--handoff` generates a local Markdown brief with evidence paths and unresolved custody fields, never custody values or evidence contents. Optional `--hygiene` checks look for secret-shaped tokens, personal email providers, and absolute local paths without copying the matched text into the report.

**Upgrading from 0.1.1.** Version 0.1.2 adds blocking detectors. A form action, a form script source, a hosting file, a package-registry publish step, or a custom-domain key in a known hosting config can fail a repository that previously passed, until that provider is recorded in `ops.yaml`. A bare hostname in `.js`, `.html`, or `.py` stays informational and does not fail the gate by itself.

The core has zero runtime dependencies and requires Node 24+.

Run in an isolated stable checkout, before executing target code and with no concurrent writer. See [supported execution and limits](docs/execution-model.md). A complete result does not establish filesystem isolation.

Provider detection includes Vercel, Netlify, GitHub Pages, Cloudflare, Cloudflare Pages, custom domains, Supabase, Stripe, Resend, Twilio, Firebase, AWS, Sentry, OpenAI API, GitHub Actions, scheduled jobs, FormSubmit, Formspree, Netlify Forms, Getform, Web3Forms, the npm registry, and PyPI.

## Quick start

From a source checkout:

```bash
node src/cli.js .
```

To use the published npm package from any machine with Node 24+:

```bash
npx --yes ops-drift-gate@0.1.2 .
```

Write a starter custody manifest from what the scanner found. `init` refuses to overwrite `ops.yaml`, `ops.yml`, or `ops.json`:

```bash
node src/cli.js init .
```

The published versions and this review branch have separate release states. Use the [release guide on main](https://github.com/kylelloyd63-star/ops-drift-gate#releases) for staging and approval.

## Create an operational handoff brief

With the preview package, save the report outside the checkout and launch the viewer.

```sh
npx --yes ops-drift-gate@0.2.0-rc.0 . --json > ../ops-drift-report.json
npx --yes ops-drift-gate@0.2.0-rc.0 --view
```

Open the loopback URL printed by the CLI, choose **Review JSON report**, then **Download handoff brief**. The report is read locally in your browser and is not uploaded. The brief includes known evidence and unresolved custody fields, not owner names, billing details, or recovery references. See [the explorer guide](web/README.md) for limitations and the full workflow.

Gate undocumented providers in CI:

```bash
node src/cli.js . --ci
```

Also require complete custody for production-required service instances:

```bash
node src/cli.js . --ci --require-custody
```

## The custody manifest

Service keys are **instance IDs**, not provider names. That means one repository can document multiple Stripe accounts, AWS accounts, Vercel projects, environments, or other instances without changing the schema later.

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

Indent with exactly two spaces per level. Tabs and other widths are rejected. Put a value in double quotes when it contains a colon followed by a space, as the recovery procedures above do, so that other YAML tools read the file the same way. When the manifest is invalid, the error names the file and the line, for example `INVALID_YAML_INDENTATION (ops.yaml line 7)`.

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

The scanner collects environment variable **names** from source, workflow files, and the three env templates. A name that looks like a credential or a service endpoint (it contains a part such as `KEY`, `SECRET`, `TOKEN`, `PASSWORD`, `DSN`, `URL`, `URI`, `ENDPOINT`, `WEBHOOK`, `CREDENTIALS`, `CLIENT_ID`, or `API`) and that no provider rule covers is listed as an unevaluated candidate:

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

Tags `v0.1.2` and later accept six inputs: `path`, `manifest`, `fail_on_undocumented`, `require_custody`, `hygiene`, and `include_tests`. The older `v0.1.1` tag accepts only the first four.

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
          manifest: ops.yaml
          fail_on_undocumented: true
          require_custody: true
```

For maximum immutability, pin the reviewed release commit SHA instead of the version tag.

From a checkout of the current source, the Action also accepts `hygiene` and `include_tests`:

```yaml
      - uses: ./
        with:
          path: .
          manifest: ops.yaml
          fail_on_undocumented: true
          require_custody: true
          hygiene: false
          include_tests: ""
```

Inputs:

- `path` — repository path confined to `GITHUB_WORKSPACE`; links and junctions are rejected.
- `manifest` — optional path confined to the scan root. Blank discovers `ops.yaml`, `ops.yml`, or `ops.json`.
- `fail_on_undocumented` — fail for strong/corroborated providers with no manifest instance.
- `require_custody` — also fail when production-required documented instances lack owner, billing owner, transferability, or a recovery-procedure reference.
- `hygiene` — added in `v0.1.2`. Also run the optional secret-pattern, personal-email, and absolute-local-path checks. Default `false`.
- `include_tests` — added in `v0.1.2`. Set to `true` or `false` to override the manifest. Leave it blank to use `scan.include_tests`.

The Action uses the Node 24 JavaScript Action runtime.

Action booleans accept exactly `true` or `false`. Outputs are fixed numeric counts, `complete`, and `status` (`pass`, `fail`, or `error`). Incomplete scanning is an error even when the undocumented-provider gate is disabled. The scanner needs no write permissions, provider credentials, or outbound network.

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

Every error prints a code, the place it happened when there is one, and a one-line hint.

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
ops-drift [path] [--ci] [--json | --handoff] [--manifest ops.yaml] [--require-custody] [--hygiene] [--include-tests]
ops-drift init [path] [--include-tests]

--ci                exit 2 when the gate has blocking findings
--json              emit machine-readable JSON
--handoff           emit a Markdown operational handoff brief; excludes custody values
--manifest <path>   use a specific manifest path
--require-custody   fail for incomplete custody on production-required instances
--hygiene           check for secret patterns, personal emails, and absolute local paths
--include-tests     scan test and fixture paths that are skipped by default
--help              show help
--version           show version

init                write a starter ops.yaml; refuses to overwrite an existing manifest
```

Generate and save a local handoff brief with `ops-drift . --handoff > ops-handoff.md`. It lists known signals, evidence locations, and unresolved fields without printing custody values or evidence contents.

## Source Family integration

The SourceInk → SourceBridge → SourceToMe transfer receipt contract is documented in [the Source Family integration guide](docs/source-family-integration.md). It can check that the source and imported bytes match recorded hashes locally; it does **not** claim to prove that data stayed on-device or authenticate who created a receipt.

## What this is not

Ops Drift Gate is not a vulnerability scanner, SBOM replacement, cloud inventory platform, or AI code reviewer. Optional `--hygiene` checks are narrow pattern checks, not a secrets scanner.

It focuses on **operational custody drift**: a codebase gains a production dependency, but the durable record of who controls it, pays for it, transfers it, or recovers it does not keep up.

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

```bash
npm ci
npm run check
npm run package-check
```

To measure latency on a quiet machine, run `npm run benchmark`. It runs serially with a warm-up and three timed samples per case. The ordinary tests still exercise the same large inputs and check correctness.

CI runs the full syntax/test check on Linux, Windows, and macOS, **and** exercises the repository as an actual local GitHub Action with `uses: ./`.

## Releases

This branch has no separate published package. Only a maintainer can approve staging and publication. Follow the [release instructions on main](https://github.com/kylelloyd63-star/ops-drift-gate#releases). Changes after the published release candidate require a new version before publication.

Check the provenance statement on the npm page of the version you install. Versions `0.1.2` and earlier and the `0.2.0-rc.0` preview were published without one.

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
