#!/usr/bin/env node
// =============================================================================
// Name:             security-report.mjs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.1.0
// Description:      Code scanning for repositories without GitHub's Security
//                   tab. Reads SARIF results from any scanner (CodeQL,
//                   OSV-Scanner, ...), then: fingerprints each finding the
//                   way GitHub does, applies reviewed acceptances from a
//                   committed file, writes a run summary, adds inline
//                   annotations, keeps one sticky pull-request comment,
//                   tracks every finding as a GitHub issue (opened, updated,
//                   closed, reopened), and decides pass or fail.
//                   Commands:
//                     probe   prints whether GitHub code scanning is available
//                     report  processes SARIF files (see --help)
// Requirements:     Node.js 22+ (no dependencies). In GitHub Actions: a token
//                   with issues: write and pull-requests: write for tracking,
//                   security-events: read for the probe.
// Associated Files: ../.github/workflows/security.yml,
//                   ../.github/security-accepted.json, ../osv-scanner.toml,
//                   test/security-report.test.mjs, ../docs/DECISIONS.md (D-033)
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

// ---- Constants -----------------------------------------------------------------

/** Severity names, lowest to highest. "none" is below every threshold. */
export const SEVERITIES = ['none', 'low', 'medium', 'high', 'critical'];
/** Hidden marker tying an issue to a finding; the value is the fingerprint. */
export const ISSUE_MARKER = 'security-report:fingerprint';
/** Hidden marker identifying this tool's pull-request comment. */
export const COMMENT_MARKER = '<!-- security-report:pr-comment -->';
/** Label every tracked issue carries (others are added per tool and severity). */
export const TRACKING_LABEL = 'security';
/** GitHub shows at most this many error and this many warning annotations per step. */
const ANNOTATION_LIMIT = 10;
/** Rows per table in summaries and comments (GitHub caps comments at 65,536 characters). */
const TABLE_LIMIT = 50;
/** Longest message text kept in tables and annotations. */
const MESSAGE_LIMIT = 300;
/** Acceptances lasting longer than this are flagged for a second look. */
const LONG_ACCEPTANCE_DAYS = 366;

// ---- Small helpers ---------------------------------------------------------------

/** Rank of a severity name (0 for unknown). Reusable for every threshold comparison. */
export function severityRank(name) {
  return Math.max(0, SEVERITIES.indexOf(name));
}

/**
 * SARIF message text with embedded links ("[was checked](1)", which point
 * at related locations by number) reduced to their words.
 */
export function plainMessage(text) {
  return String(text ?? '').replace(/\[([^\]]+)\]\(\d+\)/g, '$1');
}

/** Shortens text to `limit` characters on one line. */
function oneLine(text, limit = MESSAGE_LIMIT) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat;
}

