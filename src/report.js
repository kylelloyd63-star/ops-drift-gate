import { hintFor } from "./hints.js";
import { safeText } from "./safety.js";
import { TOOL_VERSION } from "./version.js";
export function formatReport(result) {
  const failOnUndocumented = result.failOnUndocumented;
  const blockedProviders = new Set(result.unknownCustody.map(instance => instance.provider));
  const lines = [
    "Ops Drift Gate",
    "==============",
    "Execution model: isolated stable working tree; concurrent writers unsupported",
    `Scanned files: ${result.scan.scannedFiles}`,
    `Test and fixture paths: ${result.includeTests ? "included" : "skipped"}`,
    `External operational dependencies detected: ${result.items.length}`,
    `Manifest: ${result.manifestPath ?? "not found"}`,
    ""
  ];

  if (result.items.length === 0) lines.push("No known external operational dependencies detected.");
  else for (const item of result.items) {
    let mark, suffix;
    if (item.ignored) { mark = "-"; suffix = `ignored: ${safeText(item.ignoreReason)}`; }
    else if (item.informationalOnly && !item.documented) { mark = "~"; suffix = "weak signal; informational only"; }
    else if (!item.documented) {
      mark = failOnUndocumented ? "!" : "~";
      suffix = `undocumented${failOnUndocumented ? "" : "; gate disabled"} (provider: ${item.finding.id})`;
    } else {
      const unknowns = result.requireCustody ? [] : item.instances.flatMap(instance => instance.custodyUnknowns.map(field => `${instance.id}.${field}`));
      mark = blockedProviders.has(item.finding.id) ? "!" : unknowns.length ? "?" : "✓";
      suffix = unknowns.length ? `documented; custody unknown: ${unknowns.join(", ")}` : `documented (${item.instances.map(instance => instance.id).join(", ")})`;
    }
    lines.push(`${mark} ${item.finding.name} [${item.finding.category}] (${item.finding.confidence}) — ${suffix}`);
    for (const evidence of item.finding.evidence.slice(0, 3)) lines.push(`    ${safeText(evidence.path)}${evidence.line ? `:${evidence.line}` : ""} — ${safeText(evidence.detail)}${evidence.ignores.length ? ` [ignored: ${evidence.ignores.map(x => x.id).join(", ")}]` : ""}`);
    if (item.finding.evidence.length > 3) lines.push(`    +${item.finding.evidence.length - 3} more evidence item(s)`);
  }

  // Custody applies to the whole manifest, including ignored and undetected providers.
  if (result.unknownCustody.length) {
    lines.push("", `Incomplete custody in ${result.manifestPath}`);
    for (const { id, provider, missing } of result.unknownCustody) {
      const label = id === provider ? id : `${id} (${provider})`;
      lines.push(`! ${label} — missing ${missing.join(", ")}`);
    }
  }

  lines.push("", `Environment variable names referenced: ${result.scan.envVars.length}`, `Sensitive files skipped without reading contents: ${result.scan.skippedSensitiveFiles.length}`);
  const candidates = result.unevaluatedCandidates ?? [];
  lines.push(`Unevaluated candidates: ${candidates.length}`);
  if (candidates.length) {
    lines.push("  Credential-shaped environment variable names that no provider rule covers. Informational; they never change the gate.");
    for (const item of candidates.slice(0, 10)) lines.push(`    ${safeText(item.name)} — ${safeText(item.path)}${item.line ? `:${item.line}` : ""}`);
    if (candidates.length > 10) lines.push(`    +${candidates.length - 10} more (see --json)`);
  }
  if (result.scan.notes?.length) {
    lines.push("", "Non-UTF-8 hygiene files skipped:");
    for (const note of result.scan.notes) lines.push(`- ${safeText(note.path)} (${note.code})`);
  }
  if (result.hygieneEnabled) {
    lines.push("", "Hygiene checks: on");
    if (!result.scan.hygiene?.length) lines.push("No hygiene findings.");
    for (const item of result.scan.hygiene ?? []) {
      const label = item.check === "secret" ? `secret pattern ${item.rule}` : item.check === "personal-email" ? "personal email address" : "absolute local path";
      lines.push(`! ${label} — ${safeText(item.path)}${item.line ? `:${item.line}` : ""}`);
    }
  }
  if (!result.complete) {
    lines.push(`Gate status: ERROR — incomplete scan (${result.scan.warnings.map(w => w.code).join(", ")})`);
    for (const warning of result.scan.warnings) {
      if (warning.path && warning.path !== ".") lines.push(`  ${warning.code} at ${safeText(warning.path)}`);
      const hint = hintFor(warning.code);
      if (hint) lines.push(`  ${hint}`);
    }
  }
  else if (result.blocking.length) {
    lines.push(`Gate status: FAIL — ${result.blocking.length} blocking issue(s)`);
    if (failOnUndocumented && result.undocumented.length) {
      if (result.manifestPath) lines.push(`Add an entry under services in ${result.manifestPath} for each undocumented provider above.`);
      else {
        const init = result.includeTests ? "ops-drift init --include-tests" : "ops-drift init";
        lines.push(`No custody manifest found. Run \`${init}\` in the scanned directory to write a starter ops.yaml.`);
      }
    }
  }
  else {
    lines.push("Gate status: PASS");
    if (candidates.length) lines.push(`PASS covers the providers this version knows. Review the ${candidates.length} unevaluated candidate(s) listed above yourself.`);
  }
  return lines.join("\n");
}

export function machineReport(result) {
  return {
    schema_version: 1, tool: { name: "ops-drift-gate", version: TOOL_VERSION }, execution_model: "stable-working-tree", status: result.status, complete: result.complete,
    manifest: { path: result.manifestPath, version: result.manifestVersion, require_custody: result.requireCustody },
    summary: { scanned_files: result.scan.scannedFiles, candidate_bytes: result.scan.candidateBytes, undocumented_count: result.undocumented.length, unknown_custody_count: result.unknownCustody.length, skipped_sensitive_files: result.scan.skippedSensitiveFiles.length, include_tests: Boolean(result.includeTests), hygiene_enabled: Boolean(result.hygieneEnabled), hygiene_count: result.scan.hygiene?.length ?? 0, unevaluated_candidate_count: result.unevaluatedCandidates?.length ?? 0 },
    findings: result.items.map(item => ({ ...item.finding, documented: item.documented, ignored: item.ignored, informational_only: item.informationalOnly, instances: item.instances.map(x => ({ id: x.id, missing_custody: x.custodyUnknowns })) })),
    hygiene: result.scan.hygiene ?? [],
    notes: result.scan.notes ?? [],
    unevaluated_candidates: result.unevaluatedCandidates ?? [],
    manifest_only: result.manifestOnly, blocking: result.blocking, warnings: result.scan.warnings
  };
}
export function summaryMarkdown(report) {
  const encoded = report.replace(/[&<>"'`]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" })[ch]);
  return `## Ops Drift Gate\n\n<pre>${encoded}</pre>\n`;
}
