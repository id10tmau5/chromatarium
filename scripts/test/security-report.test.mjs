// =============================================================================
// Name:             security-report.test.mjs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.1.0
// Description:      Tests for the security report: GitHub's fingerprint and
//                   severity rules, SARIF reading, accepted findings, the
//                   issue plan, the gate, text output, and the GitHub calls
//                   (against a fake API).
// Requirements:     Vitest 5
// Associated Files: ../security-report.mjs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { describe, expect, it } from 'vitest';
import {
  annotations,
  applyAccepted,
  buildPrComment,
  buildSummary,
  cell,
  decideGate,
  escapeCommand,
  executePlan,
  fingerprintFromIssue,
  githubClient,
  issueBody,
  lineHashes,
  normalizeUri,
  plainMessage,
  planIssues,
  probeCodeScanning,
  readSarif,
  severityOf,
  toolKey,
  upsertPrComment,
  validateAccepted,
} from '../security-report.mjs';

const ROOT = '/repo';
const TODAY = new Date('2026-10-28T00:00:00Z');

/**
 * An independent, non-rolling version of GitHub's line hash: for each line,
 * the sum of its next 100 significant characters times powers of 37, mod
 * 2^64. Used to check the rolling implementation.
 */
function naiveHashes(text) {
  const chars = [];
  const starts = [];
  let lineStart = true;
  let previousCr = false;
  for (let i = 0; i <= text.length; i++) {
    let code = i === text.length ? 65535 : text.charCodeAt(i);
    if (code === 32 || code === 9 || (previousCr && code === 10)) {
      previousCr = false;
      continue;
    }
    previousCr = code === 13;
    if (code === 13) {
      code = 10;
    }
    if (lineStart) {
      starts.push(chars.length);
      lineStart = false;
    }
    if (code === 10) {
      lineStart = true;
    }
    chars.push(code);
  }
  chars.push(...new Array(100).fill(0));
  const mask = (1n << 64n) - 1n;
  const counts = new Map();
  return new Map(
    starts.map((start, n) => {
      let hash = 0n;
      for (let k = 0; k < 100; k++) {
        hash = (hash * 37n + BigInt(chars[start + k])) & mask;
      }
      const hex = hash.toString(16);
      counts.set(hex, (counts.get(hex) ?? 0) + 1);
      return [n + 1, `${hex}:${String(counts.get(hex))}`];
    }),
  );
}

/** A minimal SARIF document. */
function sarif(tool, results, rules = [], extra = {}) {
  return { name: `${tool}.sarif`, sarif: { version: '2.1.0', runs: [{ tool: { driver: { name: tool, rules } }, results, ...extra }] } };
}

/** A SARIF result at a file and line. */
function result(ruleId, uri, line, more = {}) {
  return { ruleId, message: { text: `${ruleId} problem` }, locations: [{ physicalLocation: { artifactLocation: { uri }, region: { startLine: line } } }], ...more };
}

describe('lineHashes (GitHub primaryLocationLineHash)', () => {
  const samples = ['', 'a', 'a\nb\n', '\n\n\n', '  x  \r\n\ty\r\rz', 'same\nsame\nsame\n', `${'long line '.repeat(40)}\nshort\n`, 'é漢字🎨\n'.repeat(5)];

  it('matches an independent calculation', () => {
    for (const text of samples) {
      expect([...lineHashes(text)]).toEqual([...naiveHashes(text)]);
    }
  });

  it('ignores indentation and line-ending style, and numbers repeats', () => {
    expect([...lineHashes('a\r\n  b\r\n')]).toEqual([...lineHashes('a\n\tb\n')]);
    const hashes = lineHashes('x\nx\n');
    expect(hashes.get(1)?.split(':')[1]).toBe('1');
    expect(hashes.get(2)?.split(':')[1]).toBe('1'); // different following text, so a different hash
    const repeated = [...lineHashes('end')].map(([, h]) => h);
    expect(repeated).toHaveLength(1);
  });

  it('gives every line, including blank ones, a hash', () => {
    expect(lineHashes('a\n\nb').size).toBe(3);
  });
});

