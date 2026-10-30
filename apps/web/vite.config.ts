// =============================================================================
// Name:             vite.config.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Build, dev-server and unit-test settings for the web app.
//                   Chooses the engine at build time (real WebAssembly, or
//                   the test-only stub with `--mode stub`), serves and ships
//                   the editable chromatarium.config.json next to the app,
//                   adds a strict Content Security Policy to built pages,
//                   and writes the offline service worker (sw.js) with the
//                   list of files to store.
// Requirements:     Vite 8, Vitest 5, @vitejs/plugin-react 6
// Associated Files: index.html, src/engine/load-wasm.ts, src/engine/load-stub.ts,
//                   ../../config/chromatarium.config.json, playwright.config.ts,
//                   pwa/service-worker.js, public/manifest.webmanifest
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** The app version, from package.json (one source of truth). */
const version = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string })
  .version;

/** The repository's generated defaults file, shipped next to index.html. */
const CONFIG_FILE_NAME = 'chromatarium.config.json';
const configFilePath = fileURLToPath(new URL(`../../config/${CONFIG_FILE_NAME}`, import.meta.url));

/**
 * Content Security Policy for built pages (D-031). `wasm-unsafe-eval` is
 * the narrow permission WebAssembly needs; nothing else may run code, and
 * nothing may load from another site. Hosts that can send headers repeat
 * this (plus frame-ancestors, which a <meta> tag can't set): see
 * apps/server/src/headers.rs and deploy/. worker-src and manifest-src
 * cover the offline service worker and the install manifest.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Serves the config file in development and emits it into the build. */
function configFilePlugin(): Plugin {
  return {
    name: 'chromatarium-config-file',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0]?.endsWith(`/${CONFIG_FILE_NAME}`)) {
          response.setHeader('Content-Type', 'application/json');
          response.end(readFileSync(configFilePath, 'utf8'));
          return;
        }
        next();
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: CONFIG_FILE_NAME, source: readFileSync(configFilePath, 'utf8') });
    },
  };
}

/** Adds the CSP <meta> tag to built pages only (dev needs inline HMR scripts). */
function cspPlugin(): Plugin {
  return {
    name: 'chromatarium-csp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
  };
}

/** The service worker source; the build fills in its file list and cache name. */
const serviceWorkerPath = fileURLToPath(new URL('./pwa/service-worker.js', import.meta.url));

/**
 * Files stored for offline use. Source maps are for debugging only; old
 * .woff fonts duplicate .woff2; and only the Latin font subsets are needed
 * to start (fixed weights such as `-latin-400-` and variable fonts such as
 * `-latin-wght-`; other subsets are stored on first use).
 */
function precached(file: string): boolean {
  if (file.endsWith('.map') || file.endsWith('.woff') || file === 'sw.js' || file === CONFIG_FILE_NAME) {
    return false;
  }
  return !file.endsWith('.woff2') || /-latin-(?:\d+|wght)-/.test(file);
}

/** Every file under `dir`, as forward-slash paths relative to it. */
function listFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

/** Writes sw.js into the finished build with the file list and a cache name. */
function pwaPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'chromatarium-pwa',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir.startsWith('/') ? config.build.outDir : join(config.root, config.build.outDir);
    },
    // After everything (public files included) is written.
    closeBundle() {
      const files = listFiles(outDir).filter(precached);
      // The cache name changes whenever any stored file changes.
      const hash = createHash('sha256');
      for (const file of files) {
        hash.update(file).update(readFileSync(join(outDir, file)));
      }
      const cache = `chromatarium-${version}-${hash.digest('hex').slice(0, 12)}`;
      const source = readFileSync(serviceWorkerPath, 'utf8')
        .replace('/* @precache */ []', JSON.stringify(files))
        .replace("/* @cache */ 'chromatarium-dev'", JSON.stringify(cache));
      writeFileSync(join(outDir, 'sw.js'), source);
    },
  };
}

export default defineConfig(({ mode }) => {
  // The stub is chosen only by an explicit `--mode stub`; every other build
  // gets the real engine. The alias means only ONE loader file is ever part
  // of a build, so a production bundle can't contain the stub.
  const engine = mode === 'stub' || mode === 'test' ? 'stub' : 'wasm';
  const loader = fileURLToPath(new URL(`./src/engine/load-${engine}.ts`, import.meta.url));
  return {
    // Relative asset paths, so the build works from any folder or subpath
    // (GitHub Pages serves it under /chromatarium/).
    base: './',
    plugins: [react(), configFilePlugin(), cspPlugin(), pwaPlugin()],
    resolve: { alias: { 'virtual:engine-loader': loader } },
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __ENGINE_KIND__: JSON.stringify(engine),
    },
    build: {
      target: 'es2022',
      // Never inline assets as data: URIs; every file stays a real file the
      // CSP can allow by origin.
      assetsInlineLimit: 0,
      // The 3D chunk (three.js) is about 800 KB before compression. The real
      // limits are gzipped budgets in scripts/check-bundle-size.mjs (D-037).
      chunkSizeWarningLimit: 900,
      sourcemap: true,
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
      restoreMocks: true,
    },
  };
});
