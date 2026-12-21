# Changelog

## Unreleased

- Check the stable and preview npm tags, the GitHub Action tag and both downloadable files against the installation examples.
- Separate rebuilding an immutable GitHub release from staging it on npm. Verification is the default. Staging and maintainer approval are explicit steps.

## 0.1.5

- Contributor tests exercise every stress case without failing on host scheduling delays. Run `npm run benchmark` for the original timing budgets with a warmup and three measured samples.
- GitHub releases have a draft verification step for the offline-tested package and its SHA-256 checksum. A failed comparison leaves the draft unpublished.
- The npm workflow checks registry availability and the release tag before staging the tested tarball. It reports authentication failures without printing token details. Approval still requires a maintainer with 2FA.

## 0.1.4

- The quick start distinguishes published npm versions from GitHub Action tags. CI checks that both are available before recommending them.
- Run `npm run demo` in a source checkout to see how a missing service, a starter manifest and a completed handoff affect strict CI.
- The suggested `init` command preserves `--include-tests` when those paths supplied the findings.
- The CLI and Action summary identify missing custody fields for every blocking instance, including ignored providers and services found only in the manifest. Undocumented findings show the provider ID to use in an existing manifest. The JSON schema, policies and exit codes are unchanged.

## 0.1.3

No new blocking detectors. A repository that passed with 0.1.2 passes with 0.1.3, and exit codes are unchanged.

- Command-line mistakes say what was wrong and point at `--help`. An unknown option, a second path, and `--manifest` without a value each have their own message. In 0.1.2 they all printed `SCAN_OR_CONFIGURATION_ERROR`.
- A scan path that does not exist reports `SCAN_ROOT_NOT_FOUND`.
- An incomplete scan names the offending path in the text report, for example `SYMLINK_OR_JUNCTION at .venv/lib64`, and adds a one-line hint. Links are still rejected and never followed.
- Manifest errors name the file and the line, for YAML and JSON manifests: `INVALID_YAML_INDENTATION (ops.yaml line 7)`.
- Reports list unevaluated candidates: credential-shaped environment variable names that no provider rule covers. They are informational, never change the status or the exit code, and report names only. A PASS with candidates says that it covers known providers only.
- Unevaluated candidate locations are deterministic: when a name appears in several files, the report names the first occurrence in path order, on every platform.
- `--json` adds `unevaluated_candidates` and `summary.unevaluated_candidate_count`. A warning can carry `path`, `line`, or `message`. Nothing was removed or renamed. A command-line mistake has the code `USAGE_ERROR`.
- The README manifest example is valid standard YAML, and the two-space indentation rule is documented. The README lists every supported provider and says what a PASS does and does not cover.
- The npm publish workflow sends stable versions to `latest` and prereleases to `next`, refuses a version that is already published, and refuses a commit that the matching version tag does not point at.
- Tests resolve the temp folder before use, so the suite runs where the temp folder sits behind a symbolic link, as on macOS. CI adds macOS.
- The copyright holder is Dripstatic Studios LLC, and the package and GitHub Action author strings match.
- Not listed under 0.1.2 at the time: since 0.1.2, hyphen- or underscore-prefixed secret and credential data files such as `secrets-prod.json` are skipped without being read.

## 0.1.2

