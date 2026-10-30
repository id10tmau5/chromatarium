<!--
  ==============================================================================
  Name:             DECISIONS.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Decision log (lightweight architecture decision records).
                    Each entry captures what was decided, why, and what was
                    considered instead, so future changes start from the
                    original reasoning.
  Requirements:     None
  Associated Files: ARCHITECTURE.md, ROADMAP.md, STYLE-GUIDE.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# Decision log

Each decision has an ID that code comments and docs can reference (for example "see D-003"). To change a decision, add a new entry that **supersedes** the old one; never rewrite history.

| ID | Decision | Status |
|---|---|---|
| D-001 | Name: Chromatarium, with one-word tool names | Accepted |
| D-002 | Stack: Rust core, React + TypeScript web app, WGSL/GLSL shaders | Accepted (3D part amended by D-034) |
| D-003 | Split license: core MIT OR Apache-2.0, everything else AGPL-3.0 | Accepted |
| D-004 | One Rust core plus a CLI, not multiple Rust UI frameworks | Accepted |
| D-005 | Renderer: WebGPU first with WebGL2 fallback | Accepted |
| D-006 | Browser support: last two versions of Chrome, Edge, Firefox, Safari | Accepted |
| D-007 | Five runtimes: GitHub Pages, Cloudflare, Vercel, portable binary, Docker | Accepted |
| D-008 | Three runtime-switchable layout shells | Accepted |
| D-009 | Schema-driven config with no browser storage by default | Accepted |
| D-010 | No telemetry by default; pluggable, self-hostable adapters | Accepted |
| D-011 | OKLab / OKLCH as the working color space | Accepted |
| D-012 | One autopilot engine for Shuffle, Homing, demo and tutorials | Accepted |
| D-013 | DCO sign-off instead of a contributor license agreement | Accepted |
| D-014 | Versioning and header version policy | Accepted |
| D-015 | Accessibility target WCAG 2.2 AA plus an accessible 2D mode | Accepted |
| D-016 | Bundled FOSS fonts; Google Fonts opt-in | Accepted |
| D-017 | LAN features only through the local runtimes | Accepted |
| D-018 | Tutorials show "what's new" per version instead of replaying | Accepted |
| D-019 | Monorepo: Cargo workspace + pnpm workspace | Accepted |
| D-020 | Definitions of "opposite" and "inverse" | Accepted |
| D-021 | Material effects are render styles; tone presets are color regions | Accepted |
| D-022 | Output precision is the smallest that round-trips every color | Accepted |
| D-023 | Nearest ANSI 256 searches only the fixed entries 16–255 | Accepted |
| D-024 | Strict parsing: reject out-of-range and ambiguous input | Accepted |
| D-025 | Settings defined as Rust types; schema and defaults generated | Accepted |
| D-026 | Descriptive names are generated, not looked up | Accepted |
| D-027 | `unsafe` allowed only in the WebAssembly crate's generated glue | Accepted |
| D-028 | JSON envelopes across the WebAssembly boundary | Accepted |
| D-029 | A test-only stub engine | Accepted |
| D-030 | Hash routing and small external stores | Accepted |
| D-031 | Content Security Policy on built pages | Accepted |
| D-032 | Seeds fit in JavaScript numbers (≤ 2^53 − 1) | Accepted |
| D-033 | Code scanning without the Security tab | Accepted |
| D-034 | three.js WebGPURenderer driven directly, not react-three-fiber | Accepted |
| D-035 | Light mixing in the core, in linear light | Accepted |
| D-036 | Demo recorder on the device (MediaRecorder) | Accepted |
| D-037 | 3D tools load on demand, with gzipped budgets | Accepted |
| D-038 | Portable server: tiny_http, app embedded, local-only saves | Accepted |
| D-039 | Offline support with a hand-written service worker | Accepted |
| D-040 | Docker image from scratch, with prebuilt static binaries | Accepted |
| D-041 | Hosted deploys switch on by secrets; one header source; no host CLIs with open advisories | Accepted |
| D-042 | Releases on version tags: five targets, checksums, GHCR | Accepted |

