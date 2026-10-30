// =============================================================================
// Name:             deploy-host.test.mjs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Tests for the Netlify and Vercel deploys against a fake
//                   API: the command line, missing secrets, dry runs, the
//                   exact requests sent (Vercel's team handling included),
//                   and that a refused request never echoes the token.
// Requirements:     Vitest 5; `zip` on PATH for the Netlify test
// Associated Files: ../deploy-host.mjs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { deployNetlify, deployVercel, listFiles, parseArgs, requireEnv } from '../deploy-host.mjs';

/** A small site folder: two files, one in a subfolder. */
const site = mkdtempSync(join(tmpdir(), 'deploy-host-test-'));
mkdirSync(join(site, 'assets'));
writeFileSync(join(site, 'index.html'), '<!doctype html><title>x</title>');
writeFileSync(join(site, 'assets', 'a.js'), 'console.log(1)');
afterAll(() => rmSync(site, { recursive: true, force: true }));

/** A fake API that records each call and answers with `reply`. */
function fakeApi(reply = { ssl_url: 'https://chroma.netlify.app', url: 'chroma.vercel.app' }, status = 200) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, ...init });
    return new Response(JSON.stringify(reply), { status });
  };
  return { calls, fetchFn };
}

describe('command line', () => {
  it('accepts a host and a folder, with an optional dry run', () => {
    expect(parseArgs(['netlify', 'site'])).toMatchObject({ host: 'netlify', dryRun: false });
    expect(parseArgs(['--dry-run', 'vercel', 'site'])).toMatchObject({ host: 'vercel', dryRun: true });
  });

  it('refuses anything else', () => {
    expect(() => parseArgs([])).toThrow(/Usage/);
    expect(() => parseArgs(['heroku', 'site'])).toThrow(/Usage/);
    expect(() => parseArgs(['netlify', 'site', 'extra'])).toThrow(/Usage/);
  });

  it('names a missing secret', () => {
    expect(() => requireEnv({}, 'VERCEL_TOKEN')).toThrow(/VERCEL_TOKEN is not set/);
  });

  it('lists files with forward slashes', () => {
    expect(listFiles(site)).toEqual(['assets/a.js', 'index.html']);
  });
});

describe('Netlify', () => {
  const env = { NETLIFY_AUTH_TOKEN: 'tok', NETLIFY_SITE_ID: 'site/1' };

  it('does nothing on a dry run', async () => {
    const api = fakeApi();
    await expect(deployNetlify(site, env, { dryRun: true, fetchFn: api.fetchFn })).resolves.toEqual({ host: 'netlify', site: 'site/1', files: 2 });
    expect(api.calls).toHaveLength(0);
  });

  it('uploads one zip to the site', async () => {
    const api = fakeApi();
    const result = await deployNetlify(site, env, { fetchFn: api.fetchFn });
    expect(result.url).toBe('https://chroma.netlify.app');
    expect(api.calls).toHaveLength(1);
    const [call] = api.calls;
    expect(call.url).toBe('https://api.netlify.com/api/v1/sites/site%2F1/deploys');
    expect(call.headers).toEqual({ Authorization: 'Bearer tok', 'Content-Type': 'application/zip' });
    expect(Buffer.from(call.body).subarray(0, 2).toString()).toBe('PK');
  });
});

describe('Vercel', () => {
  const env = { VERCEL_TOKEN: 'secret-token', VERCEL_ORG_ID: 'team_abc', VERCEL_PROJECT_ID: 'prj_1' };

  it('uploads each file, then creates a production deployment', async () => {
    const api = fakeApi();
    const result = await deployVercel(site, env, { fetchFn: api.fetchFn });
    expect(result).toEqual({ host: 'vercel', project: 'prj_1', files: 2, url: 'https://chroma.vercel.app' });
    expect(api.calls.map((c) => c.url)).toEqual([
      'https://api.vercel.com/v2/files?teamId=team_abc',
      'https://api.vercel.com/v2/files?teamId=team_abc',
      'https://api.vercel.com/v13/deployments?teamId=team_abc',
    ]);
    expect(api.calls[0].headers['x-vercel-digest']).toMatch(/^[0-9a-f]{40}$/);
    const body = JSON.parse(api.calls[2].body);
    expect(body).toMatchObject({ project: 'prj_1', target: 'production' });
    expect(body.files.map((f) => f.file)).toEqual(['assets/a.js', 'index.html']);
  });

  it('leaves out teamId for a personal account', async () => {
    const api = fakeApi();
    await deployVercel(site, { ...env, VERCEL_ORG_ID: 'user_1' }, { fetchFn: api.fetchFn });
    expect(api.calls.every((c) => !c.url.includes('teamId'))).toBe(true);
  });

  it('reports a refusal without the token', async () => {
    const api = fakeApi({ error: { message: 'forbidden' } }, 403);
    const failure = deployVercel(site, env, { fetchFn: api.fetchFn });
    await expect(failure).rejects.toThrow(/POST \/v2\/files failed with 403/);
    await expect(failure).rejects.not.toThrow(/secret-token/);
  });
});
