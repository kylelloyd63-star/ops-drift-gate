import { diagnostic, safeText } from "./safety.js";

// One short, fixed sentence per error code. Hints never contain file contents, values, or absolute paths.
const HINTS = new Map([
  ["USAGE_ERROR", "Run `ops-drift --help` for usage."],
  ["SCAN_OR_CONFIGURATION_ERROR", "Unexpected failure. Check the path and options, then run `ops-drift --help`."],
  ["SCAN_ROOT_NOT_FOUND", "The scan path does not exist. Check the spelling, or cd into the repository and scan `.`."],
  ["INVALID_SCAN_ROOT", "The scan path is not a directory."],
  ["INVALID_PATH_INPUT", "The path is empty, too long, or contains characters that are not portable between runners."],
  ["SENSITIVE_SCAN_ROOT", "The scan root is named like a secret store (`secrets`, `credentials`, `.env*`). Scan the repository root instead."],
  ["PATH_OUTSIDE_ROOT", "The path leaves the scan root or the workspace."],
  ["SYMLINK_OR_JUNCTION", "Symbolic links and junctions are rejected, never followed. Remove the link or scan a fresh checkout. If the scan path itself passes through a link, cd into the folder and scan `.`."],
  ["UNSAFE_FILE_TYPE_OR_HARDLINK", "Hardlinked files and special files (sockets, pipes, devices) are rejected. Scan a fresh checkout."],
  ["FILESYSTEM_CHANGED", "A file or folder changed during the scan. Stop other writers and run again."],
  ["GIT_DIRECTORY_FILE_UNSUPPORTED", "Linked Git worktrees and submodule checkouts are unsupported. Scan an ordinary clone."],
  ["GIT_SUBMODULE_UNSUPPORTED", "Repositories with Git submodules are unsupported."],
  ["GIT_TRACKED_LINK_UNSUPPORTED", "The repository tracks a symbolic link. Tracked links are rejected."],
  ["GIT_UNMERGED_INDEX", "The Git index has unmerged entries. Finish the merge and run again."],
  ["GIT_INDEX_LAYOUT_UNSUPPORTED", "Split or sparse Git indexes are unsupported. Scan an ordinary clone."],
  ["GIT_INDEX_MISSING", "The Git index is missing. Scan an ordinary clone."],
  ["INVALID_GIT_INDEX_PATH", "A tracked path contains a backslash, a colon, or a reserved component."],
  ["EXPLICIT_MANIFEST_MISSING", "The file given to --manifest does not exist."],
  ["MULTIPLE_MANIFESTS", "More than one of ops.yaml, ops.yml, and ops.json exists. Keep one."],
  ["SENSITIVE_OR_UNSUPPORTED_MANIFEST_PATH", "The manifest must be a .yaml, .yml, or .json file outside secret-bearing paths."],
  ["MANIFEST_ALREADY_EXISTS", "A custody manifest already exists. `init` never overwrites one."],
  ["INVALID_YAML_INDENTATION", "Indent the manifest with two spaces per level. Tabs and other widths are rejected."],
  ["INVALID_YAML_MAPPING", "Every manifest line must be `key: value`. Lists are not supported."],
  ["INVALID_YAML_STRING", "A quoted value is not closed or contains an invalid escape."],
  ["UNSUPPORTED_YAML_SYNTAX", "Anchors, tags, flow collections, and block scalars are not supported. Use plain `key: value` lines."],
  ["INVALID_MANIFEST_JSON", "The manifest is not valid JSON."],
  ["INVALID_MANIFEST_KEY", "Keys are 1-128 ASCII letters, digits, dots, underscores, or hyphens, starting with a letter or digit."],
  ["DUPLICATE_MANIFEST_KEY", "The same key appears twice in one mapping."],
  ["UNKNOWN_MANIFEST_FIELD", "The field is not part of the manifest schema. Use an `x-` prefix for your own metadata."],
  ["MANIFEST_MAPPING_REQUIRED", "A mapping was expected here."],
  ["MANIFEST_SERVICES_REQUIRED", "The manifest needs a `services:` mapping."],
  ["MANIFEST_PROVIDER_REQUIRED", "Each service needs a `provider:` such as `stripe`."],
  ["INVALID_PRODUCTION_FLAG", "`required_for_production` must be true, false, or null."],
  ["INVALID_TRANSFERABILITY", "`transferable` must be true, false, unknown, or null."],
  ["INVALID_MANIFEST_TEXT", "Text fields must be non-empty, under 2,048 characters, and free of control characters."],
  ["INVALID_MANIFEST_VALUE", "Arrays and non-scalar values are not supported."],
  ["INVALID_SCAN_OPTION", "`scan.include_tests` must be true or false."],
  ["IGNORE_PROVIDER_REQUIRED", "Each ignore needs a `provider:`."],
  ["IGNORE_REASON_REQUIRED", "Each ignore needs a `reason:`."],
  ["IGNORE_EXPLICIT_SCOPE_REQUIRED", "An ignore needs either `path_prefix:` or the explicit `scope: all`."],
  ["INVALID_IGNORE_PATH", "`path_prefix` must be a relative path with forward slashes and no `..`."],
  ["Manifest version must be 1.", "Set `version: 1` at the top of the manifest."],
  ["INVALID_PACKAGE_JSON", "A package.json in the scan is not valid JSON."],
  ["INVALID_UTF8", "A scanned file is not valid UTF-8."],
  ["NUL_IN_TEXT", "A scanned text file contains NUL bytes."],
  ["FILE_SIZE_LIMIT", "A candidate file is larger than 1 MiB."],
  ["TOTAL_BYTES_LIMIT", "The scan exceeded 256 MiB of candidate files."],
  ["CANDIDATE_COUNT_LIMIT", "The scan exceeded 10,000 candidate files. Scan a fresh checkout without build output."],
  ["ENTRY_COUNT_LIMIT", "The scan exceeded 100,000 directory entries. Scan a fresh checkout without build output."],
  ["PATH_DEPTH_LIMIT", "A path is nested more than 64 levels deep."],
  ["EVIDENCE_COUNT_LIMIT", "The scan produced more than 20,000 evidence records."],
  ["SCAN_TIME_LIMIT", "The scan exceeded its 30-second budget."],
  ["INVALID_BOOLEAN_INPUT", "Action booleans accept exactly `true` or `false`."],
  ["GITHUB_WORKSPACE_REQUIRED", "The Action needs GITHUB_WORKSPACE. Use the CLI outside GitHub Actions."]
]);

export function hintFor(code) { return HINTS.get(code) ?? null; }

// `location` is a repository-relative path, or the caller's own scan-path argument.
export function describeDiagnostic(detail, prefix = "ops-drift", location) {
  const place = detail.path ?? (location ? safeText(String(location)) : "");
  const where = place ? ` (${place}${detail.line ? ` line ${detail.line}` : ""})` : detail.line ? ` (line ${detail.line})` : "";
  const lines = [`${prefix}: ${detail.code}${where}`];
  const hint = hintFor(detail.code);
  if (hint) lines.push(`  ${hint}`);
  return lines;
}

export function describeError(error, prefix = "ops-drift", location) {
  return describeDiagnostic(diagnostic(error), prefix, location);
}