- Read `tool.version` from `package.json` for `--version` and `--json`. This fixes the published 0.1.1 report, which printed `0.1.0`.
- Skip `test/`, `tests/`, `__tests__/`, and `fixtures/` directories, plus `*.test.*` and `*.spec.*` files, unless `scan.include_tests` is true or `--include-tests` is set.
- Add `ops-drift init`, which writes a starter `ops.yaml` and does not overwrite an existing manifest. A missing-manifest failure names that command.
- Detect form backends (FormSubmit, Formspree, Netlify Forms, Getform, and Web3Forms), GitHub Pages, Netlify, Cloudflare Pages, custom domains, npm publish configuration, and PyPI.
- Add optional `--hygiene` checks for secret-shaped tokens, personal email providers, and absolute local paths. Matched text is not copied into the report.
- Report `confidence` after scoped ignores are applied; retain `activeConfidence` as a deprecated compatibility alias with the same value.
- Upgrading from 0.1.1 can turn a previous pass into a failure. Form actions, form script sources, hosting files, package-registry publish steps, and custom-domain keys in known hosting configs are blocking evidence. A bare hostname stays informational.
- Keep hostname, form, email, and registry patterns bounded, and check the scan time limit between pattern checks inside a file.
- Scheduled-job matching uses horizontal whitespace only. A private `publishConfig.registry` or `npm publish --registry` target is not the public npm Registry. Netlify form attributes count only on a form tag. A fetch to a form endpoint counts as integration evidence. Cloudflare Pages workflow matching stays inside one step. Hygiene skips non-UTF-8 documentation instead of failing the scan, still flags a hardcoded secret next to an Actions expression, and recognizes more absolute-path shapes without reading lockfiles.
- Actions expression checks are linear and bounded. A shell tilde is not an absolute path. A form host counts only as a string argument of a call, including a JSX attribute after a braced value. A setup-node `registry-url` for another registry keeps a plain npm publish in that job off the public npm Registry. Cloudflare Pages workflow matching stays inside one step of one job. Hygiene recognizes the root user's home directory and ignores the hosted-runner home directory and a one-character drive segment.
- Workflow lines are searched only within the line. Quoted strings end at a newline, regex literals are skipped, and HTML, Vue, and Svelte calls are read from script blocks. A package registry and the registry in effect at each publish decide whether a plain publish is the public npm Registry. Object `url` arguments count. Cloudflare Pages uses the action command, not a comment or step name. An Actions expression with a literal fallback is still a secret. A root-relative web link is not a local path. A JSX regex does not hide a later form attribute.
- A private registry suppresses only the package or workspace that publish actually targets. Only the top-level `url` of an HTTP call config counts. Cloudflare Pages ignores an inline comment and still reads a step that starts with `with:`. Hygiene keeps image sources, CSS urls, and `*url` assignments, and still ignores a root-relative href, action, or Markdown link. A quoted string fallback in an Actions expression still counts.
- Workspace publish targets follow the packages npm would publish, including `--workspaces=false`, `--include-workspace-root`, and the job working directory. A shell comment cannot change that target. Object `url` counts only on a request config. Cloudflare Pages stops at the `with` block and ignores a comment in a block command. Hygiene keeps Markdown images, code arguments, and shell variables, and still reads a quoted secret that contains an escaped quote. An empty or secret-reference fallback is not a hardcoded secret.
- A nested `**` workspace glob and a parent directory selector still count as a public publish. A job-level working directory applies whether it is written before or after `steps`.
- Workspace globs match a `*` or `?` inside one path segment, and a parent-directory selector is a direct lookup. Both stay inside the scan time limit.
- A workspace pattern that uses a character class, brace, extglob, or exclusion stays a possible match under its literal prefix, so that syntax cannot hide a public package.

## 0.1.1

- Skip Docker auth config, common service-account JSON, `auth.json`, `.npmrc`, `.pypirc`, `.netrc`, and common SSH private-key filenames without reading their contents.
- Enforce canonical LF line endings in packaged files and normalize repository text to LF for reproducible cross-platform packages.
- Publish to npm through OIDC trusted publishing with staged releases that require maintainer 2FA approval.
- Known issue: `--json` output reports `tool.version` as `0.1.0`; `--version` correctly prints `0.1.1`. Fixed in 0.1.2.

## 0.1.0 — release candidate

- Deterministic repository scanner for operational dependency and custody drift.
- Instance-aware `ops.yaml` with strict schema validation and optional custody enforcement.
- Exact environment-template exemptions and protected handling for known secret-bearing files.
- Confined Action paths, rejection of links/junctions and candidate hardlinks, bounded iterative traversal, and explicit incomplete errors.
- Direct Git index validation to reject tracked symlink representations consistently across Linux and Windows.
- Audit-wide mutation detection and an explicit stable-working-tree execution contract.
- Scoped ignore records with reasons and explicit broad acknowledgements.
- Duplicate JSON/YAML declaration rejection, encoding/parser/resource bounds, and prototype-shaped key rejection.
- Safe terminal, summary, JSON, and GitHub Action output rendering.
- Linux/Windows CI with read-only permissions, immutable external Action references, no persisted checkout credentials, and packed-artifact validation.
