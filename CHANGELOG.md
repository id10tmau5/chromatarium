<!--
  ==============================================================================
  Name:             CHANGELOG.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.1.2
  Description:      Human-readable history of every notable change, newest
                    first. Format follows Keep a Changelog 1.1.0 and the
                    project uses Semantic Versioning (three-part versions).
  Requirements:     None
  Associated Files: README.md, docs/ROADMAP.md, docs/STYLE-GUIDE.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# Changelog

All notable changes to Chromatarium are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Entries are grouped under **Added**, **Changed**, **Deprecated**, **Removed**, **Fixed** and **Security**. Each v0.0.1 checkpoint is recorded as it lands so the history stays readable.

## [Unreleased]

### Added

- `docs/PLAN-0.1.0.md`: the plan for 0.1.0 "Mix" (Mirror; Dive's Slice, Breed and Paint Table modes; Showroom), with the choices made: Kubelka–Munk paint mixing plus a simple "Filters" model, six physical materials plus glow and neon, seeded Breed mutation off by default, and CLI parity.
- `docs/RUNNING.md`: step-by-step instructions for every way to run Chromatarium (Windows, macOS, Linux, Docker, Cloudflare Pages, Netlify, Vercel, GitHub Pages, from source), for both a private and a public repository.

### Changed

- Dependency updates, folded together from Dependabot PRs #15–#20 and checked as one: three 0.187, Vite 8.4, Vitest 5.1, typescript-eslint 8.74, jsdom 31, @testing-library/jest-dom 8 and other minor updates; clap 4.6.10, flate2 1.1.11, wasm-bindgen 0.2.130 (crate and CLI together); wrangler 4.171.0; GitHub Actions checkout 7, setup-node 7, upload-artifact 7, download-artifact 8, pnpm/action-setup 6.1.1, OSV-Scanner 2.7.1, install-action 2.90.14; `@types/node` 22.20.7. Playwright goes to 1.64.1, the newest release that works: 1.65.x bundles Firefox 159, which crashes during the accessibility scans (microsoft/playwright#43967), so Dependabot skips 1.65.x until a fixed release ships.
- Dependabot no longer proposes `@types/node` majors on their own; they follow the Node.js version in `.nvmrc`.
- The DCO check skips Dependabot's own commits on pull requests Dependabot opened (its bot can't sign off). Everything else, including other commits pushed to those branches, is still checked.
- The redundant `homepage` field (same URL as `repository`) is gone from the Rust manifests.

### Fixed

- The weekly Fuzz workflow builds the fuzz targets for the runner's own platform. It had failed on every run since it was added: the prebuilt cargo-fuzz is a static musl build, and it defaulted to building for musl, where AddressSanitizer can't run.
- The security report's fingerprint self-check no longer compares OSV-Scanner's own dependency fingerprints with GitHub's line hash (it always reported a mismatch for dependency findings).

### Security

- `serde_json` 1.0.157: RUSTSEC-2026-0649, -0650 and -0659 (skipped validation for `RawValue` from a map, stack overflow on deeply nested input, non-UTF-8 error text). It parses the settings file and the portable server's save requests, so this one reaches the shipped app.
- `cross-spawn` (development only) pinned to 7.1.1: Dependabot #4 (critical, command injection on Windows when spawning batch files, fixed in 7.1.0) and GHSA-w3gc-668g-rf8f (high, the same when the command isn't a plain program name, fixed in 7.1.1).
- `minimatch` (development only): CVE-2026-118764 (GHSA-g3hv-75wg-m249), disclosed after 0.0.1, plus Dependabot #2 (high), #5 (moderate) and #6 (low). typescript-eslint's 11.x copy is pinned to 11.0.10; the 3.1.5 copy used by ESLint and its plugins (no fixed 3.x) is accepted until 2027-01-31 and sits outside the later advisories' ranges.

## [0.0.1] - 2026-10-30

The first release: the color engine and CLI, the web app with its 3D tools, the portable app, the Docker image, and hosting configs, built in five checkpoints.

