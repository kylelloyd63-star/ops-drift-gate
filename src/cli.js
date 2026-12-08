#!/usr/bin/env node
import { auditRepository } from "./audit.js";
import { writeStarterManifest } from "./init.js";
import { formatReport, handoffMarkdown, machineReport } from "./report.js";
import { describeDiagnostic } from "./hints.js";
import { SafetyError, diagnostic, safeText } from "./safety.js";
import { TOOL_VERSION } from "./version.js";

function usage() {
  return `ops-drift [path] [--ci] [--json | --handoff] [--manifest ops.yaml] [--require-custody] [--hygiene] [--include-tests]
ops-drift init [path] [--include-tests]
ops-drift --view

Scans a repository for external operational dependencies and checks them against a human-maintained custody manifest.

  --ci                exit 2 when the gate has blocking findings
  --json              emit machine-readable JSON
  --handoff           emit a Markdown operational handoff brief; excludes custody values
  --manifest <path>   use a specific manifest path
  --require-custody   also fail for incomplete custody on production-required instances
  --hygiene           also check for secret patterns, personal emails, and absolute local paths
  --include-tests     scan test and fixture paths that are skipped by default
  --help              show this help
  --version           show version
  --view              serve the local report viewer and print its URL

init                write a starter ops.yaml from detected providers; refuses to overwrite
`;
}

// A mistake in the command line itself. The message is fixed text plus the caller's own argument, escaped and shortened.
class UsageError extends Error {}
function shown(value) {
  const text = safeText(String(value));
  return text.length > 64 ? `${text.slice(0, 61)}...` : text;
}
const ROOT_CODES = new Set(["SCAN_ROOT_NOT_FOUND", "INVALID_SCAN_ROOT", "INVALID_PATH_INPUT", "SENSITIVE_SCAN_ROOT", "SYMLINK_OR_JUNCTION"]);
function report(error, root) {
  if (error instanceof UsageError) return [`ops-drift: ${error.message}`, "  Run `ops-drift --help` for usage."];
  const detail = diagnostic(error);
  return describeDiagnostic(detail, "ops-drift", !detail.path && root !== undefined && ROOT_CODES.has(detail.code) ? shown(root) : undefined);
}

function parseArgs(argv) {
  if (argv[0] === "init") return parseInitArgs(argv.slice(1));
  let root = ".", rootSet = false, ci = false, json = false, handoff = false, manifest, requireCustody = false, hygiene = false, includeTests = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") return "help";
    if (arg === "--version" || arg === "-v") return "version";
    if (arg === "--ci") ci = true;
    else if (arg === "--json") json = true;
    else if (arg === "--handoff") handoff = true;
    else if (arg === "--require-custody") requireCustody = true;
    else if (arg === "--hygiene") hygiene = true;
    else if (arg === "--include-tests") includeTests = true;
    else if (arg === "--manifest") { manifest = argv[++i]; if (!manifest || manifest.startsWith("--")) throw new UsageError("--manifest requires a path, for example --manifest ops.yaml"); }
    else if (arg.startsWith("-")) throw new UsageError(`Unknown option: ${shown(arg)}`);
    else if (!rootSet) { root = arg; rootSet = true; }
    else throw new UsageError(`Unexpected extra argument: ${shown(arg)}. Only one path is accepted.`);
  }
  if (json && handoff) throw new UsageError("--json and --handoff cannot be used together");
  return { root, ci, json, handoff, manifest, requireCustody, hygiene, includeTests };
}

function parseInitArgs(argv) {
  let root = ".", rootSet = false, includeTests = false;
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") return "help";
    if (arg === "--include-tests") includeTests = true;
    else if (arg.startsWith("-")) throw new UsageError(`Unknown option for init: ${shown(arg)}`);
    else if (!rootSet) { root = arg; rootSet = true; }
    else throw new UsageError(`Unexpected extra argument: ${shown(arg)}. Only one path is accepted.`);
  }
  return { command: "init", root, includeTests };
}

function writtenPath(root) {
  const normalized = String(root).replaceAll("\\", "/").replace(/\/+$/, "");
  if (normalized === "" || normalized === ".") return "ops.yaml";
  return `${normalized}/ops.yaml`;
}

function initError(error, root) {
  if (error instanceof SafetyError && error.code === "MANIFEST_ALREADY_EXISTS") return ["ops-drift: a custody manifest already exists; init will not overwrite it"];
  return report(error, root);
}

let parsed;
try {
  const argv = process.argv.slice(2);
  if (argv[0] === "--view" && argv.length !== 1) throw new UsageError("Use --view by itself.");
  const args = parsed = argv[0] === "--view" ? "view" : parseArgs(argv);
  if (args === "help") console.log(usage());
  else if (args === "version") console.log(TOOL_VERSION);
  else if (args === "view") {
    const { startViewer } = await import("./viewer.js");
    console.log(await startViewer());
  }
  else if (args.command === "init") {
    try {
      const written = writeStarterManifest(args.root, { includeTests: args.includeTests });
      const listed = written.providers.length ? `: ${written.providers.join(", ")}` : "";
      console.log(`Wrote ${writtenPath(args.root)} with ${written.providers.length} service(s)${listed}.`);
      if (written.weak.length) console.log(`Informational signals were not added: ${written.weak.join(", ")}.`);
      console.log("Fill in owner, billing owner, transferability, and recovery procedure.");
    } catch (error) {
      for (const line of initError(error, args.root)) console.error(line);
      process.exitCode = 1;
    }
  }
  else {
    const result = auditRepository(args.root, args.manifest, { requireCustody: args.requireCustody, hygiene: args.hygiene, ...(args.includeTests ? { includeTests: true } : {}) });
    console.log(args.json ? JSON.stringify(machineReport(result), null, 2) : args.handoff ? handoffMarkdown(result) : formatReport(result));
    if (!result.complete) process.exitCode = 1;
    else if (args.ci && result.blocking.length) process.exitCode = 2;
  }
} catch (error) {
  if (process.argv.includes("--json")) console.log(JSON.stringify({ schema_version: 1, tool: { name: "ops-drift-gate", version: TOOL_VERSION }, execution_model: "stable-working-tree", status: "error", complete: false, manifest: { path: null, version: null, require_custody: process.argv.includes("--require-custody") }, summary: {}, findings: [], manifest_only: [], blocking: [], warnings: [error instanceof UsageError ? { code: "USAGE_ERROR", message: error.message } : diagnostic(error)] }));
  else for (const line of report(error, parsed && typeof parsed === "object" ? parsed.root : undefined)) console.error(line);
  process.exitCode = 1;
}