describe('severityOf (GitHub rules)', () => {
  it('uses security-severity score bands', () => {
    const rule = (s) => ({ properties: { 'security-severity': s } });
    expect(severityOf({}, rule('9.1'))).toBe('critical');
    expect(severityOf({}, rule('9.0'))).toBe('critical');
    expect(severityOf({}, rule('7.5'))).toBe('high');
    expect(severityOf({}, rule('4.0'))).toBe('medium');
    expect(severityOf({}, rule('0.1'))).toBe('low');
  });

  it('falls back to levels: result over rule default over "warning"', () => {
    expect(severityOf({ level: 'error' }, { defaultConfiguration: { level: 'note' } })).toBe('high');
    expect(severityOf({}, { defaultConfiguration: { level: 'note' } })).toBe('low');
    expect(severityOf({}, undefined)).toBe('medium');
    expect(severityOf({ level: 'none' }, {})).toBe('none');
  });
});

describe('normalizeUri', () => {
  it('keeps repository paths and rejects anything outside', () => {
    expect(normalizeUri('src/a%20b.ts', ROOT)).toBe('src/a b.ts');
    expect(normalizeUri('file:///repo/Cargo.lock', ROOT)).toBe('Cargo.lock');
    expect(normalizeUri('../etc/passwd', ROOT)).toBeNull();
    expect(normalizeUri('file:///etc/passwd', ROOT)).toBeNull();
    expect(normalizeUri('https://example.com/x', ROOT)).toBeNull();
    expect(normalizeUri(undefined, ROOT)).toBeNull();
  });

  it('reduces SARIF message links to words', () => {
    expect(plainMessage('The file may have changed since it [was checked](1).')).toBe('The file may have changed since it was checked.');
    expect(plainMessage('see [docs](https://x)')).toBe('see [docs](https://x)');
  });

  it('names tools', () => {
    expect(toolKey('CodeQL')).toBe('codeql');
    expect(toolKey('osv-scanner')).toBe('osv');
    expect(toolKey('Some Tool 2')).toBe('some-tool-2');
  });
});

