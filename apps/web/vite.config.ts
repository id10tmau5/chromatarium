// =============================================================================
// Name:             vite.config.ts
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Build, dev-server and unit-test settings for the web app.
//                   Chooses the engine at build time (real WebAssembly, or
//                   the test-only stub with `--mode stub`), serves and ships
//                   the editable chromatarium.config.json next to the app,
//                   and adds a strict Content Security Policy to built pages.
// Requirements:     Vite 8, Vitest 5, @vitejs/plugin-react 6
// Associated Files: index.html, src/engine/load-wasm.ts, src/engine/load-stub.ts,
//                   ../../config/chromatarium.config.json, playwright.config.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import { readFileSync } from 'node:fs';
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
 * this (plus frame-ancestors, which a <meta> tag can't set) in checkpoint 5.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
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
    plugins: [react(), configFilePlugin(), cspPlugin()],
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