### Added (checkpoint 5: runtimes)

- **Portable app** (`apps/server`, `chromatarium-server`): one file with the web app built in. Opens your browser on `http://127.0.0.1:4747/` (any free port if that's taken), serves your real `chromatarium.config.json` (from `--config`, `$CHROMATARIUM_CONFIG`, or beside the program), and sends full security headers. Options: `--host`, `--port`, `--config`, `--read-only`, `--allow-remote-saves`, `--no-open`, `--allow-host`. Each request runs on its own thread; text files are served gzip-compressed (D-038).
- **Save to settings file:** under the portable app or Docker, Settings has a button that writes the current settings straight to the config file, then uses that file as the config layer.
- **Offline and install:** a service worker stores the app after one visit, so it starts with no network, including the 3D views; a web app manifest and icons make it installable (D-039).
- **Docker image:** about 7 MB, from `scratch`, non-root, settings in a `/config` volume, for amd64 and arm64 (D-040).
- **Hosting:** a `_headers` file shared by Cloudflare Pages and Netlify, and Vercel's `vercel.json`, with the same security headers as the portable app plus HSTS; GitHub Pages notes; a deploy workflow that switches on per host when its secrets exist (GitHub Pages: public repositories only), with Netlify and Vercel deployed through their APIs by `scripts/deploy-host.mjs` and wrangler pinned by lockfile (D-041).
- **Releases:** a `v*` tag builds binaries for Linux (x86_64, ARM64), macOS (Intel, Apple silicon) and Windows, pushes and smoke-tests the Docker image on GitHub Container Registry, then publishes the binaries with `SHA256SUMS` (D-042).
- CodeQL now also scans the Rust code.

### Security (checkpoint 5)

- The portable server only answers to loopback host names, needs a per-run token and a same-origin page for saves, keeps saving off on a network address unless `--allow-remote-saves`, and limits how many requests run at once.

### Changed (checkpoint 5)

- The CLI's file export now uses the shared safe writer in `chromatarium-config::file` (temporary file, then rename; symbolic links refused), also used by the portable app.
- The page's Content Security Policy adds `worker-src 'self'` and `manifest-src 'self'` for offline support.
- CI's web build setup moved into a shared action (`.github/actions/web-build-setup`), also used by releases and deploys; Dependabot watches it.

### Added (checkpoint 4: Dive, autopilot, Light Lab and demo mode)

- **3D renderer:** three.js `WebGPURenderer`, using WebGPU where it works and WebGL2 automatically everywhere else (D-005, D-034). Each 3D view says which it is using; a browser with neither gets a plain message and a link to the Picker. Views draw only when something changes, so a still view costs no CPU or battery. `?renderer=webgl` forces WebGL2 for troubleshooting.
- **Dive:** fly through the sRGB color space in OKLab (lightness up, hue around), drawn as about 17,600 dots from one batched engine call. Drag to turn, scroll to zoom, and with the view focused W A S D, E/Q and the arrow keys fly and turn (Shift for bigger steps). The panel names the color at the reticle and can make it current; "Fly to the current color" goes back.
- **Light Lab** (a Dive mode, `#/dive?m=light`): up to three colored lights on a white sphere, each set by typing any color or with the browser's picker, plus an intensity slider. The mix comes from the engine, which adds light in linear light and says when the result is brighter than a screen can show.
- **Autopilot:** one flight planner for Shuffle, Homing and demo mode (D-012). Flights ease out and back with a swing around the target; reduced motion or "skip animations" jumps straight there.
- **Shuffle:** flies to a random color and reveals it on landing.
- **Homing:** type any code or name and the camera flies to it, even outside what screens can show.
- **Demo mode** (`#/demo`, also in the Help menu): a self-running tour of the seeded colors from the demo settings. The screen opens in the demo layout without changing the layout setting (picking a layout by hand wins), and the normal layout returns on leaving. The **recorder** saves the 3D view or the whole tab as WebM or MP4, entirely on the device (D-036).
- **Engine:** `mix_lights` in the core (D-035); `gamutCloud` and `mixLights` WebAssembly exports, with matching stub versions and fixtures.
- **Tutorial:** steps for Dive, Light Lab, Shuffle, Homing and demo mode. Steps now wait until their part of the screen exists, which matters for screens that load on demand.
- Keyboard shortcuts cheat sheet lists the 3D keys.
- Navigation includes Dive, Shuffle and Homing; Lobby cards for all four 3D tools are live.
- **Tests:** 26 new unit and component tests (coordinates, camera rig, autopilot, demo runner, recorder formats, every 3D tool with a fake stage); browser tests for each 3D tool, and accessibility scans of the five new screens in every layout and scheme.

### Changed (checkpoint 4)

- The 3D tools load on demand, so startup stays about 95 KB of JavaScript (gzipped); `check-bundle-size.mjs` also limits the largest on-demand chunk to 300 KB (D-037). The 3D chunk is about 210 KB.
- react-three-fiber is not used; three.js is driven directly (D-034 amends D-002).
- The WebAssembly engine is built with a size-tuned profile and shrunk with `wasm-opt` (Binaryen, pinned and checksum-verified in CI), after the new engine calls took it 0.5 KB over its 150 KB budget.
- Dive's chosen color keeps its exact OKLCH rather than a rounded hex.

### Fixed (checkpoint 4)

- The decision index was missing D-027 to D-033.

### Added (checkpoint 3: web shell)

- **WebAssembly engine** (`chromatarium-wasm`): the color core and settings validator compiled for the browser, with a small JSON-envelope API (`{"ok":true,"value":…}` or `{"ok":false,"error":…,"issues":[…]}`) for analysis, OKLCH input, export, seeded random colors, WCAG 2 contrast, Chameleon themes, the color-plane image and every settings operation. Release builds are size-optimized.
- **WCAG 2 contrast** in the core: relative luminance, contrast ratio and AA/AAA levels.
- **Chameleon theme**: eight interface colors built from the current color, each nudged in OKLCH lightness until it meets its contrast target (text 7:1, secondary text and accent 4.5:1), tested for every seed in light and dark.
- **`@chromatarium/core-wasm`**: typed TypeScript wrapper that shape-checks every reply from the engine, plus a test-only stub engine. A Rust test captures real engine replies into a shared fixtures file so the TypeScript side is tested against the exact output.
- **`@chromatarium/i18n`**: every interface string in one typed English catalog, with placeholders.
- **Web app** (`apps/web`, React 19 + Vite):
  - **Lobby** with the tool catalog and a "continue with" shortcut.
  - **Picker**: type any supported color, a hue × chroma color plane (keyboard-operable, out-of-gamut areas checkered), OKLCH sliders with exact number boxes, random, undo/redo (100 steps; continuous drags count as one), and shareable links (`#/picker?c=3A7F8C`).
  - **Output panel** (pulled forward from checkpoint 4): every format with copy buttons, copy all, `.txt`/`.md`/`.json` export, nearest names and ANSI matches, and opposite/inverse swatches.
  - **Settings editor**: a form generated from the JSON Schema showing where each value comes from (default, config file, saved, this visit) with per-setting reset; a JSON view that shows exactly what will change before applying; import and download of settings files. The engine validates every change.
  - **Three layouts** (Observatory, Studio, Glass) switchable at any time from a three-button switcher or Alt+L; Glass panels become more opaque when contrast is low.
  - **Themes**: system, light, dark and Chameleon.
  - **Tutorial** framework: steps tagged by version so updates show only what's new; basic and advanced tracks; replay from Help.
  - **Keyboard shortcuts** with a cheat sheet (`?`), screen-reader announcements, skip link, visible focus, reduced-motion support and a low-power mode.
  - `chromatarium.config.json` beside the app sets site-wide defaults.
- **Testing:** 58 unit and component tests on the stub engine; Playwright browser tests of the built app (startup without console errors, navigation, layouts, color entry, JSON review, tutorial) plus axe accessibility scans of every screen in every layout and color scheme; CI runs these in Chromium, Firefox and WebKit against the real WebAssembly build.
- `scripts/check-bundle-size.mjs`: fails CI if startup JavaScript exceeds 250 KB or the engine exceeds 150 KB (gzipped).
- ESLint 9 with type-aware rules, React hooks rules, jsx-a11y and bans on HTML-injection APIs and `eval`.

### Changed (checkpoint 3)

- `demo.seed` is limited to 2^53 − 1 so every seed survives the trip through JavaScript (D-032).
- CI's web job installs the pinned Rust toolchain and wasm-bindgen CLI, builds the real engine, enforces the budget and runs the browser tests on all three engines.

### Security (checkpoint 3)

- Code scanning works without GitHub's Security tab (D-033): `scripts/security-report.mjs` turns CodeQL and OSV-Scanner results into a run summary, inline annotations, a sticky pull-request comment and one tracking issue per finding (opened, closed when fixed, reopened if it returns), using GitHub's own fingerprint and severity rules. Findings are accepted only through reviewed entries with an expiry date in `.github/security-accepted.json` or `osv-scanner.toml`. Pull requests fail when they add a finding at medium or above. When code scanning is available, results go to the Security tab instead.
- The OSV scan on pull requests now checks every lockfile; before, it reported "No lockfiles found" and checked nothing.
- Fixed what the first full scan found: third-party actions are pinned to commit hashes (CodeQL `actions/unpinned-tag`, 10 places), and the engine build script reads the WebAssembly file once instead of checking it and then reading it (CodeQL `js/file-system-race`).

- Built pages carry a Content Security Policy that allows only the app's own files, plus `wasm-unsafe-eval` for WebAssembly; no inline scripts, no third-party requests (D-031).
- Shared links accept only 3- or 6-digit hex; settings keys refuse `__proto__`, `constructor` and `prototype`; settings files and saved data are size-limited and re-validated before use.
- Nothing is stored in the browser unless "Remember settings" is turned on.

### Added (checkpoint 2: color engine, settings and CLI)

- **Color engine** (`chromatarium-core`, zero required dependencies):
  - One canonical color value (extended linear sRGB), converted on demand to sRGB, HSL, HSV, OKLab, OKLCH, CIELAB, Display P3 and approximate CMYK.
  - Parser for hex (`#3A7F8C`, `#3a7`, no `#`), `rgb()`, `hsl()`, `oklch()`, `oklab()`, `color(display-p3 ...)`, `color(srgb ...)`, ANSI indexes (`ansi:30`), escape sequences (`\e[38;5;30m`, `\e[38;2;r;g;bm`) and the 148 CSS named colors. Strict by design: out-of-range values, alpha, 4/8-digit hex, `inf`/`nan` and inputs over 256 characters are rejected with messages that explain the fix; misspelled names get "did you mean" suggestions.
  - CSS Color 4 gamut mapping (chroma reduction in OKLCH) for wide-gamut colors.
  - ΔE OK (scaled ×100) and CIEDE2000, verified against the Sharma, Wu and Dalal reference pairs.
  - Nearest ANSI 256 color (fixed entries 16–255) and nearest ANSI 16 color (xterm defaults), plus truecolor and 256-color escape sequences.
  - Nearest CSS name and generated descriptive names ("Soft teal", "Light vivid orange").
  - Opposite (OKLCH hue + 180°) and inverse (255 − RGB) colors.
  - Seeded `SplitMix64` random colors, identical on every platform.
  - `ColorReport` with `.txt` and `.md` export, and JSON through the optional `serde` feature. Markdown export escapes user input.
- **Settings** (`chromatarium-config`): typed settings model (layout, theme, motion, output, tutorial, privacy, demo); partial settings files; validation that reports every problem at once; schema versioning with a migration path; dotted-key `get`/`set`/`unset` with typo suggestions; a 64 KiB size limit; rejection of `__proto__`, `constructor` and `prototype` keys; and generated `config/chromatarium.schema.json` and `config/chromatarium.config.json`, kept in sync by tests.
- **CLI** (`chromatarium`): `convert`, `name`, `swatch`, `opposite`, `inverse`, `random` and `config` (`path`, `show`, `keys`, `get`, `set`, `unset`, `reset`, `validate`, `init`, `schema`). Text, Markdown and JSON output; `--output` export that never overwrites without `--force` and writes atomically; one color per line from stdin with `-`; `--color auto|always|never` with `NO_COLOR` support and truecolor/256-color detection; every input validated before any output.
- **Testing:** 108 unit, integration and property tests (plus 1 exhaustive test run weekly); property-based tests (proptest) for the parser, formats, gamut mapping, distances and settings; an exhaustive test confirming all 16.7 million 8-bit colors round-trip through every CSS format; cargo-fuzz targets for the color parser and settings loader; a weekly `Fuzz` workflow running both.
- `clippy.toml` (test allowances, color-science doc terms).

### Changed (checkpoint 2)

- OKLCH and OKLab output use 5 decimals. Property testing showed 4 decimals sent about 13,600 (OKLCH) and 41,000 (OKLab) colors back one step off; 5 decimals round-trips every color.
- File headers and docs updated for the new crates; `*.proptest-regressions` files are exempt from the header check.

### Added (checkpoint 1: repository foundation)

- Monorepo layout: Cargo workspace for Rust crates and pnpm workspace for TypeScript, with a `README.md` in every top-level folder explaining what belongs there.
- `chromatarium-core` crate (MIT OR Apache-2.0) with version identity and a strict three-part version parser.
- `chromatarium-cli` crate (AGPL-3.0-or-later) providing the `chromatarium` command with `--help` and `--version`, consistent error messages, and documented exit codes (0 success, 1 failure, 2 usage).
- Split licensing: `LICENSE` (AGPL-3.0) at the root; `LICENSE-MIT` and `LICENSE-APACHE` in the core crate.
- Documentation: README, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, and `docs/` ARCHITECTURE, ROADMAP, DECISIONS and STYLE-GUIDE.
- Standard file header on every file, including an `SPDX-License-Identifier` line.
- `scripts/check-headers.sh`: verifies every header field, that `Name` matches the file name, and that each file's license matches its folder.
- `scripts/check-dco.sh`: verifies every commit in a pull request has a matching `Signed-off-by` line.
- CI workflow: formatting, Clippy lints (pedantic, warnings as errors), tests on Linux, Windows and macOS, rustdoc, cargo-deny, cargo-audit, header checks, DCO checks, and a web job that switches on automatically once the web app exists.
- Security workflow: CodeQL and OSV-Scanner on pushes, pull requests and a weekly schedule.
- Dependabot for Cargo, npm and GitHub Actions; issue forms; pull request template; CODEOWNERS.
- Tooling configs: pinned Rust 1.97.0 toolchain (with the WASM target), rustfmt, cargo-deny policy, strict shared TypeScript config, pnpm supply-chain hardening (3-day minimum release age, install scripts blocked, exact versions), EditorConfig, Git attributes and ignore rules.

### Security

- `unsafe` Rust is forbidden workspace-wide; panicking shortcuts (`unwrap`, `expect`, `panic!`) are lint errors outside tests.
- Dependency license allow-list keeps copyleft code out of the permissive core.
- Workflows run with read-only `GITHUB_TOKEN` permissions by default and pass untrusted values through environment variables rather than inline expressions.
- Checkpoint 2: parsers fuzzed and property-tested to never panic; settings files size-limited and screened for prototype-pollution keys; CLI file writes refuse symlinks and folders, and never clobber existing files without `--force`.

[Unreleased]: https://github.com/id10tmau5/chromatarium/compare/v0.0.1...HEAD
[0.0.1]: https://github.com/id10tmau5/chromatarium/releases/tag/v0.0.1
