<!--
  ==============================================================================
  Name:             ARCHITECTURE.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      How Chromatarium is put together: layers, crates and
                    packages, data flow, the license boundary, runtimes,
                    configuration, security model and performance budget.
  Requirements:     A Markdown viewer with Mermaid support (GitHub has it)
  Associated Files: DECISIONS.md, ROADMAP.md, STYLE-GUIDE.md, ../README.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# Architecture

This document describes how Chromatarium fits together. Decisions behind each part are recorded in [DECISIONS.md](DECISIONS.md); planned timing is in [ROADMAP.md](ROADMAP.md). Sections marked **(planned)** describe the target design for later checkpoints.

## Contents

1. [The big picture](#the-big-picture)
2. [Crates and packages](#crates-and-packages)
3. [The license boundary](#the-license-boundary)
4. [Shared foundations](#shared-foundations)
5. [Rendering](#rendering)
6. [Runtimes](#runtimes)
7. [Configuration](#configuration)
8. [Security model](#security-model)
9. [Telemetry](#telemetry)
10. [Internationalization](#internationalization)
11. [Performance budget](#performance-budget)
12. [Testing strategy](#testing-strategy)

## The big picture

One Rust color engine sits at the bottom. Everything else is a different way of reaching it.

```mermaid
flowchart TB
    subgraph core["chromatarium-core (Rust, MIT OR Apache-2.0)"]
        math["Conversions · names · ΔE · gamut · ANSI"]
    end
    core --> wasm["WASM bindings<br/>(packages/core-wasm)"]
    core --> cli["chromatarium CLI<br/>(crates/chromatarium-cli)"]
    core --> server["Local server<br/>(apps/server)"]
    wasm --> web["Web app<br/>(apps/web: React + TypeScript)"]
    server -->|serves| web
    web --> shells["Layout shells<br/>Observatory · Studio · Glass"]
    web --> tools["Tools<br/>Lobby · Dive · Homing · Loom · QRaft …"]
```

## Crates and packages

| Path | Language | License | Purpose | Arrives |
|---|---|---|---|---|
| `crates/chromatarium-core` | Rust | MIT OR Apache-2.0 | Pure color math; no I/O, no `unsafe`, no required dependencies | ✅ Checkpoint 2 |
| `crates/chromatarium-config` | Rust | AGPL-3.0-or-later | Settings model, validation, migration, dotted-key editing, JSON Schema | ✅ Checkpoint 2 |
| `crates/chromatarium-cli` | Rust | AGPL-3.0-or-later | `chromatarium` terminal command | ✅ Checkpoint 2 |
| `crates/chromatarium-wasm` | Rust → WASM | AGPL-3.0-or-later | Core and settings validator compiled for the browser, behind a JSON-envelope API (D-028); batched color-space sampling and light mixing for the 3D tools | ✅ Checkpoints 3–4 |
| `packages/core-wasm` | TypeScript | AGPL-3.0-or-later | Typed wrapper around the generated module; test-only stub engine (D-029) | ✅ Checkpoint 3 |
| `packages/i18n` | TypeScript | AGPL-3.0-or-later | UI strings and the lookup function | ✅ Checkpoint 3 |
| `apps/web` | TypeScript (React, three.js) | AGPL-3.0-or-later | The Chromatarium web app | ✅ Checkpoints 3–4 |
| `packages/ui` | TypeScript | AGPL-3.0-or-later | Shared components, split out of `apps/web` once a second app needs them | Deferred |
| `apps/server` | Rust | AGPL-3.0-or-later | Portable binary that embeds and serves the web app and saves settings to the config file (D-038) | ✅ Checkpoint 5 |

**Rule:** when a crate or package is added, add it to this table and to the workspace manifest in the same pull request.

### Why the core is separate from the CLI

The core is a library with no opinions about how it is used. The CLI, server and web app each add their own input and output. This also lets anyone (including future us) build another frontend, such as an egui or Leptos app, on the same engine without forking it. See D-004.

## The license boundary

```mermaid
flowchart LR
    permissive["Permissive crates<br/>(MIT, Apache-2.0, BSD …)"] --> core["chromatarium-core<br/>MIT OR Apache-2.0"]
    core --> apps["Apps, CLI, server<br/>AGPL-3.0-or-later"]
    permissive --> apps
    apps -. "never" .-> core
```

- Code flows one way: from the core into the apps, never back.
- `deny.toml` only allows permissively licensed dependencies, so copyleft code cannot enter the core through a dependency.
- `scripts/check-headers.sh` fails CI if a file's `SPDX-License-Identifier` does not match its zone.

### Inside the core

```mermaid
flowchart LR
    text["Text input"] --> parse["parse"]
    parse --> color["Color<br/>(extended linear sRGB)"]
    color --> spaces["oklab · xyz · hsl · rgb"]
    color --> gamut["gamut mapping"]
    color --> analysis["distance · names · ansi · transform"]
    spaces --> format["format"]
    gamut --> format
    analysis --> report["ColorReport<br/>.txt · .md · JSON"]
    format --> report
```

- **One canonical value.** A `Color` stores extended linear sRGB. Channels can leave 0–1 for wide-gamut colors, so nothing is lost until an 8-bit code is needed, and that step gamut-maps (CSS Color 4 algorithm) instead of clipping.
- **Round-trip guarantee.** Every string the formatter prints parses back to the same 8-bit color. Precision was chosen by testing all 16.7 million colors (see D-022), and an ignored test re-checks it weekly.
- **ANSI matching** searches the fixed entries 16–255 for the 256-color result, because terminal themes redefine 0–15 (D-023).

## Shared foundations

These are built once in v0.0.1. Every later tool plugs into them instead of rebuilding them.

### App shell (checkpoint 3)

Routing between tools, the Lobby, settings, theme, tutorial hooks, undo/redo history and the keyboard shortcut registry, all in `apps/web/src`.

```text
main.tsx ── loads engine (virtual:engine-loader → load-wasm.ts | load-stub.ts)
   │        loads chromatarium.config.json, saved settings, a shared-link color
   ▼
services.tsx ── engine + color store + settings store + UI store (React context)
   ▼
App.tsx ── route (#/…) → view ── layout shell (Observatory | Studio | Glass)
            shortcuts · tour · shortcuts dialog · live region · wipe
```

- **Engine choice** is made at build time: Vite aliases `virtual:engine-loader` to the real WebAssembly loader, or to the stub only with `--mode stub`. Only one loader is ever in a bundle.
- **Routing:** the URL hash (`#/`, `#/picker?c=3A7F8C`, `#/settings`), so any static host works from any subfolder (D-030).
- **State:** three small stores read with `useSyncExternalStore`. The color store keeps 100 undo steps and merges continuous slider or plane moves made within 700 ms into one step.
- **Settings layers:** built-in defaults < `chromatarium.config.json` < saved in this browser < this visit. Every change is validated by the engine before it applies; saving happens only when `privacy.rememberSettings` is on.
- **Appearance** is written as data attributes on `<html>` (`data-layout`, `data-theme`, `data-reduce-motion`, `data-low-power`); Chameleon colors are CSS variables. CSS does the rest.
- **Tutorial:** steps carry the version that introduced them, so after an update only new steps appear. Progress for this visit is kept in memory; the "last version seen" is a setting, so it persists only when settings are remembered.

### Layout shells (checkpoint 3)

One set of components, three arrangements. Switching layouts re-slots the same components; nothing is built three times.

| Shell | Character | Default for |
|---|---|---|
| Observatory | Dark stage, quiet chrome, one side panel | Everyday use |
| Studio | Dense panels, faders, status bar | Opt-in |
| Glass | Full-bleed 3D, translucent floating panels | Demo mode, Drift |

- Setting: `ui.layout`, plus a three-button layout switcher in the same corner of every shell and a keyboard shortcut to cycle.
- Glass automatically raises panel opacity when text contrast would drop below WCAG AA, honors "reduce transparency," and turns solid in low-power mode.
- Studio collapses its side panels into a bottom drawer on narrow screens.

### Autopilot engine (checkpoint 4)

A single engine (`apps/web/src/autopilot/flight.ts`) that flies the camera to a target color. A flight eases the camera's pivot to the target while the camera pulls back and swings around mid-way, so the trip reads as a journey; its length grows with the distance (0.9–3.2 s). Time is passed in, so flights are pure functions and fully unit-tested. It powers four features:

| Feature | Where the target comes from |
|---|---|
| Shuffle | A random in-gamut color |
| Homing | A code or name the user typed |
| Demo mode | A seeded script of colors and settings, so recordings are repeatable |
| Tutorials | Scripted steps with annotations |

A global "skip the animation" setting jumps straight to the result. It turns on automatically when the OS asks for reduced motion. Tutorials don't fly the camera yet; that arrives with the scripted tours.

### Output panel (checkpoint 3, pulled forward)

Shows every code (hex, RGB, HSL, OKLCH, ANSI 16/256, truecolor escape), the nearest named color with its distance, and a generated descriptive name. Copy per code or copy all; export as `.txt`, `.md` or `.json`.

### Accessible 2D mode (checkpoint 3)

The Picker: a text input, a hue × chroma plane and OKLCH sliders with exact number boxes that can reach every color the 3D views can, fully keyboard operable, announcing changes through an ARIA live region.

## Rendering

- **WebGPU first, WebGL2 fallback.** three.js's `WebGPURenderer` tries WebGPU and switches to its WebGL2 backend without user action; both share one scene description (D-034). Each 3D view says which it is using, and a browser with neither gets a plain message pointing to the Picker.
- **Draw on demand.** A frame is drawn only after something changes (camera, scene, theme, size) or while the autopilot flies, so a still 3D view uses no CPU or battery.
- **React stays out of the frame loop.** The `Stage` class (`apps/web/src/three/stage.ts`) owns the renderer, camera rig, autopilot and input; React hosts the canvas and hears about camera moves through a throttled subscription, so flying at 60 fps never re-renders React.
- **One camera rig for every 3D view.** The camera orbits a pivot (the reticle). Dragging turns it, the wheel zooms, and with the view focused W A S D, E/Q and the arrow keys fly and turn (`rig.ts`, pure and tested).
- **Color-space layout.** OKLab with lightness as height and a/b as the floor (`space.ts`). The sRGB solid is drawn as about 17,600 instanced dots (4,096 in low-power mode) from one batched engine call.
- **Shaders** (WGSL for WebGPU, GLSL for WebGL2) handle materials and effects such as glow, plasma and liquid.
- **Batch across the WASM boundary.** Calls between TypeScript and Rust are batched: `gamutCloud(steps)` returns the whole color space as one `Float32Array` of `[L, a, b, r, g, b]` per point, because many tiny calls cost more than the math.
- **Loaded on demand.** The 3D tools and three.js are a separate chunk, fetched the first time a 3D screen opens (D-037).

## Runtimes

The same static build runs everywhere. Only the wrapper differs.

| Runtime | How it serves the app | Extra powers |
|---|---|---|
| GitHub Pages | Static hosting | None (no custom headers; `<meta>` CSP only) |
| Cloudflare | Static assets with `_headers` (shared with Netlify) | Security headers, COOP/COEP, HSTS |
| Netlify | Static assets with the same `_headers` | Security headers, COOP/COEP, HSTS |
| Vercel | Static output with `vercel.json` | Security headers, COOP/COEP, HSTS |
| Portable binary | Rust server with the app embedded, on `127.0.0.1` (D-038) | Security headers, COOP/COEP; writes the config file; LAN relay for smart bulbs (0.5) |
| Docker | The portable server in a `scratch` image, non-root (D-040) | Same as the binary, with the config in a volume |

Every runtime also gets offline support and installability from the service worker and manifest in the build (D-039). Hosted deploys switch themselves on from repository secrets (D-041); tagged releases build everything else (D-042).

```mermaid
sequenceDiagram
    participant Page as Settings page
    participant Server as chromatarium-server (127.0.0.1)
    participant File as chromatarium.config.json
    Page->>Server: GET /api/session (Host checked)
    Server-->>Page: token, file path, writable
    Page->>Server: PUT /api/config + token (Host, Origin, Sec-Fetch-Site, type checked)
    Server->>Server: size limit, full validation
    Server->>File: write temp file, rename into place
    Server-->>Page: saved
    Page->>Server: GET /chromatarium.config.json
    Note over Page: the file becomes the config layer
```

Opening `index.html` straight from disk (`file://`) is not supported: browsers block WASM loading, the camera and offline caching there. The portable binary exists to make "double-click and go" work properly.

## Configuration

The settings model, validation and CLI commands arrived in checkpoint 2, the web settings editor in checkpoint 3, and saving straight to the file (portable app and Docker) in checkpoint 5.

Settings are defined once, as Rust types in `crates/chromatarium-config/src/settings.rs`. From those types come `config/chromatarium.schema.json` (JSON Schema) and `config/chromatarium.config.json` (every default). The web settings screen is generated from the schema. Tests fail if either file falls out of date, so the code, files and editor cannot drift apart.

Settings files may be **partial**: a file holding only `{ "ui": { "layout": "studio" } }` is valid, and everything else uses its default. Edits made with `chromatarium config set` keep files minimal in the same way.

Loading runs one pipeline everywhere:

```text
size limit (64 KiB) → JSON syntax → forbidden keys → schema version + migration
→ typed parse (unknown keys and wrong types rejected) → rules → Settings
```

Each value comes from the highest layer that sets it:

```text
built-in defaults  <  config file  <  saved settings (opt-in)  <  this session
```

- The settings editor shows where each value came from and offers per-setting reset and reset-all.
- Changes show a diff before they apply.
- The config file carries a schema version; older files are migrated forward instead of rejected.
- Validation rejects oversized files, wrong types, out-of-range values and prototype-pollution keys (`__proto__`, `constructor`, `prototype`), with messages that explain the fix.
- Saving: hosted runtimes download the updated file; the portable binary and Docker write it through a local-only endpoint guarded by a per-run token (see the diagram under [Runtimes](#runtimes)). After a save, the file becomes the config layer and the session and saved changes it now holds are cleared.
- The CLI offers the same operations: `chromatarium config path | show | keys | get | set | unset | reset | validate | init | schema`.

## Security model

- **No network by default.** The app makes no third-party requests, and the CSP only allows what is needed. **(planned)** Opt-in features that reach out (such as Google Fonts) will each widen the policy only when turned on.
- **Content Security Policy** (D-031) on built pages: `default-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self'`, `manifest-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`. No inline scripts; assets are never inlined as `data:` URIs. Hosts that send headers repeat it with `frame-ancestors 'none'`; a test keeps the server, Cloudflare, Vercel and page policies identical.
- **Untrusted input** (typed colors, shared links, settings files, saved data) is validated by the engine or a strict pattern before use. Settings keys refuse `__proto__`, `constructor` and `prototype`. ESLint bans `innerHTML`, `dangerouslySetInnerHTML`, `document.write` and `eval`.
- **Hosted copies cannot reach your LAN.** Browsers block a hosted HTTPS page from calling plain-HTTP devices on a local network. Smart-bulb sync therefore runs through the portable binary or Docker, which relay to the device.
- **Local server** (D-038): binds to `127.0.0.1` by default; answers only to loopback host names (DNS-rebinding protection); saves need the per-run token, a same-origin page and a JSON body, are off on a network address unless `--allow-remote-saves` (which the Docker image sets), are size-limited and validated, and are written atomically without following symbolic links. Each request runs on its own thread (32 at most), so a slow client can't stall the rest.
- **(planned) Uploads** (images, audio, MIDI) are size- and type-checked, then decoded in a Web Worker so a malformed file cannot freeze the UI.
- Details of the supply-chain and CI hardening are in [SECURITY.md](../SECURITY.md).

## Telemetry

**(planned)** The app talks to a `TelemetrySink` interface. The default implementation does nothing, and no analytics code is bundled. Adapters for self-hosted Umami or Plausible are compiled in only when a build flag selects them, still require a runtime opt-in, and honor Global Privacy Control and Do Not Track.

## Internationalization

Every user-facing string lives in `packages/i18n` and is looked up by key with `t('key', { placeholder })`; the key type is checked by TypeScript. v0.0.1 ships English only, but no string is hard-coded in a component, so translations can be added without touching UI code.

## Performance budget

Targets. The first two are enforced in CI by `scripts/check-bundle-size.mjs` from checkpoint 3 onward:

| Metric | Target |
|---|---|
| Initial JavaScript (gzip, before the 3D chunk loads) | ≤ 250 KB |
| Core WASM module (gzip) | ≤ 150 KB |
| Time to interactive on a mid-range phone | < 2.5 s |
| Dive frame rate on a mid-range phone | 60 fps |
| Memory use during Dive | < 200 MB |

A **low-power mode** halves particle counts, disables blur and bloom, and caps the frame rate at 30 fps. It can also switch on automatically in browsers that expose battery-saver state; everywhere else it is a setting.

## Testing strategy

| Layer | Tool | What it covers |
|---|---|---|
| Rust units | `cargo test` | Every conversion, parser and edge case |
| Rust properties | proptest | Parser never panics; every format round-trips; gamut mapping lands in gamut; distances are symmetric |
| Exhaustive | `cargo test -- --ignored` | All 16.7 million 8-bit colors through every CSS format (weekly) |
| Rust fuzzing | `cargo-fuzz` | Color parser and settings loader under coverage-guided fuzzing (weekly) |
| CLI end-to-end | `cargo test` (runs the real binary) | Every command, exit code, export safety and the settings workflow |
| Cross-language contract | Rust test + Vitest | Real engine replies captured to `envelopes.json`; the TypeScript wrapper is tested against them |
| TypeScript units | Vitest (jsdom, stub engine) | Components, state, settings layers, routing, shortcuts, tutorial logic, schema form |
| End-to-end | Playwright | The built app (real engine in CI) in Chromium, Firefox and WebKit, including the 3D tools; a browser that can't draw 3D skips those flows and is checked on its fallback instead |
| 3D logic | Vitest | Coordinates, camera rig, autopilot flights, demo runner and recorder choices are pure functions; 3D components are tested with a fake stage |
| Accessibility | axe-core | Automated WCAG checks on every screen and layout |
| Visual | Playwright screenshots | A screenshot of every screen × layout × scheme in each CI run's artifacts, for review (not yet compared automatically) |