describe('readSarif', () => {
  const files = { 'src/a.ts': 'const x = 1;\neval(input);\n' };
  const readFile = (p) => {
    const key = p.replace(/^\/repo\//, '');
    if (!(key in files)) {
      throw new Error('missing');
    }
    return files[key];
  };

  it('fingerprints stably, uses the scanner fingerprint when given, and self-checks it', () => {
    const computed = lineHashes(files['src/a.ts']).get(2);
    const docs = [
      sarif('CodeQL', [result('js/eval', 'src/a.ts', 2, { partialFingerprints: { primaryLocationLineHash: computed } })], [{ id: 'js/eval', properties: { 'security-severity': '8.8' } }]),
      sarif('osv-scanner', [result('GHSA-1', 'file:///repo/Cargo.lock', 1)]),
    ];
    const first = readSarif(docs, { root: ROOT, readFile });
    const again = readSarif(docs, { root: ROOT, readFile });
    expect(first.findings.map((f) => f.fingerprint)).toEqual(again.findings.map((f) => f.fingerprint));
    expect(first.tools).toEqual(['codeql', 'osv']);
    expect(first.findings[0]).toMatchObject({ tool: 'codeql', severity: 'high', path: 'src/a.ts', line: 2 });
    expect(first.findings[0]?.fingerprint).toMatch(/^[0-9a-f]{16}$/);
    expect(first.selfCheck).toEqual({ compared: 1, matched: 1 });
  });

  it("doesn't self-check a dependency scanner's own fingerprints", () => {
    // OSV-Scanner results have no line region and carry its own fingerprint.
    const osv = { ruleId: 'GHSA-2', message: { text: 'vulnerable' }, locations: [{ physicalLocation: { artifactLocation: { uri: 'src/a.ts' } } }], partialFingerprints: { primaryLocationLineHash: 'osv-own-hash' } };
    const { findings, selfCheck } = readSarif([sarif('osv-scanner', [osv])], { root: ROOT, readFile });
    expect(findings).toHaveLength(1);
    expect(selfCheck).toEqual({ compared: 0, matched: 0 });
  });

  it('keeps a fingerprint when the code moves down the file', () => {
    const before = readSarif([sarif('CodeQL', [result('js/eval', 'src/a.ts', 2)])], { root: ROOT, readFile });
    files['src/a.ts'] = `// new comment\n${files['src/a.ts']}`;
    const after = readSarif([sarif('CodeQL', [result('js/eval', 'src/a.ts', 3)])], { root: ROOT, readFile });
    expect(after.findings[0]?.fingerprint).toBe(before.findings[0]?.fingerprint);
  });

  it('skips suppressed results, de-duplicates, and lists tools with no results', () => {
    const docs = [
      sarif('CodeQL', [result('r', 'x.ts', 1), result('r', 'x.ts', 1), result('s', 'x.ts', 1, { suppressions: [{ kind: 'inSource' }] })]),
      sarif('osv-scanner', []),
    ];
    const { findings, tools } = readSarif(docs, { root: ROOT, readFile });
    expect(findings).toHaveLength(1);
    expect(tools).toEqual(['codeql', 'osv']);
  });

  it('rejects files that are not SARIF', () => {
    expect(() => readSarif([{ name: 'x', sarif: {} }], { root: ROOT, readFile })).toThrow(/not a SARIF/);
  });
});

describe('accepted findings', () => {
  const entry = (over = {}) => ({ fingerprint: 'a'.repeat(16), reason: 'test only', acceptedBy: 'id10tmau5', expires: '2027-01-31', ...over });

  it('validates every field and flags long or repeated entries', () => {
    expect(validateAccepted(undefined, TODAY).errors).toEqual([]);
    expect(validateAccepted({ accepted: 'x' }, TODAY).errors).toHaveLength(1);
    expect(validateAccepted({ accepted: [{ fingerprint: 'a'.repeat(16) }] }, TODAY).errors[0]).toMatch(/missing reason, acceptedBy, expires/);
    expect(validateAccepted({ accepted: [entry({ fingerprint: 'nope' })] }, TODAY).errors).toHaveLength(1);
    expect(validateAccepted({ accepted: [entry({ expires: '31/01/2027' })] }, TODAY).errors).toHaveLength(1);
    expect(validateAccepted({ accepted: [entry(), entry()] }, TODAY).errors[0]).toMatch(/repeats/);
    expect(validateAccepted({ accepted: [entry({ expires: '2029-01-01' })] }, TODAY).warnings).toHaveLength(1);
  });

  it('separates accepted, expired and stale entries', () => {
    const findings = [{ fingerprint: 'a'.repeat(16) }, { fingerprint: 'b'.repeat(16) }, { fingerprint: 'c'.repeat(16) }];
    const { entries } = validateAccepted(
      { accepted: [entry(), entry({ fingerprint: 'b'.repeat(16), expires: '2026-01-01' }), entry({ fingerprint: 'd'.repeat(16) })] },
      TODAY,
    );
    const split = applyAccepted(findings, entries);
    expect(split.accepted.map((f) => f.fingerprint[0])).toEqual(['a']);
    expect(split.expired.map((f) => f.fingerprint[0])).toEqual(['b']);
    expect(split.active.map((f) => f.fingerprint[0])).toEqual(['b', 'c']);
    expect(split.stale.map((e) => e.fingerprint[0])).toEqual(['d']);
  });
});

describe('planIssues', () => {
  const finding = (p, tool = 'codeql') => ({ fingerprint: p.repeat(16), tool, severity: 'high', ruleId: 'r', path: 'a.ts', line: 1, message: 'm' });
  const issue = (p, state, tool = 'codeql', number = p.charCodeAt(0)) => ({
    number,
    state,
    title: 't',
    body: `<!-- security-report:fingerprint=${p.repeat(16)} -->\nbody`,
    labels: [{ name: 'security' }, { name: `security:${tool}` }],
  });

  it('opens, reopens, refreshes and closes', () => {
    const plan = planIssues({
      active: [finding('a'), finding('b'), finding('c')],
      accepted: [{ ...finding('e'), acceptance: { acceptedBy: 'x', expires: '2027-01-01', reason: 'r' } }],
      tools: ['codeql'],
      issues: [issue('b', 'closed'), issue('c', 'open'), issue('d', 'open'), issue('e', 'open'), issue('f', 'open', 'osv')],
      cap: 20,
    });
    expect(plan.create.map((f) => f.fingerprint[0])).toEqual(['a']);
    expect(plan.reopen.map((r) => r.issue.number)).toEqual(['b'.charCodeAt(0)]);
    expect(plan.refresh.map((r) => r.issue.number)).toEqual(['c'.charCodeAt(0)]);
    expect(plan.closeFixed.map((r) => r.issue.number)).toEqual(['d'.charCodeAt(0)]);
    expect(plan.closeAccepted.map((r) => r.issue.number)).toEqual(['e'.charCodeAt(0)]);
    // osv didn't run, so its issue is left alone.
    expect(JSON.stringify(plan)).not.toContain(String('f'.charCodeAt(0)));
  });

  it('caps new issues', () => {
    const plan = planIssues({ active: [finding('a'), finding('b'), finding('c')], accepted: [], tools: ['codeql'], issues: [], cap: 2 });
    expect(plan.create).toHaveLength(2);
    expect(plan.overCap).toHaveLength(1);
  });

  it('reads markers and ignores pull requests', () => {
    expect(fingerprintFromIssue('x <!-- security-report:fingerprint=0123456789abcdef --> y')).toBe('0123456789abcdef');
    expect(fingerprintFromIssue('no marker')).toBeNull();
    const plan = planIssues({ active: [finding('a')], accepted: [], tools: ['codeql'], issues: [{ ...issue('a', 'open'), pull_request: {} }], cap: 5 });
    expect(plan.create).toHaveLength(1);
  });
});

describe('decideGate', () => {
  const clean = { errors: [], warnings: [] };
  const f = (severity) => ({ severity });

  it('fails on new findings at or above the threshold, per mode', () => {
    expect(decideGate({ mode: 'pr', failOn: 'medium', validation: clean, fresh: [f('low')], missingTools: [] }).failed).toBe(false);
    expect(decideGate({ mode: 'pr', failOn: 'medium', validation: clean, fresh: [f('medium')], missingTools: [] }).failed).toBe(true);
    expect(decideGate({ mode: 'main', failOn: 'high', validation: clean, fresh: [f('critical')], missingTools: [] }).failed).toBe(true);
    expect(decideGate({ mode: 'report', failOn: 'low', validation: clean, fresh: [f('critical')], missingTools: [] }).failed).toBe(false);
    expect(decideGate({ mode: 'pr', failOn: 'none', validation: clean, fresh: [f('none')], missingTools: [] }).failed).toBe(true);
  });

  it('fails on invalid acceptances or a scanner that did not run', () => {
    expect(decideGate({ mode: 'report', failOn: 'medium', validation: { errors: ['x'], warnings: [] }, fresh: [], missingTools: [] }).failed).toBe(true);
    expect(decideGate({ mode: 'pr', failOn: 'medium', validation: clean, fresh: [], missingTools: ['osv'] }).reasons[0]).toMatch(/osv/);
  });
});

describe('text output', () => {
  const context = { server: 'https://github.com', repository: 'o/r', sha: 'abc', runUrl: 'https://github.com/o/r/actions/runs/1', today: '2026-10-28', failOn: 'medium', acceptedPath: '.github/security-accepted.json' };
  const finding = { fingerprint: '0123456789abcdef', tool: 'codeql', severity: 'high', ruleId: 'js/x', ruleName: 'X', message: 'bad | <b>thing</b>\nhere', path: 'src/a b.ts', line: 4, help: '', helpUri: '' };

  it('escapes table cells and workflow commands', () => {
    expect(cell('a|b <c>\nd')).toBe('a\\|b &lt;c&gt; d');
    expect(escapeCommand('50%\nx')).toBe('50%25%0Ax');
    expect(escapeCommand('a:b,c', true)).toBe('a%3Ab%2Cc');
  });

  it('annotates within GitHub limits', () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ ...finding, severity: i % 2 ? 'high' : 'low' }));
    const lines = annotations(many);
    expect(lines.filter((l) => l.startsWith('::error'))).toHaveLength(10);
    expect(lines.filter((l) => l.startsWith('::warning'))).toHaveLength(10);
    expect(lines.at(-1)).toMatch(/^::notice .*5 more/);
    expect(lines[0]).toContain('file=src/a b.ts,line=4');
  });

  it('builds a summary, PR comment and issue body with links and markers', () => {
    const groups = { active: [finding], fresh: [finding], tracked: [], accepted: [], expired: [], stale: [] };
    const gate = decideGate({ mode: 'pr', failOn: 'medium', validation: { errors: [], warnings: [] }, fresh: [finding], missingTools: [] });
    const summary = buildSummary({ tools: ['codeql'], groups, validation: { errors: [], warnings: [] }, gate, tracking: '', mode: 'pr', selfCheck: { compared: 2, matched: 2 } }, context);
    expect(summary).toContain('action needed');
    expect(summary).toContain('https://github.com/o/r/blob/abc/src/a%20b.ts#L4');
    expect(summary).toContain('Fingerprint self-check: 2 of 2');
    expect(summary).not.toContain('<b>');
    // Stale acceptances are only reported by full scans (PR scans see changed code only).
    const stale = [{ fingerprint: 'f'.repeat(16), reason: 'old' }];
    const prStale = buildSummary({ tools: ['codeql'], groups: { ...groups, stale }, validation: { errors: [], warnings: [] }, gate, tracking: '', mode: 'pr' }, context);
    const mainStale = buildSummary({ tools: ['codeql'], groups: { ...groups, stale }, validation: { errors: [], warnings: [] }, gate, tracking: '', mode: 'main' }, context);
    expect(prStale).not.toContain('match nothing');
    expect(mainStale).toContain('match nothing');
    expect(buildPrComment(summary).startsWith('<!-- security-report:pr-comment -->')).toBe(true);
    const body = issueBody(finding, context);
    expect(fingerprintFromIssue(body)).toBe(finding.fingerprint);
    expect(body).toContain('.github/security-accepted.json');
  });
});