---

### D-001: Name

**Date:** 2026-10-27

**Decision:** The suite is **Chromatarium** (a planetarium for color). Tools use one-word names: Lobby, Dive, Shuffle, Homing, Mirror, Lexicon, Showroom, Loom, Facade, Testbench, QRaft, Glyph, Drift, Chorus.

**Alternatives:** Huestation (more utilitarian); Chromau5 (a nod to the author's handle, but a trademark risk if hosted publicly).

### D-002: Stack

**Date:** 2026-10-27

**Decision:** Color math in Rust, compiled to WebAssembly for the browser. UI in React with TypeScript (strict mode); 3D through three.js with react-three-fiber (superseded: three.js is driven directly, see D-034). Shaders in WGSL and GLSL.

**Why:** Rust gives fast, deterministic math shared by the CLI, server and browser. React and R3F have by far the largest 3D ecosystem. TypeScript catches whole classes of bugs before runtime.

**Alternatives:** Plain JavaScript (rejected: weaker safety); a Rust UI framework such as Leptos or Bevy (rejected: much smaller 3D and UI ecosystem; see D-004).

### D-003: Split license

**Date:** 2026-10-27

**Decision:** `crates/chromatarium-core` is `MIT OR Apache-2.0`. Everything else is `AGPL-3.0-or-later`.

**Why:** The permissive core lets anyone reuse the color math, which is how a library gets adopted. AGPL on the apps means anyone who hosts or ships a modified Chromatarium must share their changes, which protects the part worth protecting. Apache-2.0 adds an explicit patent grant; MIT is the simplest permissive option; offering both is the Rust norm.

**Rules that follow:** Code flows from the core into the apps, never back. `deny.toml` keeps copyleft dependencies out of the tree. `scripts/check-headers.sh` checks every file's license against its folder. The hosted app links to its source code to satisfy AGPL.

**Alternatives:** MIT OR Apache-2.0 everywhere (simplest, but allows closed rebranded hosted copies); GPL-3.0 (does not cover hosted copies); AGPL-3.0 everywhere (discourages reuse of the core).

### D-004: One core plus a CLI, not multiple Rust UI frameworks

**Date:** 2026-10-27

**Decision:** Do not build parallel frontends in several Rust UI frameworks. Build one core library and a CLI on top of it.

**Why:** Each frontend would reimplement every screen, multiplying work, bugs and docs for something users never see. A clean core library leaves the door open for anyone to add an egui or Leptos frontend later without forking.

### D-005: WebGPU first, WebGL2 fallback

**Date:** 2026-10-27

**Decision:** Detect WebGPU at startup and use it when available; otherwise use WebGL2 automatically.

**Why:** WebGPU is needed for HDR output and makes compute-heavy effects cheaper. WebGL2 keeps every browser in the support matrix working.

**Cost:** Two shader paths to maintain from day one; mitigated by sharing one scene description.

### D-006: Browser support

**Date:** 2026-10-27

**Decision:** Officially support the last two versions of Chrome, Edge, Firefox and Safari (macOS and iOS). Missing optional APIs degrade gracefully.

### D-007: Five runtimes

**Date:** 2026-10-27

**Decision:** Ship the same static build to GitHub Pages, Cloudflare and Vercel, plus a portable Rust binary and a Docker image that serve it locally.

**Why:** Hosted copies are easy to share; Cloudflare and Vercel add the security headers GitHub Pages cannot send. The local runtimes add what browsers alone cannot do: write the config file and relay to LAN devices.

**Note:** Opening `index.html` from disk (`file://`) is not supported because browsers block WASM, camera and offline caching there. The portable binary is the "double-click and go" option.

### D-008: Three layout shells, switchable at runtime

**Date:** 2026-10-27

**Decision:** Observatory (default), Studio and Glass layouts built from one shared component set, switchable at any time through a three-button switcher, a keyboard shortcut or the `ui.layout` setting. Glass is the default for demo mode and Drift.

**Why:** Each layout serves a different use. Building one component set with three arrangements keeps the extra cost to roughly 15–20% instead of tripling the UI.

**Guards:** Glass raises panel opacity when contrast fails, honors "reduce transparency," and turns solid in low-power mode. Every shell runs through the same end-to-end and accessibility tests.

### D-009: Schema-driven config, no storage by default

**Date:** 2026-10-27

**Decision:** One JSON Schema defines every setting and generates the settings editor, validation and docs. Nothing is stored in the browser unless the user turns on "Remember settings."

**Why:** One source of truth prevents drift. Browsers cannot write files to disk, so hosted runtimes offer the updated file as a download, while local runtimes write it directly.

### D-010: Telemetry off by default

**Date:** 2026-10-27

**Decision:** The app talks to a telemetry interface whose default does nothing. Self-hosted Umami or Plausible adapters can be compiled in by a build flag, still require runtime opt-in, and honor Global Privacy Control and Do Not Track. Hosting platforms' own analytics stay off.

### D-011: OKLab and OKLCH as the working color space

**Date:** 2026-10-27

**Decision:** All perceptual operations (navigation, distances, palettes, opposite colors, gamut mapping) run in OKLab / OKLCH. ΔE<sub>OK</sub> is the default distance, with CIEDE2000 also available.

**Why:** OKLab is close to perceptually uniform: equal steps look like equal changes, which HSL and RGB do not offer.

### D-012: One autopilot engine

**Date:** 2026-10-27

**Decision:** A single engine animates the camera to a target color. Shuffle, Homing, demo mode and tutorials all use it, differing only in where the target comes from.

### D-013: DCO instead of a CLA

**Date:** 2026-10-27

**Decision:** Contributors sign off commits under the Developer Certificate of Origin. CI checks that each commit's sign-off matches its author.

**Why:** Lightweight for contributors while keeping the provenance of every contribution clear.

### D-014: Versioning and header versions

**Date:** 2026-10-27

**Decision:** Releases use three-part Semantic Versioning (`MAJOR.MINOR.PATCH`). One version is shared across the workspace. A file header's `Version` is the release in which that file last changed.

### D-015: Accessibility

**Date:** 2026-10-27

**Decision:** Target WCAG 2.2 AA for all interface chrome. Every result reachable through a 3D view is also reachable through the accessible 2D mode. Where a visual tool cannot be made fully accessible, its outcome is still available another way, and the docs say so.

### D-016: Fonts

**Date:** 2026-10-27

**Decision:** Bundle FOSS fonts by default. Loading Google Fonts in Glyph is opt-in, because it sends the visitor's IP address to Google. Installed system fonts are available where the browser supports the Local Font Access API.

### D-017: LAN features only through local runtimes

**Date:** 2026-10-27

**Decision:** Smart-bulb sync and any other LAN device access run only through the portable binary or Docker, which relay requests with token checks.

**Why:** Browsers rightly block hosted HTTPS pages from calling plain-HTTP devices on a local network.

### D-018: Version-tagged tutorials

**Date:** 2026-10-27

**Decision:** Each feature is tagged with the version that introduced it. Settings store the last version the user has seen. After an update, only new features get guided hints; the full basic and advanced tours are replayable at any time.

**Why:** Replaying the whole tutorial after every update would be annoying.

### D-019: Monorepo

**Date:** 2026-10-27

**Decision:** One repository with a Cargo workspace (`crates/`, later `apps/server`) and a pnpm workspace (`apps/`, `packages/`).

**Why:** The core, its WASM bindings and the web app change together; one repository keeps those changes in one pull request.

### D-020: "Opposite" and "inverse"

**Date:** 2026-10-27

**Decision:**

- **Opposite:** rotate the OKLCH hue by 180°, keeping lightness and chroma, then gamut-map into sRGB.
- **Inverse:** `255 − value` on each sRGB channel. This also flips lightness, so a light color's inverse is dark.

### D-021: Material effects versus tone presets

**Date:** 2026-10-27

**Decision:** Liquid, plasma, glow, neon and metallic are **render styles** in Showroom; they change how a color looks, not its codes. Pastel, vivid, muted and earthy are **regions of color space**, offered as filters that constrain the picker. HDR is a **display mode**, not a color type.

### D-022: Output precision

**Date:** 2026-10-27

**Decision:** Each format prints the fewest decimals that still round-trip: hex and `rgb()` integers, HSL and HSV 1 decimal, OKLCH and OKLab 5 decimals (hue 2), Display P3 4 decimals.

**Why:** A code copied from Chromatarium must mean exactly the color shown. Property testing caught that 4 decimals in OKLCH and OKLab sent about 13,600 and 41,000 colors (respectively) back one step off. An exhaustive test now checks all 16.7 million 8-bit colors in every format.

### D-023: ANSI 256 matching

**Date:** 2026-10-27

**Decision:** The 256-color match searches only indexes 16–255. The 16-color match searches 0–15 using xterm's default values and is labeled approximate.

**Why:** Terminal themes redefine colors 0–15, so a match there would look different on every machine. Indexes 16–255 are fixed by the xterm standard.

### D-024: Strict parsing

**Date:** 2026-10-27

**Decision:** The parser rejects anything ambiguous or out of range (for example `rgb(300, 0, 0)`, `#FFFF`, `inf`) instead of clamping or guessing as CSS does, and every rejection explains the fix. Alpha is rejected until a release supports transparency.

**Why:** A color tool that silently changes input hides mistakes. Clear errors teach the syntax.

### D-025: Settings as Rust types

**Date:** 2026-10-27

**Decision:** Settings are defined once as Rust types with doc comments. The JSON Schema and defaults file are generated from them, committed, and checked by tests.

**Why:** One source of truth (D-009) that the compiler enforces. The web app reads the generated schema, so it never needs its own copy of the rules.

### D-026: Descriptive color names

**Date:** 2026-10-27

**Decision:** Besides the nearest of the 148 CSS names, each color gets a generated description from its OKLCH lightness, chroma and hue family, such as "Soft teal". Teal and cyan share a hue, so dark cyans are called teal.

**Why:** Most colors have no official name. A generated description is always available, consistent and offline. A larger community name list can be added later as a separate source.

### D-027: `unsafe` allowed in the WebAssembly crate only

**Date:** 2026-10-28

**Decision:** `chromatarium-wasm` overrides the workspace `unsafe_code = "forbid"` lint with `allow`, because the code `#[wasm_bindgen]` generates uses `unsafe`. Every hand-written module in the crate declares `#![forbid(unsafe_code)]`, so none of our own code can use it.

**Why:** wasm-bindgen is the standard, audited bridge between Rust and JavaScript. The exception is limited to generated glue and is visible in one place.

### D-028: JSON envelopes across the WebAssembly boundary

**Date:** 2026-10-28

**Decision:** Engine functions return a JSON string: `{"ok":true,"value":…}` or `{"ok":false,"error":"…","issues":[…]}`. The TypeScript wrapper parses and shape-checks every reply. Real replies are captured by a Rust test into `packages/core-wasm/test/fixtures/envelopes.json`, and the TypeScript tests use that file.

**Why:** Errors become values instead of thrown exceptions, both languages agree on one documented shape, and a change on the Rust side breaks a test on the TypeScript side instead of failing in the browser.

### D-029: A test-only stub engine

**Date:** 2026-10-28

**Decision:** `@chromatarium/core-wasm/stub` is a small TypeScript engine with approximate math, used by unit tests and `--mode stub` builds. Normal builds alias the engine loader to the real WebAssembly file, so a production bundle cannot contain the stub. The app shows a banner and sets `data-engine="stub"` when it runs, and CI fails if the browser tests see anything other than the real engine.

**Why:** UI tests stay fast and run without a Rust toolchain, while CI still proves the real engine works in all three browser engines.

### D-030: Hash routing and small external stores

**Date:** 2026-10-28

**Decision:** Screens are addressed by the URL hash (`#/picker?c=3A7F8C`). State lives in small stores read with React's `useSyncExternalStore`, one each for color, settings and interface state. No router or state library.

**Why:** Hash routes work on every static host and from any subfolder with no server rules. The stores are about 50 lines, easy to test without React, and avoid two dependencies.

### D-031: Content Security Policy

**Date:** 2026-10-28

**Decision:** Built pages include a CSP `<meta>` tag: everything from `'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`. Assets are never inlined as `data:` URIs. Hosts that can send headers will repeat the policy and add `frame-ancestors` in checkpoint 5.

**Why:** It blocks injected scripts and third-party requests by default. `wasm-unsafe-eval` is the narrow permission WebAssembly compilation needs; it does not allow `eval`.

### D-032: Seeds fit in JavaScript numbers

**Date:** 2026-10-28

**Decision:** `demo.seed` and random seeds are limited to 0 through 2^53 − 1 (`Number.MAX_SAFE_INTEGER`). The settings validator and the engine reject larger values.

**Why:** JavaScript numbers lose precision above 2^53, so a larger seed saved in a file would silently become a different seed in the browser and a "reproducible" demo would not reproduce.

### D-033: Code scanning without the Security tab

**Date:** 2026-10-28

**Decision:** The Security workflow asks GitHub whether code scanning is available. If it is, CodeQL and OSV-Scanner results go to the Security tab as usual. If not (a private repository without Code Security), `scripts/security-report.mjs` reimplements the Security tab's jobs with free features:

| Security tab feature | Replacement |
|---|---|
| Alerts matched across runs | GitHub's own fingerprint (`primaryLocationLineHash`), reimplemented, with a live self-check against the scanner's value |
| Alert list and history | One issue per finding, labeled `security`: opened, refreshed, closed when fixed, reopened if it returns (at most 20 new per run) |
| Pull request annotations | Inline `::error`/`::warning` annotations (GitHub shows 10 of each per step) and one sticky PR comment |
| "New in this PR" | Findings compared with open tracking issues; only new ones fail |
| Dismissals | Reviewed entries in `.github/security-accepted.json` or `osv-scanner.toml`, each with a reason, a name and an expiry date |
| Severity | GitHub's rules: `security-severity` bands, then the SARIF level |

CodeQL limits pull-request results to the code the pull request changes (diff-informed analysis, as on the Security tab), so the full default-branch scan can find things a pull request didn't; those open issues there.

On pull requests, new findings at medium or above fail. On the default branch, a finding fails the run once, when its issue is opened, and later runs pass while the issue tracks it. Invalid acceptances, or a scanner that produced no results, always fail.

**Why:** Code scanning needs a paid plan on private repositories, and without it the upload step fails every run while the findings go nowhere. The scans themselves are free; only the tracking was missing. Copying GitHub's rules (fingerprints, severity bands) means switching to the real Security tab later changes nothing about which findings match or how severe they are. Acceptances as reviewed files with expiry dates give a clearer audit trail than a dismiss button.

### D-034: three.js WebGPURenderer, driven directly (not react-three-fiber)

**Date:** 2026-10-28

**Decision:** The 3D views use three.js's `WebGPURenderer` from `three/webgpu`, which uses WebGPU where it works and switches to its WebGL2 backend automatically. Scenes are built and animated in plain TypeScript (`apps/web/src/three/`); a small React component hosts the canvas. This replaces react-three-fiber, named in D-002.

**Why:** `WebGPURenderer` gives D-005 (WebGPU first, WebGL2 fallback) with one scene description and node-based materials that compile to WGSL or GLSL as needed. Driving it directly keeps React out of the frame loop by construction, avoids react-three-fiber's WebGL-first defaults and about 40 KB of code, and keeps the camera, autopilot and coordinate math as pure functions that are tested without a GPU.

### D-035: Light mixing in the core, in linear light

**Date:** 2026-10-28

**Decision:** Light Lab's mix is computed by `chromatarium-core::mix_lights`: each light's displayable color in linear sRGB, times its intensity (0–4), summed. A mix brighter than a screen can show is reported as clipped and gamut-mapped for display.

**Why:** Light adds in linear light, not in hex values (half-intensity red is `#BC0000`, not `#800000`). Keeping the math in the core (D-011) means the CLI and any future tool give the same answer as the browser.

### D-036: Demo recorder on the device

**Date:** 2026-10-28

**Decision:** Demo mode records with the browser's `MediaRecorder`: either the 3D canvas (`captureStream`, no prompt) or the whole tab (`getDisplayMedia`, the browser asks first). The format is the first the browser supports from WebM VP9, WebM VP8 and MP4 (Safari). The file is offered as a download; nothing is uploaded. The demo screen opens in the demo layout through a temporary override, so the layout setting is never changed; it is applied on opening (switching layouts rebuilds the screen, which would interrupt a tour or a canvas recording) and cleared on leaving.

**Why:** It needs no server and no extra code, works in every supported browser, and repeats exactly because the tour comes from a seed (D-032).

### D-037: The 3D tools load on demand

**Date:** 2026-10-28

**Decision:** Dive, Shuffle, Homing and demo mode are lazy-loaded, so three.js arrives only when a 3D screen opens. `scripts/check-bundle-size.mjs` enforces three gzipped budgets: startup JavaScript 250 KB, the largest on-demand chunk 300 KB, and the WebAssembly engine 150 KB.

The engine is built with its own Cargo profile (`wasm-release`: `opt-level = "z"`, full LTO) and then shrunk with Binaryen's `wasm-opt -Oz`, which CI installs at a pinned version, verified by checksum.

**Why:** The Lobby, Picker and Settings start quickly on slow connections; the 3D chunk (about 210 KB gzipped) is paid for only by people who use 3D. The engine went over its budget by 0.5 KB when Light Lab's mixing arrived; tuning the build for size beats raising the limit.

### D-038: Portable server: tiny_http, the app embedded, local-only saves

**Date:** 2026-10-30

**Decision:** `apps/server` is a synchronous `tiny_http` server that gives each request its own thread (32 at most, then 503), with the built web app embedded by `include_dir` (source maps left out, gzip copies of text files added, and `index.html` marked with `<meta name="chromatarium-server">` so only pages from this server ask for a session). It listens on `127.0.0.1:4747` by default (then 4748–4756, then any free port, so the browser origin rarely changes), opens the browser with the system's own opener, and serves the real settings file at `/chromatarium.config.json`. On a network address, saving is off unless `--allow-remote-saves`: there the Host check can't tell a browser from a script that fakes the header, so anything that reaches the port could save. The Docker image sets the flag and its docs publish the port on `127.0.0.1`. Settings saves go to `PUT /api/config` and need: a loopback `Host` (or an `--allow-host` name), the per-run token from `GET /api/session` (32 random bytes, compared in constant time), a same-origin `Origin` (`http://` or `https://` plus the Host, for TLS reverse proxies) and `Sec-Fetch-Site` when present, and `Content-Type: application/json`. The body is size-limited, fully validated, then written to a temporary file and renamed into place, refusing symbolic links. That safe write (`chromatarium-config::file`) is shared with the CLI.

**Why:** A local app sees one user, so an async runtime (tokio, hyper, axum) would add hundreds of dependencies for nothing; tiny_http and include_dir are small, permissively licensed and audited by cargo-deny. The checks follow how browsers attack local servers: the Host check stops DNS rebinding, the token stops other sites (they can't read it without CORS), and the JSON type stops plain form posts. The system opener replaced the `webbrowser` crate, which pulled in Android and Apple bindings and a second copy of `syn`.

### D-039: Offline support with a hand-written service worker

**Date:** 2026-10-30

**Decision:** The build writes `sw.js` from `apps/web/pwa/service-worker.js`, filling in the list of files to store and a cache name hashed from their contents. It stores everything needed to start (not source maps, old `.woff` fonts or non-Latin font subsets, which are stored on first use). Pages and the settings file are fetched network-first; `/api/` is never stored; everything else is cache-first. A new version waits until every tab of the old one is closed. It registers only in built apps, in secure contexts, after the page loads. `manifest.webmanifest` and PNG icons (including a maskable one) make the app installable.

**Why:** About 100 lines do the job, against Workbox and a plugin with many dependencies; the behavior is easy to read and test. Waiting for tabs to close means a running page never loads a chunk from a different version.

### D-040: Docker image from scratch, with prebuilt static binaries

**Date:** 2026-10-30

**Decision:** `deploy/docker/Dockerfile` starts from `scratch` and copies a static Linux binary (musl) for the target platform, the default settings file and its schema. It runs as user 65532 with settings in the `/config` volume. The binaries are built before the image (by the release workflow for amd64 and arm64).

**Why:** A static binary needs no operating system, so the image is about 7 MB with nothing else to patch. Copying prebuilt binaries builds a multi-platform image in seconds without emulating ARM, and the same binaries are the ones in the release archives.

### D-041: Hosted deploys switch on by secrets; one header source

**Date:** 2026-10-30

**Decision:** `deploy.yml` runs after CI passes for a push to `main` in this repository (never for a pull request) or by hand, and publishes only the commit CI tested. Cloudflare Pages, Netlify and Vercel deploy only when their secrets exist; GitHub Pages only when the repository is public. The server's `headers.rs` is the reference for security headers; a test fails if the shared `_headers` (Cloudflare and Netlify), Vercel's `vercel.json` or the page's `<meta>` policy disagree. `_headers` never sets one header in two rules, since the two hosts combine overlaps differently. Cloudflare uses wrangler pinned by a lockfile in `deploy/tools/` (scanned and updated like the rest); Netlify and Vercel are deployed through their HTTP APIs by `scripts/deploy-host.mjs`, with no dependencies. The web build is set up by one composite action shared by CI, releases and deploys.

**Why:** Nothing fails or needs editing until a host is wanted, and Pages on a private repository needs a paid plan. One header source and one build setup mean every runtime is equally strict and built the same way. The Netlify and Vercel CLIs pull in about 1,000 and 400 packages, with dozens of open advisories between them, into jobs that hold deploy tokens; two API calls do the same job.

### D-042: Releases on version tags

**Date:** 2026-10-30

**Decision:** Pushing `vX.Y.Z` (which must match `Cargo.toml`) builds the web app once, then `chromatarium-server` for Linux x86_64 and ARM64 (static, musl), macOS Intel and Apple silicon, and Windows x86_64 (static C runtime). Each archive holds the program, the default settings file and schema, the license and the README. The Docker image goes to `ghcr.io/id10tmau5/chromatarium` (version tag, plus `latest` for non-pre-releases) and is smoke-tested after the push; only then is the GitHub release published, with SHA-256 checksums in `SHA256SUMS`. Only first-party actions and the Docker CLI are used for publishing.

**Why:** Static binaries run on any distribution or Windows install without extra runtimes. Checksums let people verify downloads. Keeping third-party actions out of the publishing jobs, which hold write tokens, shrinks the supply-chain risk.
