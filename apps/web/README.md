<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      How the web app is organized and how to run, test and build it.
  Requirements:     None
  Associated Files: package.json, vite.config.ts, playwright.config.ts, ../../docs/ARCHITECTURE.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# apps/web

The Chromatarium web app: React 19, TypeScript and Vite. Everything runs in the browser; the color math is the Rust engine compiled to WebAssembly.

## Commands

Run from the repository root (or drop `--filter …` inside this folder).

| Command | What it does |
|---|---|
| `pnpm build:wasm` | Compiles the engine into `packages/core-wasm/pkg` (needed once, and after Rust changes) |
| `pnpm --filter @chromatarium/web dev` | Development server with the real engine at http://localhost:5173 |
| `pnpm --filter @chromatarium/web dev:stub` | Same, on the test-only stub engine (no Rust needed; colors are approximate) |
| `pnpm build` | Builds the engine and the app into `apps/web/dist` |
| `pnpm --filter @chromatarium/web preview` | Serves `dist/` at http://localhost:4173 |
| `pnpm --filter @chromatarium/web test` | Unit and component tests (Vitest, stub engine) |
| `pnpm e2e` | Browser tests against `dist/` (set `E2E_BROWSERS=chromium` to run one browser) |
| `pnpm check:bundle` | Checks the performance budget of the last build |

## Offline and install

Built apps register a service worker (`pwa/service-worker.js`; the build writes `dist/sw.js` with the list of files to store) and ship `public/manifest.webmanifest`, so after one visit the app starts without a network and can be installed. Development servers skip it, so code changes always show. A new version takes over once every tab of the old one is closed. Under the portable server, `src/state/local-server.ts` finds the session and Settings can save straight to the config file.

`dist/` is a plain static site: copy it anywhere. Add `?renderer=webgl` to a 3D screen's address (for example `#/dive?renderer=webgl`) to force WebGL2 when troubleshooting. Edit `dist/chromatarium.config.json` to change the defaults for everyone who uses that copy.

## Layout

| Folder | Contents |
|---|---|
| `src/app/` | Startup services, routing (`#/…`), the tiny store, error boundary, `App` |
| `src/engine/` | The two engine loaders; Vite picks one at build time |
| `src/state/` | Color history, settings layers and storage, interface state |
| `src/shells/` | Observatory, Studio and Glass, and the controls they share |
| `src/tools/` | One folder per tool (`lobby`, `picker`, `dive` with Light Lab, `shuffle`, `homing`, `demo`, `settings`), `space/` for what the 3D tools share, and `views.tsx`, which maps routes to tools (3D tools load on demand) |
| `src/three/` | The 3D stage (renderer, camera rig, input), the scenes (color space, Light Lab) and the React host component |
| `src/autopilot/` | The flight planner shared by Shuffle, Homing and demo mode |
| `src/components/` | Shared pieces: output panel, copy button, dialogs, live region, wipe |
| `src/theme/` | Design tokens, base styles, fonts, appearance logic |
| `src/tutorial/` | Steps, the logic that picks them, and the overlay |
| `src/shortcuts/` | The shortcut registry used by both the key handler and the cheat sheet |
| `src/test/` | Vitest setup and helpers |
| `e2e/` | Playwright browser tests |

## Adding a tool

1. Add the route name to `ROUTE_NAMES` in `src/app/routes.ts`.
2. Create `src/tools/<tool>/` and register its view in `src/tools/views.tsx`.
3. Mark it `ready` in `src/tools/lobby/catalog.ts`.
4. Add its strings to `packages/i18n/src/en.ts` and, if it is new to users, a tutorial step with the new version in `src/tutorial/steps.ts`.
5. Add tests, and add the route to `ROUTES` in `e2e/app.spec.ts` so it gets accessibility scans in every layout.