describe('GitHub calls (fake API)', () => {
  /** A fake fetch that records calls and answers from a route table. */
  function fakeApi(routes) {
    const calls = [];
    const fetchFn = async (url, init) => {
      const path = url.replace('https://api.github.com', '');
      calls.push({ method: init.method, path, body: init.body ? JSON.parse(init.body) : null });
      const handler = routes[`${init.method} ${path.split('?')[0]}`];
      const [status, data, headers = {}] = handler ? handler(path) : [200, {}];
      return new Response(data === null ? null : JSON.stringify(data), { status, headers });
    };
    return { calls, client: githubClient({ token: 't', repository: 'o/r', fetchFn }) };
  }

  it('pages through tracked issues', async () => {
    const { client } = fakeApi({
      'GET /repos/o/r/issues': (path) =>
        path.includes('page=2') ? [200, [{ number: 2 }]] : [200, [{ number: 1 }], { link: '<https://api.github.com/repos/o/r/issues?page=2>; rel="next"' }],
    });
    expect((await client.trackedIssues()).map((i) => i.number)).toEqual([1, 2]);
  });

  it('executes a plan: labels, create, reopen, close', async () => {
    const { calls, client } = fakeApi({
      'POST /repos/o/r/labels': () => [422, { message: 'already_exists' }],
      'POST /repos/o/r/issues': () => [201, { number: 9 }],
    });
    const finding = { fingerprint: 'a'.repeat(16), tool: 'codeql', severity: 'high', ruleId: 'r', ruleName: 'R', message: 'm', path: 'a.ts', line: 1 };
    const plan = { create: [finding], reopen: [{ finding, issue: { number: 3 } }], refresh: [], closeFixed: [{ issue: { number: 4 } }], closeAccepted: [], overCap: [] };
    const { text, fresh } = await executePlan(client, plan, { today: '2026-10-28', runUrl: '', acceptedPath: 'x', issueCap: 20 });
    expect(fresh.map((f) => f.issue)).toEqual([9, 3]);
    expect(text).toContain('Opened #9');
    expect(calls.some((c) => c.method === 'PATCH' && c.path.endsWith('/issues/4') && c.body.state_reason === 'completed')).toBe(true);
    expect(calls.find((c) => c.method === 'POST' && c.path.endsWith('/issues'))?.body.labels).toEqual(['security', 'security:codeql', 'severity:high']);
  });

  it('updates the sticky comment instead of adding another', async () => {
    const { calls, client } = fakeApi({ 'GET /repos/o/r/issues/5/comments': () => [200, [{ id: 77, body: '<!-- security-report:pr-comment -->\nold' }]] });
    await upsertPrComment(client, 5, 'new', true);
    expect(calls.at(-1)).toMatchObject({ method: 'PATCH', path: '/repos/o/r/issues/comments/77' });
  });

  it('creates no comment on a clean PR that never had one', async () => {
    const { calls, client } = fakeApi({ 'GET /repos/o/r/issues/5/comments': () => [200, []] });
    await upsertPrComment(client, 5, 'clean', false);
    expect(calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
  });

  it('probes code scanning availability', async () => {
    const probe = (status, message) => probeCodeScanning(fakeApi({ 'GET /repos/o/r/code-scanning/alerts': () => [status, { message }] }).client);
    expect(await probe(200, '')).toBe(true);
    expect(await probe(404, 'no analysis found')).toBe(true);
    expect(await probe(403, 'Code scanning is not enabled for this repository')).toBe(false);
    expect(await probe(404, 'Not Found')).toBe(false);
  });
});
