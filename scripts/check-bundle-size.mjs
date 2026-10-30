#!/usr/bin/env node
// =============================================================================
// Name:             check-bundle-size.mjs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Enforces the performance budget on a built web app:
//                   JavaScript loaded at startup (scripts and module preloads
//                   named in index.html), the largest chunk loaded later (the
//                   3D renderer), and the WebAssembly engine, all measured
//                   gzipped. Exits 1 if any is over budget, or if the build
//                   is missing.
// Requirements:     Node.js 22+
// Associated Files: ../apps/web/dist/, ../docs/ARCHITECTURE.md (budgets),
//                   ../.github/workflows/ci.yml
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

/** Budgets in bytes (gzipped). */
const BUDGET = { startupJs: 250 * 1024, lazyChunk: 300 * 1024, wasm: 150 * 1024 };

/** Gzipped size of a file, at the level most servers use. */
function gzipSize(path) {
  return gzipSync(readFileSync(path), { level: 9 }).length;
}

/** Local script and modulepreload paths named in index.html. */
function startupScripts(dist) {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const pattern = /<(?:script[^>]*\ssrc|link[^>]*rel="modulepreload"[^>]*\shref)="([^"]+\.js)"/g;
  return [...html.matchAll(pattern)].map((m) => m[1]).filter((src) => !/^[a-z]+:/i.test(src));
}

/** Every JavaScript file in the assets folder that isn't loaded at startup. */
function lazyChunks(dist, startup) {
  const assets = join(dist, 'assets');
  const loaded = new Set(startup.map((src) => src.replace(/^\.?\//, '')));
  return existsSync(assets)
    ? readdirSync(assets)
        .filter((f) => f.endsWith('.js') && !loaded.has(`assets/${f}`))
        .map((f) => join(assets, f))
    : [];
}

/** Every .wasm file in the build's assets folder. */
function wasmFiles(dist) {
  const assets = join(dist, 'assets');
  return existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.wasm')).map((f) => join(assets, f)) : [];
}

/** Formats bytes as KB with one decimal. */
function kb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/** Prints one line and returns whether it passed. */
function report(label, size, budget) {
  const ok = size <= budget;
  console.log(`${ok ? 'ok  ' : 'OVER'} ${label}: ${kb(size)} gzipped (budget ${kb(budget)})`);
  return ok;
}

/** Entry point. */
function main() {
  const dist = resolve(process.argv[2] ?? 'apps/web/dist');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error(`No build found at ${dist}. Run "pnpm --filter @chromatarium/web build" first.`);
    process.exit(1);
  }
  const scripts = startupScripts(dist);
  if (scripts.length === 0) {
    console.error('index.html names no local scripts; the build looks wrong.');
    process.exit(1);
  }
  const jsTotal = scripts.reduce((sum, src) => sum + gzipSize(join(dist, src.replace(/^\.?\//, ''))), 0);
  let ok = report(`startup JavaScript (${scripts.length} file${scripts.length === 1 ? '' : 's'})`, jsTotal, BUDGET.startupJs);
  const chunks = lazyChunks(dist, scripts).map((file) => ({ file, size: gzipSize(file) })).sort((a, b) => b.size - a.size);
  if (chunks[0]) {
    ok = report(`largest on-demand chunk (${basename(chunks[0].file)})`, chunks[0].size, BUDGET.lazyChunk) && ok;
  }
  const wasm = wasmFiles(dist);
  if (wasm.length === 0) {
    console.log('note WebAssembly: none in this build (stub engine)');
  } else {
    ok = report('WebAssembly engine', wasm.reduce((sum, f) => sum + gzipSize(f), 0), BUDGET.wasm) && ok;
  }
  process.exit(ok ? 0 : 1);
}

main();