/** Escapes text for a Markdown table cell. */
export function cell(text) {
  return oneLine(text).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** First 16 hex characters of a SHA-256: short, stable identifiers. */
function shortHash(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

/** Today's date as YYYY-MM-DD (UTC), injectable for tests. */
function isoDay(date) {
  return date.toISOString().slice(0, 10);
}

// ---- Severity (GitHub's rules) ------------------------------------------------------

/**
 * Severity of one SARIF result, using GitHub's rules: a rule's
 * `security-severity` score decides when present (over 9.0 critical,
 * 7.0–8.9 high, 4.0–6.9 medium, 0.1–3.9 low); otherwise the level does
 * (error → high, warning → medium, note → low), where a result's own level
 * overrides the rule's default and the default default is "warning".
 */
export function severityOf(result, rule) {
  const score = Number.parseFloat(rule?.properties?.['security-severity'] ?? '');
  if (Number.isFinite(score) && score > 0 && score <= 10) {
    if (score >= 9) {
      return 'critical';
    }
    if (score >= 7) {
      return 'high';
    }
    return score >= 4 ? 'medium' : 'low';
  }
  const level = result?.level ?? rule?.defaultConfiguration?.level ?? 'warning';
  return { error: 'high', warning: 'medium', note: 'low' }[level] ?? 'none';
}

// ---- Fingerprints (GitHub's primaryLocationLineHash) -------------------------------

/** Window size and base of GitHub's rolling line hash. */
const BLOCK_SIZE = 100;
const MOD = 37n;
const MASK = (1n << 64n) - 1n;
/** 37^100 mod 2^64: the weight of the character leaving the window. */
const FIRST_MOD = (() => {
  let value = 1n;
  for (let i = 0; i < BLOCK_SIZE; i++) {
    value = (value * MOD) & MASK;
  }
  return value;
})();

/**
 * GitHub's line fingerprint, reimplemented from github/codeql-action
 * (src/fingerprints.ts) so findings match across runs the same way Security
 * tab alerts do. For every line it hashes the next 100 significant
 * characters (spaces and tabs skipped, CRLF treated as one newline) with a
 * 64-bit rolling hash, and numbers repeats ("hash:1", "hash:2") so identical
 * lines stay distinct. Returns a Map of line number → fingerprint.
 */
export function lineHashes(text) {
  const window = new Array(BLOCK_SIZE).fill(0);
  const lineNumbers = new Array(BLOCK_SIZE).fill(-1);
  const counts = new Map();
  const out = new Map();
  let hash = 0n;
  let index = 0;
  let lineNumber = 0;
  let lineStart = true;
  let previousCr = false;

  /** Emits the hash for the line whose first character sits in the current slot. */
  const emit = () => {
    const hex = hash.toString(16);
    const count = (counts.get(hex) ?? 0) + 1;
    counts.set(hex, count);
    out.set(lineNumbers[index], `${hex}:${String(count)}`);
    lineNumbers[index] = -1;
  };
  /** Slides one character into the window. */
  const update = (code) => {
    const leaving = BigInt(window[index]);
    window[index] = code;
    hash = (MOD * hash + BigInt(code) - FIRST_MOD * leaving) & MASK;
    index = (index + 1) % BLOCK_SIZE;
  };

  for (let i = 0; i <= text.length; i++) {
    let code = i === text.length ? 65535 : text.charCodeAt(i);
    if (code === 32 || code === 9 || (previousCr && code === 10)) {
      previousCr = false;
      continue;
    }
    if (code === 13) {
      code = 10;
      previousCr = true;
    } else {
      previousCr = false;
    }
    if (lineNumbers[index] !== -1) {
      emit();
    }
    if (lineStart) {
      lineStart = false;
      lineNumber++;
      lineNumbers[index] = lineNumber;
    }
    if (code === 10) {
      lineStart = true;
    }
    update(code);
  }
  for (let i = 0; i < BLOCK_SIZE; i++) {
    if (lineNumbers[index] !== -1) {
      emit();
    }
    update(0);
  }
  return out;
}

/**
 * Turns a SARIF URI into a repository-relative path with forward slashes,
 * or null if it points outside the repository or isn't a file.
 */
export function normalizeUri(uri, root) {
  if (!uri) {
    return null;
  }
  let path = String(uri);
  if (/^file:/i.test(path)) {
    try {
      path = fileURLToPath(path);
    } catch {
      return null;
    }
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(path) && !/^[a-z]:[\\/]/i.test(path)) {
    return null;
  } else {
    path = decodeURIComponent(path);
  }
  const absolute = isAbsolute(path) ? path : resolve(root, path);
  const rel = relative(root, absolute);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    return null;
  }
  return rel.split(sep).join('/');
}

// ---- SARIF → findings --------------------------------------------------------------------

/** Short tool name for labels and markers: "CodeQL" → "codeql", "osv-scanner" → "osv". */
export function toolKey(driverName) {
  const name = String(driverName ?? 'unknown').toLowerCase();
  if (name.startsWith('osv')) {
    return 'osv';
  }
  return name.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unknown';
}

/** The rule a result refers to, by index or id, from the driver or an extension. */
function ruleFor(run, result) {
  const driver = run.tool?.driver ?? {};
  const fromIndex = (component, index) => (Number.isInteger(index) ? component?.rules?.[index] : undefined);
  const ref = result.rule ?? {};
  if (ref.toolComponent && Number.isInteger(ref.toolComponent.index)) {
    const extension = run.tool?.extensions?.[ref.toolComponent.index];
    const found = fromIndex(extension, ref.index);
    if (found) {
      return found;
    }
  }
  const id = result.ruleId ?? ref.id;
  return (
    fromIndex(driver, result.ruleIndex ?? ref.index) ??
    driver.rules?.find((r) => r.id === id) ??
    run.tool?.extensions?.flatMap((e) => e.rules ?? []).find((r) => r.id === id)
  );
}

/**
 * Reads SARIF documents into findings. Each finding has a stable
 * `fingerprint`: tool + category + rule + file + GitHub's line hash (taken
 * from the SARIF when the scanner provides it, computed from the file
 * otherwise). `readFile` is injectable for tests.
 * Returns { findings, tools, selfCheck } where `tools` lists every tool that ran,
 * including ones with no results, so the caller knows what was checked.
 */
export function readSarif(documents, { root, readFile = (p) => readFileSync(p, 'utf8') }) {
  const findings = [];
  const tools = new Set();
  const hashCache = new Map();
  // Where a scanner supplies GitHub's fingerprint, compute it independently
  // too: a live check that lineHashes() still matches GitHub's algorithm.
  const selfCheck = { compared: 0, matched: 0 };

  /** Line hashes for a repository file, computed once. */
  const hashesFor = (path) => {
    if (!hashCache.has(path)) {
      let hashes = null;
      try {
        hashes = lineHashes(readFile(join(root, path)));
      } catch {
        hashes = null;
      }
      hashCache.set(path, hashes);
    }
    return hashCache.get(path);
  };

  for (const { name, sarif } of documents) {
    if (!sarif || !Array.isArray(sarif.runs)) {
      throw new Error(`${name} is not a SARIF file (no "runs" array)`);
    }
    for (const run of sarif.runs) {
      const tool = toolKey(run.tool?.driver?.name);
      tools.add(tool);
      const category = run.automationDetails?.id ?? '';
      for (const result of run.results ?? []) {
        if (result.suppressions?.some((s) => s.status === undefined || s.status === 'accepted')) {
          continue; // suppressed in source by the scanner itself
        }
        const rule = ruleFor(run, result);
        const ruleId = result.ruleId ?? rule?.id ?? 'unknown-rule';
        const physical = result.locations?.[0]?.physicalLocation;
        const artifact = physical?.artifactLocation ?? {};
        const uri = artifact.uri ?? run.artifacts?.[artifact.index]?.location?.uri;
        const path = normalizeUri(uri, root);
        const line = physical?.region?.startLine ?? 1;
        const given = result.partialFingerprints?.primaryLocationLineHash;
        const computed = path ? hashesFor(path)?.get(line) : undefined;
        // Only line-based results are self-checked. Dependency scanners put
        // their own fingerprint under the same key (OSV-Scanner: vulnerability
        // ID + package + file, with no line region), so it never matches
        // GitHub's line hash and says nothing about GitHub's algorithm.
        if (given && computed && physical?.region) {
          selfCheck.compared++;
          selfCheck.matched += given === computed ? 1 : 0;
        }
        const lineHash = given ?? computed ?? `${ruleId}:${String(line)}`;
        findings.push({
          fingerprint: shortHash([tool, category, ruleId, path ?? '', lineHash].join('|')),
          tool,
          category,
          ruleId,
          ruleName: rule?.shortDescription?.text ?? rule?.name ?? ruleId,
          severity: severityOf(result, rule),
          message: plainMessage(result.message?.text ?? rule?.shortDescription?.text ?? ruleId),
          help: rule?.help?.markdown ?? rule?.help?.text ?? rule?.fullDescription?.text ?? '',
          helpUri: rule?.helpUri ?? '',
          path,
          line,
        });
      }
    }
  }
  // The same finding reported twice (for example by two CodeQL categories
  // scanning shared files) is one finding.
  const unique = [...new Map(findings.map((f) => [f.fingerprint, f])).values()];
  unique.sort((a, b) => severityRank(b.severity) - severityRank(a.severity) || String(a.path).localeCompare(String(b.path)) || a.line - b.line);
  return { findings: unique, tools: [...tools].sort(), selfCheck };
}

// ---- Accepted findings (reviewed dismissals) -------------------------------------------

/**
 * Validates the accepted-findings file. Every entry needs a fingerprint, a
 * reason, who accepted it, and an expiry date (YYYY-MM-DD). Returns
 * { entries, errors, warnings }; any error fails the run.
 */
export function validateAccepted(data, today) {
  const errors = [];
  const warnings = [];
  const entries = [];
  const list = Array.isArray(data?.accepted) ? data.accepted : null;
  if (data !== undefined && data !== null && list === null) {
    errors.push('the accepted-findings file must be an object with an "accepted" array');
    return { entries, errors, warnings };
  }
  const seen = new Set();
  for (const [i, entry] of (list ?? []).entries()) {
    const where = `accepted[${String(i)}]`;
    const missing = ['fingerprint', 'reason', 'acceptedBy', 'expires'].filter((k) => typeof entry?.[k] !== 'string' || !entry[k].trim());
    if (missing.length > 0) {
      errors.push(`${where} is missing ${missing.join(', ')}`);
      continue;
    }
    if (!/^[0-9a-f]{16}$/.test(entry.fingerprint)) {
      errors.push(`${where}.fingerprint must be the 16-character value shown in the report`);
      continue;
    }
    const expires = new Date(`${entry.expires}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.expires) || Number.isNaN(expires.getTime())) {
      errors.push(`${where}.expires must be a date like 2027-01-31`);
      continue;
    }
    if (seen.has(entry.fingerprint)) {
      errors.push(`${where} repeats fingerprint ${entry.fingerprint}`);
      continue;
    }
    seen.add(entry.fingerprint);
    const days = (expires.getTime() - new Date(`${isoDay(today)}T00:00:00Z`).getTime()) / 86_400_000;
    if (days > LONG_ACCEPTANCE_DAYS) {
      warnings.push(`${where} (${entry.fingerprint}) is accepted for more than a year; consider a shorter review date`);
    }
    entries.push({ ...entry, expired: days < 0 });
  }
  return { entries, errors, warnings };
}

/**
 * Splits findings by acceptance. Expired acceptances count as not accepted.
 * Also returns acceptances that match nothing (safe to delete).
 */
export function applyAccepted(findings, entries) {
  const byPrint = new Map(entries.map((e) => [e.fingerprint, e]));
  const active = [];
  const accepted = [];
  const expired = [];
  for (const finding of findings) {
    const entry = byPrint.get(finding.fingerprint);
    if (entry && !entry.expired) {
      accepted.push({ ...finding, acceptance: entry });
    } else {
      if (entry) {
        expired.push({ ...finding, acceptance: entry });
      }
      active.push(finding);
    }
  }
  const present = new Set(findings.map((f) => f.fingerprint));
  const stale = entries.filter((e) => !present.has(e.fingerprint));
  return { active, accepted, expired, stale };
}

// ---- Issues as the alert tracker ------------------------------------------------------

/** The fingerprint stored in an issue body, or null. */
export function fingerprintFromIssue(body) {
  const match = new RegExp(`<!--\\s*${ISSUE_MARKER}=([0-9a-f]{16})\\s*-->`).exec(String(body ?? ''));
  return match ? match[1] : null;
}

/** Tracked issues keyed by fingerprint (the newest issue wins if there are duplicates). */
export function indexIssues(issues) {
  const map = new Map();
  for (const issue of issues) {
    const print = fingerprintFromIssue(issue.body);
    if (print && !issue.pull_request && (!map.has(print) || issue.number > map.get(print).number)) {
      map.set(print, issue);
    }
  }
  return map;
}

/** The tool label stored on an issue ("security:codeql" → "codeql"). */
function issueTool(issue) {
  const label = (issue.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name)).find((n) => n?.startsWith(`${TRACKING_LABEL}:`));
  return label ? label.slice(TRACKING_LABEL.length + 1) : null;
}

/**
 * Decides what to do with issues, without doing it (pure, so it is easy to
 * test). For each active finding: open an issue, reopen a closed one, or
 * refresh an open one. Open issues whose finding is gone are closed as
 * fixed; ones now accepted are closed as not planned. Issues for tools that
 * didn't run are left alone. New issues are capped to avoid a flood.
 */
export function planIssues({ active, accepted, tools, issues, cap }) {
  const byPrint = indexIssues(issues);
  const ran = new Set(tools);
  const plan = { create: [], reopen: [], refresh: [], closeFixed: [], closeAccepted: [], overCap: [] };
  for (const finding of active) {
    const issue = byPrint.get(finding.fingerprint);
    if (!issue) {
      (plan.create.length < cap ? plan.create : plan.overCap).push(finding);
    } else if (issue.state === 'closed') {
      plan.reopen.push({ finding, issue });
    } else {
      plan.refresh.push({ finding, issue });
    }
  }
  const activePrints = new Set(active.map((f) => f.fingerprint));
  const acceptedByPrint = new Map(accepted.map((f) => [f.fingerprint, f]));
  for (const [print, issue] of byPrint) {
    if (issue.state !== 'open' || activePrints.has(print)) {
      continue;
    }
    const tool = issueTool(issue);
    if (acceptedByPrint.has(print)) {
      plan.closeAccepted.push({ finding: acceptedByPrint.get(print), issue });
    } else if (tool && ran.has(tool)) {
      plan.closeFixed.push({ issue });
    }
  }
  return plan;
}

// ---- Text output ----------------------------------------------------------------------------

/** "path:line" for a finding, or "(no file)". */
function where(finding) {
  return finding.path ? `${finding.path}:${String(finding.line)}` : '(no file)';
}

/** A Markdown link to a finding's line at a commit, or its location as text. */
function locationLink(finding, context) {
  if (!finding.path || !context.server || !context.repository || !context.sha) {
    return `\`${cell(where(finding))}\``;
  }
  const url = `${context.server}/${context.repository}/blob/${context.sha}/${finding.path.split('/').map(encodeURIComponent).join('/')}#L${String(finding.line)}`;
  return `[\`${cell(where(finding))}\`](${url})`;
}

/** A Markdown table of findings, capped at TABLE_LIMIT rows. */
export function findingsTable(rows, context, extra = null) {
  if (rows.length === 0) {
    return '_None._\n';
  }
  const head = `| Severity | Rule | Location | Message | Fingerprint |${extra ? ` ${extra.title} |` : ''}\n|---|---|---|---|---|${extra ? '---|' : ''}\n`;
  const body = rows
    .slice(0, TABLE_LIMIT)
    .map((f) => `| ${f.severity} | \`${cell(f.ruleId)}\` (${f.tool}) | ${locationLink(f, context)} | ${cell(f.message)} | \`${f.fingerprint}\` |${extra ? ` ${extra.value(f)} |` : ''}`)
    .join('\n');
  const more = rows.length > TABLE_LIMIT ? `\n\n…and ${String(rows.length - TABLE_LIMIT)} more (see the SARIF artifacts).` : '';
  return `${head}${body}${more}\n`;
}

/** Headline counts by severity, for example "1 high, 2 medium". */
function countLine(rows) {
  const counts = SEVERITIES.slice(1)
    .reverse()
    .map((s) => [s, rows.filter((f) => f.severity === s).length])
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${String(n)} ${s}`);
  return counts.length > 0 ? counts.join(', ') : 'none';
}

/** The run summary (also the basis of the pull-request comment). */
export function buildSummary(report, context) {
  const { tools, groups, validation, gate, tracking, mode, selfCheck } = report;
  const lines = [];
  lines.push(`## Security scan: ${gate.failed ? '❌ action needed' : '✅ passed'}`, '');
  lines.push(`Scanners: ${tools.length > 0 ? tools.map((t) => `\`${t}\``).join(', ') : '_none produced results_'}. Mode: \`${mode}\`. Fails on: **${context.failOn}** and above.`, '');
  for (const reason of gate.reasons) {
    lines.push(`- ${reason}`);
  }
  if (gate.reasons.length > 0) {
    lines.push('');
  }
  if (mode === 'pr') {
    lines.push('_Pull-request scans cover the changed code; the next default-branch scan checks everything and closes issues that are fixed._', '');
    lines.push(`### New in this pull request (${countLine(groups.fresh)})`, '', findingsTable(groups.fresh, context));
    lines.push(`### Already tracked (${String(groups.tracked.length)})`, '', findingsTable(groups.tracked, context, { title: 'Issue', value: (f) => `#${String(f.issue)}` }));
  } else {
    lines.push(`### Findings (${countLine(groups.active)})`, '', findingsTable(groups.active, context));
  }
  if (tracking) {
    lines.push('### Issue tracking', '', tracking, '');
  }
  if (groups.expired.length > 0) {
    lines.push(`### Expired acceptances (${String(groups.expired.length)})`, '', 'These were accepted until a date that has passed, so they count again. Fix them or renew the entry in the accepted-findings file.', '', findingsTable(groups.expired, context, { title: 'Expired', value: (f) => f.acceptance.expires }));
  }
  if (groups.accepted.length > 0) {
    lines.push(`<details><summary>Accepted findings (${String(groups.accepted.length)})</summary>`, '', findingsTable(groups.accepted, context, { title: 'Until', value: (f) => `${f.acceptance.expires} (${cell(f.acceptance.acceptedBy)}: ${cell(f.acceptance.reason)})` }), '</details>', '');
  }
  // Pull-request scans only report findings in changed code (CodeQL's
  // diff-informed analysis), so an acceptance or issue that matches nothing
  // there may still be live. Only a full scan can call it stale or fixed.
  if (groups.stale.length > 0 && mode !== 'pr') {
    lines.push(`### Acceptances that match nothing (${String(groups.stale.length)})`, '', 'Safe to delete from the accepted-findings file:', '', groups.stale.map((e) => `- \`${e.fingerprint}\` (${cell(e.reason)})`).join('\n'), '');
  }
  for (const message of [...validation.errors.map((e) => `❌ ${e}`), ...validation.warnings.map((w) => `⚠️ ${w}`)]) {
    lines.push(`- ${cell(message)}`);
  }
  if (selfCheck?.compared > 0) {
    const ok = selfCheck.matched === selfCheck.compared;
    lines.push('', `${ok ? '✅' : '⚠️'} Fingerprint self-check: ${String(selfCheck.matched)} of ${String(selfCheck.compared)} computed fingerprints match the scanner's.${ok ? '' : ' GitHub may have changed its algorithm; see scripts/security-report.mjs lineHashes().'}`);
  }
  if (context.runUrl) {
    lines.push('', `SARIF files are attached to [this run](${context.runUrl}) as artifacts.`);
  }
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

/** The sticky pull-request comment: the summary plus the marker. */
export function buildPrComment(summary) {
  const text = `${COMMENT_MARKER}\n${summary}`;
  return text.length > 60_000 ? `${text.slice(0, 59_900)}\n\n…(truncated; see the run summary)\n` : text;
}

/** Escapes a value for a GitHub workflow command (data or property). */
export function escapeCommand(value, property = false) {
  let text = String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  if (property) {
    text = text.replace(/:/g, '%3A').replace(/,/g, '%2C');
  }
  return text;
}

/**
 * Inline annotations for the given findings: high and critical as errors,
 * the rest as warnings, most severe first, within GitHub's display limits.
 */
export function annotations(rows) {
  const errors = rows.filter((f) => severityRank(f.severity) >= severityRank('high')).slice(0, ANNOTATION_LIMIT);
  const warnings = rows.filter((f) => severityRank(f.severity) < severityRank('high')).slice(0, ANNOTATION_LIMIT);
  const lines = [...errors.map((f) => ['error', f]), ...warnings.map((f) => ['warning', f])].map(([kind, f]) => {
    const props = [`title=${escapeCommand(`${f.severity}: ${f.ruleId} (${f.tool})`, true)}`];
    if (f.path) {
      props.unshift(`file=${escapeCommand(f.path, true)}`, `line=${String(f.line)}`);
    }
    return `::${kind} ${props.join(',')}::${escapeCommand(`${oneLine(f.message)} [fingerprint ${f.fingerprint}]`)}`;
  });
  const hidden = rows.length - errors.length - warnings.length;
  if (hidden > 0) {
    lines.push(`::notice title=More findings::${String(hidden)} more finding(s) are listed in the run summary.`);
  }
  return lines;
}

/** Body of a tracking issue. Rewritten on every run so "last seen" stays current. */
export function issueBody(finding, context) {
  return [
    `<!-- ${ISSUE_MARKER}=${finding.fingerprint} -->`,
    `**${finding.severity}** finding from \`${finding.tool}\`: \`${finding.ruleId}\` (${cell(finding.ruleName)})`,
    '',
    `**Where:** ${locationLink(finding, context)}`,
    '',
    `**Message:** ${oneLine(finding.message, 2000)}`,
    '',
    finding.helpUri ? `**Rule documentation:** ${finding.helpUri}\n` : '',
    finding.help ? `<details><summary>Guidance from the scanner</summary>\n\n${String(finding.help).slice(0, 20_000)}\n\n</details>\n` : '',
    '### Resolving it',
    '',
    `- **Fix it.** This issue closes automatically when a scan of the default branch no longer finds it.`,
    `- **Accept it.** Add an entry with fingerprint \`${finding.fingerprint}\`, a reason, your name and a review date to \`${context.acceptedPath}\` in a pull request. The issue then closes as not planned.`,
    '',
    `_Last seen: ${context.today} in ${context.runUrl ? `[this run](${context.runUrl})` : 'a local run'}._`,
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n'); // blank lines separate paragraphs; never more than one
}

/** Title of a tracking issue. */
export function issueTitle(finding) {
  return oneLine(`[security] ${finding.severity}: ${finding.ruleId} in ${finding.path ?? 'project'}`, 200);
}

// ---- Gate --------------------------------------------------------------------------------------

/**
 * Pass or fail. Invalid acceptances always fail. In pull requests, findings
 * the PR introduces fail; in the default-branch mode, findings seen for the
 * first time fail (later runs pass while the issue tracks them); in report
 * mode (the Security tab is doing the tracking) findings never fail.
 */
export function decideGate({ mode, failOn, validation, fresh, missingTools }) {
  const reasons = [];
  if (validation.errors.length > 0) {
    reasons.push(`The accepted-findings file has ${String(validation.errors.length)} error(s).`);
  }
  if (missingTools.length > 0) {
    reasons.push(`No results from: ${missingTools.join(', ')}. A scanner failed to run.`);
  }
  const blocking = mode === 'report' ? [] : fresh.filter((f) => severityRank(f.severity) >= severityRank(failOn));
  if (blocking.length > 0) {
    reasons.push(
      mode === 'pr'
        ? `${String(blocking.length)} new finding(s) at ${failOn} or above. Fix them, or accept them with a reason.`
        : `${String(blocking.length)} finding(s) at ${failOn} or above seen for the first time. Each now has an issue.`,
    );
  }
  return { failed: reasons.length > 0, reasons, blocking };
}

// ---- GitHub API --------------------------------------------------------------------------------

/**
 * A minimal GitHub REST client. `fetchFn` is injectable for tests; requests
 * follow `Link: rel="next"` for paging.
 */
export function githubClient({ token, api = 'https://api.github.com', repository, fetchFn = fetch }) {
  /** One request; throws with GitHub's message on failure. */
  const request = async (method, path, body) => {
    const response = await fetchFn(path.startsWith('http') ? path : `${api}${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!response.ok) {
      const error = new Error(`${method} ${path}: ${String(response.status)} ${data?.message ?? text}`);
      error.status = response.status;
      error.body = data;
      throw error;
    }
    return { data, link: response.headers.get('link') };
  };
  /** Every page of a list endpoint. */
  const paginate = async (path) => {
    const items = [];
    let next = path;
    for (let page = 0; next && page < 50; page++) {
      const { data, link } = await request('GET', next);
      items.push(...(Array.isArray(data) ? data : []));
      next = /<([^>]+)>;\s*rel="next"/.exec(link ?? '')?.[1] ?? null;
    }
    return items;
  };
  const repo = `/repos/${repository}`;
  return {
    request,
    trackedIssues: () => paginate(`${repo}/issues?state=all&labels=${encodeURIComponent(TRACKING_LABEL)}&per_page=100`),
    ensureLabel: async (name, color, description) => {
      try {
        await request('POST', `${repo}/labels`, { name, color, description });
      } catch (error) {
        if (error.status !== 422) {
          throw error; // 422 means it already exists
        }
      }
    },
    createIssue: (title, body, labels) => request('POST', `${repo}/issues`, { title, body, labels }),
    updateIssue: (number, fields) => request('PATCH', `${repo}/issues/${String(number)}`, fields),
    comment: (number, body) => request('POST', `${repo}/issues/${String(number)}/comments`, { body }),
    listComments: (number) => paginate(`${repo}/issues/${String(number)}/comments?per_page=100`),
    updateComment: (id, body) => request('PATCH', `${repo}/issues/comments/${String(id)}`, { body }),
    codeScanningProbe: () => request('GET', `${repo}/code-scanning/alerts?per_page=1`),
  };
}

/** Label colors by severity (GitHub's own palette for these words). */
const SEVERITY_COLORS = { critical: 'b60205', high: 'd93f0b', medium: 'fbca04', low: 'c5def5', none: 'ededed' };

/** Labels for a finding's issue. */
function labelsFor(finding) {
  return [TRACKING_LABEL, `${TRACKING_LABEL}:${finding.tool}`, `severity:${finding.severity}`];
}

/** Applies an issue plan; returns a Markdown description of what changed. */
export async function executePlan(client, plan, context) {
  const done = [];
  const needed = new Map([[TRACKING_LABEL, ['5319e7', 'Found by the security scan']]]);
  for (const finding of [...plan.create, ...plan.reopen.map((r) => r.finding)]) {
    needed.set(`${TRACKING_LABEL}:${finding.tool}`, ['5319e7', `Found by ${finding.tool}`]);
    needed.set(`severity:${finding.severity}`, [SEVERITY_COLORS[finding.severity] ?? 'ededed', `Security severity: ${finding.severity}`]);
  }
  for (const [name, [color, description]] of needed) {
    await client.ensureLabel(name, color, description);
  }
  const fresh = [];
  for (const finding of plan.create) {
    const { data } = await client.createIssue(issueTitle(finding), issueBody(finding, context), labelsFor(finding));
    fresh.push({ ...finding, issue: data.number });
    done.push(`- Opened #${String(data.number)} for \`${finding.ruleId}\` at ${cell(where(finding))}`);
  }
  for (const { finding, issue } of plan.reopen) {
    await client.updateIssue(issue.number, { state: 'open', title: issueTitle(finding), body: issueBody(finding, context), labels: labelsFor(finding) });
    await client.comment(issue.number, `Found again on ${context.today}${context.runUrl ? ` in [this run](${context.runUrl})` : ''}, so this issue is reopened.`);
    fresh.push({ ...finding, issue: issue.number });
    done.push(`- Reopened #${String(issue.number)} (\`${finding.ruleId}\` is back)`);
  }
  for (const { finding, issue } of plan.refresh) {
    await client.updateIssue(issue.number, { title: issueTitle(finding), body: issueBody(finding, context) });
  }
  for (const { issue } of plan.closeFixed) {
    await client.comment(issue.number, `No longer found on ${context.today}${context.runUrl ? ` in [this run](${context.runUrl})` : ''}. Closing as fixed.`);
    await client.updateIssue(issue.number, { state: 'closed', state_reason: 'completed' });
    done.push(`- Closed #${String(issue.number)} (fixed)`);
  }
  for (const { finding, issue } of plan.closeAccepted) {
    await client.comment(issue.number, `Accepted by ${finding.acceptance.acceptedBy} until ${finding.acceptance.expires}: ${finding.acceptance.reason}`);
    await client.updateIssue(issue.number, { state: 'closed', state_reason: 'not_planned' });
    done.push(`- Closed #${String(issue.number)} (accepted until ${finding.acceptance.expires})`);
  }
  if (plan.overCap.length > 0) {
    done.push(`- ${String(plan.overCap.length)} more finding(s) were not given issues this run (limit ${String(context.issueCap)}); they will be on the next run.`);
  }
  if (plan.refresh.length > 0) {
    done.push(`- ${String(plan.refresh.length)} open issue(s) still apply and were refreshed.`);
  }
  return { text: done.length > 0 ? done.join('\n') : '_No changes._', fresh };
}

/** Creates or updates the sticky PR comment; creates one only when there is something to say. */
export async function upsertPrComment(client, number, body, hasNews) {
  const existing = (await client.listComments(number)).find((c) => String(c.body ?? '').includes(COMMENT_MARKER));
  if (existing) {
    await client.updateComment(existing.id, body);
  } else if (hasNews) {
    await client.comment(number, body);
  }
}

/**
 * Whether GitHub code scanning works for this repository: 200, or 404 "no
 * analysis found" (enabled but never run), means yes; 403 (not enabled or
 * no Advanced Security) means no.
 */
export async function probeCodeScanning(client) {
  try {
    await client.codeScanningProbe();
    return true;
  } catch (error) {
    return error.status === 404 && /no analysis found/i.test(String(error.body?.message ?? ''));
  }
}

// ---- Command-line plumbing -------------------------------------------------------------------

const HELP = `Usage:
  security-report.mjs probe
      Prints "available=true|false" (and writes it to $GITHUB_OUTPUT).
  security-report.mjs report --sarif-dir DIR --mode pr|main|report [options]
      --accepted FILE    accepted findings (default .github/security-accepted.json)
      --fail-on LEVEL    low|medium|high|critical|none (default medium)
      --issue-cap N      most new issues per run (default 20)
      --expect TOOLS     comma-separated tools that must have run (e.g. codeql,osv)
      --out-dir DIR      where to write summary.md and findings.json
      --dry-run          print what would change on GitHub, change nothing
Modes: pr = compare with tracked issues, comment, annotate. main = sync issues.
       report = summary only (GitHub's Security tab is tracking).`;

/** Run context from the GitHub Actions environment. */
function contextFromEnv(env, options) {
  let event = {};
  try {
    event = env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')) : {};
  } catch {
    event = {};
  }
  const server = env.GITHUB_SERVER_URL ?? 'https://github.com';
  return {
    server,
    api: env.GITHUB_API_URL ?? 'https://api.github.com',
    repository: env.GITHUB_REPOSITORY ?? '',
    token: env.GITHUB_TOKEN ?? '',
    sha: event.pull_request?.head?.sha ?? env.GITHUB_SHA ?? '',
    prNumber: event.pull_request?.number ?? null,
    runUrl: env.GITHUB_RUN_ID && env.GITHUB_REPOSITORY ? `${server}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : '',
    root: env.GITHUB_WORKSPACE ?? process.cwd(),
    summaryFile: env.GITHUB_STEP_SUMMARY ?? '',
    outputFile: env.GITHUB_OUTPUT ?? '',
    today: isoDay(new Date()),
    failOn: options.failOn,
    issueCap: options.issueCap,
    acceptedPath: options.accepted,
  };
}

/** Every *.sarif file under a folder (artifacts download into subfolders). */
function sarifFiles(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.sarif'))
    .map((d) => join(d.parentPath ?? d.path, d.name))
    .sort();
}

/** Reads and parses the accepted-findings file (absent means none). */
function readAccepted(path) {
  if (!existsSync(path)) {
    return undefined;
  }
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    return { parseError: error.message };
  }
}

/** Parses and checks command-line options. */
function parseOptions(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      'sarif-dir': { type: 'string', default: 'sarif' },
      mode: { type: 'string', default: 'report' },
      accepted: { type: 'string', default: '.github/security-accepted.json' },
      'fail-on': { type: 'string', default: 'medium' },
      'issue-cap': { type: 'string', default: '20' },
      expect: { type: 'string', default: '' },
      'out-dir': { type: 'string', default: '' },
      'dry-run': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });
  const options = {
    command: positionals[0] ?? '',
    sarifDir: values['sarif-dir'],
    mode: values.mode,
    accepted: values.accepted,
    failOn: values['fail-on'],
    issueCap: Number(values['issue-cap']),
    expect: values.expect.split(',').map((s) => s.trim()).filter(Boolean),
    outDir: values['out-dir'],
    dryRun: values['dry-run'],
    help: values.help,
  };
  if (!['pr', 'main', 'report'].includes(options.mode)) {
    throw new Error(`--mode must be pr, main or report, not "${options.mode}"`);
  }
  if (!SEVERITIES.includes(options.failOn)) {
    throw new Error(`--fail-on must be one of ${SEVERITIES.join(', ')}`);
  }
  if (!Number.isInteger(options.issueCap) || options.issueCap < 0 || options.issueCap > 100) {
    throw new Error('--issue-cap must be a whole number from 0 to 100');
  }
  return options;
}

/** Appends `key=value` to the Actions output file, if there is one. */
function setOutput(file, key, value) {
  if (file) {
    appendFileSync(file, `${key}=${value}\n`);
  }
}

/** A client that only logs, for --dry-run and for runs without a token. */
function dryClient(log) {
  const record = (what) => async (...args) => {
    log(`[dry run] ${what} ${JSON.stringify(args[0] ?? '')}`);
    return { data: { number: 0 } };
  };
  return {
    trackedIssues: async () => [],
    ensureLabel: record('label'),
    createIssue: record('create issue'),
    updateIssue: record('update issue'),
    comment: record('comment'),
    listComments: async () => [],
    updateComment: record('update comment'),
  };
}

/** The `probe` command. */
async function runProbe(context) {
  const available = context.token && context.repository ? await probeCodeScanning(githubClient(context)) : false;
  console.log(`available=${String(available)}`);
  setOutput(context.outputFile, 'available', String(available));
  return 0;
}

/** The `report` command; returns the exit code. */
async function runReport(options, context) {
  const files = sarifFiles(options.sarifDir);
  const documents = files.map((file) => ({ name: file, sarif: JSON.parse(readFileSync(file, 'utf8')) }));
  const { findings, tools, selfCheck } = readSarif(documents, { root: context.root });

  const raw = readAccepted(options.accepted);
  const validation = raw?.parseError
    ? { entries: [], errors: [`${options.accepted} is not valid JSON: ${raw.parseError}`], warnings: [] }
    : validateAccepted(raw, new Date(`${context.today}T00:00:00Z`));
  const split = applyAccepted(findings, validation.entries);

  const live = options.dryRun || !context.token ? null : githubClient(context);
  const client = live ?? dryClient((m) => console.log(m));
  const groups = { ...split, fresh: [], tracked: [] };
  let tracking = '';

  if (options.mode === 'pr') {
    let issues = [];
    try {
      issues = live ? await live.trackedIssues() : [];
    } catch (error) {
      tracking = `Couldn't read tracked issues (${cell(error.message)}), so every finding counts as new.`;
    }
    const byPrint = indexIssues(issues);
    for (const finding of split.active) {
      const issue = byPrint.get(finding.fingerprint);
      if (issue?.state === 'open') {
        groups.tracked.push({ ...finding, issue: issue.number });
      } else {
        groups.fresh.push(finding);
      }
    }
  } else if (options.mode === 'main') {
    try {
      const issues = live ? await live.trackedIssues() : [];
      const plan = planIssues({ active: split.active, accepted: split.accepted, tools, issues, cap: options.issueCap });
      const result = await executePlan(client, plan, context);
      tracking = result.text;
      groups.fresh = [...result.fresh, ...plan.overCap];
    } catch (error) {
      tracking = `Issue tracking failed (${cell(error.message)}), so every finding counts as new.`;
      groups.fresh = split.active;
    }
  }

  const missingTools = options.expect.filter((t) => !tools.includes(t));
  const gate = decideGate({ mode: options.mode, failOn: options.failOn, validation, fresh: groups.fresh, missingTools });
  const report = { tools, groups, validation, gate, tracking, mode: options.mode, selfCheck };
  if (selfCheck.compared > selfCheck.matched) {
    console.log(`::warning title=Fingerprint self-check::${String(selfCheck.compared - selfCheck.matched)} fingerprint(s) differ from the scanner's; GitHub may have changed its algorithm.`);
  }
  const summary = buildSummary(report, context);

  if (context.summaryFile) {
    appendFileSync(context.summaryFile, summary);
  } else {
    console.log(summary);
  }
  // Annotate only what is new: tracked findings already have issues.
  for (const line of annotations(options.mode === 'report' ? [] : groups.fresh)) {
    console.log(line);
  }
  if (options.mode === 'pr' && context.prNumber) {
    try {
      await upsertPrComment(client, context.prNumber, buildPrComment(summary), groups.fresh.length > 0 || gate.failed);
    } catch (error) {
      console.log(`::warning title=PR comment::Couldn't post the summary comment: ${escapeCommand(error.message)}`);
    }
  }
  if (options.outDir) {
    mkdirSync(options.outDir, { recursive: true });
    writeFileSync(join(options.outDir, 'summary.md'), summary);
    writeFileSync(join(options.outDir, 'findings.json'), `${JSON.stringify({ tools, findings, gate }, null, 2)}\n`);
  }
  setOutput(context.outputFile, 'failed', String(gate.failed));
  return gate.failed ? 1 : 0;
}

/** Entry point: only dispatches. */
async function main() {
  const options = parseOptions(process.argv.slice(2));
  if (options.help || !['probe', 'report'].includes(options.command)) {
    console.log(HELP);
    return options.help ? 0 : 2;
  }
  const context = contextFromEnv(process.env, options);
  return options.command === 'probe' ? runProbe(context) : runReport(options, context);
}

// Run only when executed directly (tests import the functions above).
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`security-report: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 2;
    },
  );
}
