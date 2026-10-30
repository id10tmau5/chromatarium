#!/usr/bin/env node
// =============================================================================
// Name:             deploy-host.mjs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Publishes a finished site folder to Netlify or Vercel
//                   through their HTTP APIs, using only Node.js itself. Their
//                   command-line tools would add hundreds of dependencies
//                   (several with open security advisories) to a job that
//                   holds deploy tokens; these two API calls need none.
//                     netlify: one zip upload to the site (goes live at once)
//                     vercel:  upload each file by its SHA-1, then create a
//                              production deployment listing them
//                   Tokens are read from the environment and only ever sent
//                   in an Authorization header. --dry-run lists what would
//                   be sent without contacting anything.
// Requirements:     Node.js 22+; `zip` on PATH for Netlify (ubuntu runners
//                   have it)
// Associated Files: ../.github/workflows/deploy.yml, ../deploy/netlify/README.md,
//                   ../deploy/vercel/README.md
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const USAGE = `Usage: node scripts/deploy-host.mjs <netlify|vercel> <site-folder> [--dry-run]

Environment:
  netlify  NETLIFY_AUTH_TOKEN, NETLIFY_SITE_ID
  vercel   VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID`;

/** Reads the command line; exits with usage on anything unexpected. */
export function parseArgs(argv) {
  const dryRun = argv.includes('--dry-run');
  const [host, folder, ...rest] = argv.filter((a) => a !== '--dry-run');
  if (!['netlify', 'vercel'].includes(host ?? '') || !folder || rest.length > 0) {
    throw new UsageError(USAGE);
  }
  return { host, folder: resolve(folder), dryRun };
}

/** A command-line mistake (exit code 2). */
class UsageError extends Error {}

/** Every file under `dir`, as forward-slash paths relative to it, sorted. */
export function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

/** A required environment variable, or a clear error naming it. */
export function requireEnv(env, name) {
  const value = env[name];
  if (!value) {
    throw new Error(`${name} is not set; add it as a repository secret (see deploy/README.md).`);
  }
  return value;
}

/** Calls an API and returns its JSON, or throws with the host's own message. */
async function api(fetchFn, url, init) {
  const response = await fetchFn(url, init);
  const text = await response.text();
  if (!response.ok) {
    // The token is never echoed: only the status and the host's reply.
    throw new Error(`${init.method ?? 'GET'} ${new URL(url).pathname} failed with ${response.status}: ${text.slice(0, 500)}`);
  }
  return text ? JSON.parse(text) : {};
}

/** Netlify: zips the folder and uploads it as a production deploy. */
export async function deployNetlify(folder, env, { dryRun = false, fetchFn = fetch } = {}) {
  const token = requireEnv(env, 'NETLIFY_AUTH_TOKEN');
  const site = requireEnv(env, 'NETLIFY_SITE_ID');
  const files = listFiles(folder);
  if (dryRun) {
    return { host: 'netlify', site, files: files.length };
  }
  const scratch = mkdtempSync(join(tmpdir(), 'chromatarium-netlify-'));
  try {
    const zipPath = join(scratch, 'site.zip');
    execFileSync('zip', ['-q', '-r', zipPath, '.'], { cwd: folder });
    const deploy = await api(fetchFn, `https://api.netlify.com/api/v1/sites/${encodeURIComponent(site)}/deploys`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/zip' },
      body: readFileSync(zipPath),
    });
    return { host: 'netlify', site, files: files.length, url: deploy.ssl_url ?? deploy.url ?? '' };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** Vercel: uploads every file, then creates a production deployment. */
export async function deployVercel(folder, env, { dryRun = false, fetchFn = fetch } = {}) {
  const token = requireEnv(env, 'VERCEL_TOKEN');
  const org = requireEnv(env, 'VERCEL_ORG_ID');
  const project = requireEnv(env, 'VERCEL_PROJECT_ID');
  const manifest = listFiles(folder).map((file) => {
    const data = readFileSync(join(folder, file));
    return { file, data, sha: createHash('sha1').update(data).digest('hex'), size: statSync(join(folder, file)).size };
  });
  if (dryRun) {
    return { host: 'vercel', project, files: manifest.length };
  }
  // Team accounts need teamId on every call; personal accounts must not send it.
  const query = org.startsWith('team_') ? `?teamId=${encodeURIComponent(org)}` : '';
  const auth = { Authorization: `Bearer ${token}` };
  for (const entry of manifest) {
    await api(fetchFn, `https://api.vercel.com/v2/files${query}`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/octet-stream', 'x-vercel-digest': entry.sha },
      body: entry.data,
    });
  }
  const deployment = await api(fetchFn, `https://api.vercel.com/v13/deployments${query}`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'chromatarium',
      project,
      target: 'production',
      files: manifest.map(({ file, sha, size }) => ({ file, sha, size })),
      // A finished static site: nothing to build.
      projectSettings: { framework: null, buildCommand: null, installCommand: null, outputDirectory: null },
    }),
  });
  return { host: 'vercel', project, files: manifest.length, url: deployment.url ? `https://${deployment.url}` : '' };
}

/** Runs the chosen host's deploy. */
export async function run(argv, env) {
  const { host, folder, dryRun } = parseArgs(argv);
  const deploy = host === 'netlify' ? deployNetlify : deployVercel;
  return deploy(folder, env, { dryRun });
}

/** Entry point: only calls functions. */
async function main() {
  try {
    const result = await run(process.argv.slice(2), process.env);
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(`deploy-host: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = error instanceof UsageError ? 2 : 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main();
}
