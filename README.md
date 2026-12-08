<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.1.0
  Description:      Front page of the Chromatarium repository: what it is,
                    what works today, how to run and build it, and where
                    everything else is documented.
  Requirements:     None
  Associated Files: CHANGELOG.md, CONTRIBUTING.md, SECURITY.md,
                    docs/ARCHITECTURE.md, docs/ROADMAP.md, docs/DECISIONS.md,
                    docs/STYLE-GUIDE.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# Chromatarium

**A planetarium for color.** Step inside a 3D color space, fly to the exact shade you're after, and walk away with every code you need: hex, RGB, HSL, OKLCH, ANSI, a name, and more.

Chromatarium is a suite of fast, private, accessible color tools that runs in any modern browser, as a single portable binary on your own machine, or in a container on your own server. Nothing is tracked, nothing leaves your device unless you say so, and every tool works with a keyboard and a screen reader.

> **Status: v0.0.1 released.** The color engine, the `chromatarium` CLI (Command-Line Interface), the web app with its 3D tools, the portable app, the Docker image and the hosting configs all work. See [What works today](#what-works-today) and the [roadmap](docs/ROADMAP.md).

---

## Contents

- [The tools](#the-tools)
- [What works today](#what-works-today)
- [Using the CLI](#using-the-cli)
- [Ways to run it](#ways-to-run-it)
- [Browser support](#browser-support)
- [Privacy](#privacy)
- [Accessibility](#accessibility)
- [Building from source](#building-from-source)
- [Repository layout](#repository-layout)
- [Scripts and compatibility](#scripts-and-compatibility)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)
- [Acknowledgements](#acknowledgements)

---

## The tools

Every tool shares one color engine, so a color picked in one tool means exactly the same thing in every other.

| Tool | What it does | Planned release |
|---|---|---|
| **Lobby** | Landing page and tool selector | 0.0.x |
| **Dive** | Fly through 3D color space; Slice, Breed, Light Lab and Paint modes | 0.0.x / 0.1.x |
| **Shuffle** | Random color, revealed by an animated fly-through | 0.0.x |
| **Homing** | Type any code or name and watch the camera fly to it | 0.0.x |
| **Lexicon** | Color name ↔ color, including generated descriptive names | 0.0.x |
| **Mirror** | Opposite (hue flipped) and inverse (RGB flipped) colors | 0.1.x |
| **Showroom** | Preview a color on real materials under different lighting | 0.1.x |
| **Loom** | Palette builder with templates or a blank slate | 0.2.x |
| **Facade** | Preview and export a sample web page styled with your palette | 0.2.x |
| **Testbench** | Monitor tests: dead pixels, banding, gamma, uniformity, PLUGE and color bars | 0.3.x |
| **QRaft** | Custom-colored QR codes that are verified to scan | 0.4.x |
| **Glyph** | Your text, your color, your font, with effects and animation | 0.4.x |
| **Drift** | Screensaver generator from your colors and effects | 0.4.x |
| **Chorus** | Turn colors into music, and music into color; smart-bulb sync | 0.5.x |

Across every tool:

- Copy any code with one click, or export everything as `.txt`, `.md` or `.json`
- Three switchable layouts: **Observatory** (default), **Studio** and **Glass**
- Light, dark, system and **Chameleon** (themed from your chosen color) appearance
- Guided tutorials (basic and advanced) that only show what's new after an update
- Undo/redo history and a keyboard shortcut cheat sheet
- A demo mode that records itself for videos like the one this README will open with

## What works today

| Area | Status in v0.0.1 |
|---|---|
| `chromatarium` CLI | ✅ `convert`, `name`, `swatch`, `opposite`, `inverse`, `random`, `config`; text, Markdown and JSON output; safe file export |
| Color engine (`chromatarium-core`) | ✅ Parsing of hex, `rgb()`, `hsl()`, `oklch()`, `oklab()`, `color(display-p3)`, ANSI and CSS names; every conversion; gamut mapping; ΔE OK and CIEDE2000; nearest ANSI and CSS name; descriptive names; opposite and inverse; seeded random colors |
| Settings (`chromatarium-config`) | ✅ Typed settings, validation, migration, JSON Schema and defaults file |
| Web app | ✅ Lobby; **Picker** (type any color, hue × chroma plane, OKLCH sliders, random, undo/redo, shareable links); **Dive** (fly through 3D color space) with **Light Lab** (mix colored lights); **Shuffle** and **Homing** (the autopilot flies to a random or typed color); **demo mode** with a video recorder; output panel with copy and `.txt`/`.md`/`.json` export; **Settings** form and JSON editor with change review; Observatory, Studio and Glass layouts switchable at any time; system, light, dark and Chameleon themes; tutorial; keyboard shortcuts. 3D uses WebGPU, or WebGL2 where WebGPU isn't available |
| Portable app (`chromatarium-server`) | ✅ One file with the web app built in; opens your browser; Settings saves straight to `chromatarium.config.json`, protected by a per-run token and local-only checks |
| Offline and install | ✅ Works without a network after one visit; installable as an app (PWA, Progressive Web App) |
| Docker | ✅ ~7 MB non-root image, settings in a volume; amd64 and arm64 |
| Hosting and releases | ✅ Cloudflare Pages, Netlify and Vercel header configs, GitHub Pages notes, automatic deploys when set up; tagged releases with binaries for Linux, macOS and Windows plus checksums |
| CI | Formatting, lints, tests on Linux/Windows/macOS, property-based tests, weekly fuzzing and an exhaustive 16.7-million-color round-trip test, dependency audits, license policy, header and DCO sign-off checks, CodeQL and OSV scans; for the web app, a real WebAssembly build, unit tests, a performance budget, and browser plus accessibility tests in Chromium, Firefox and WebKit |

Every code Chromatarium prints parses back to exactly the same color. This is checked for all 16.7 million 8-bit colors in every format.

## Using the CLI

Build it with `cargo build --release -p chromatarium-cli`; the binary is `target/release/chromatarium`. Colors can be written almost any way you'd type them:

| Form | Examples |
|---|---|
| Hex | `#3A7F8C`, `#3a7`, `3A7F8C` |
| CSS functions | `rgb(58, 127, 140)`, `hsl(190 41% 39%)`, `oklch(0.557 0.072 211.7)`, `oklab(...)`, `color(display-p3 0.3 0.5 0.54)` |
| ANSI | `ansi:30`, `\e[38;5;30m`, `\e[38;2;58;127;140m` |
| CSS names | `teal`, `RebeccaPurple`, `rebecca purple` |

| Command | What it does | Example |
|---|---|---|
| `convert` | Every code for a color: hex, RGB, HSL, HSV, OKLCH, OKLab, CIELAB, Display P3, CMYK, ANSI 256/16, escape codes, names, opposite and inverse | `chromatarium convert teal` |
| `name` | Nearest CSS name plus a descriptive name | `chromatarium name '#3A7F8C'` → `teal (ΔE 3.5)  Soft teal` |
| `swatch` | Colored blocks in the terminal | `chromatarium swatch teal coral --width 12` |
| `opposite` | Hue flipped, same lightness | `chromatarium opposite '#3A7F8C'` |
| `inverse` | Each RGB channel flipped | `chromatarium inverse '#3A7F8C'` |
| `random` | Random colors, repeatable with `--seed` | `chromatarium random --count 5 --seed 42` |
| `config` | Read, change and validate settings | `chromatarium config set ui.layout studio` |

Export a report with `--format text|md|json` (`txt` also works) and `--output FILE`. Existing files are never replaced unless you add `--force`:

```bash
chromatarium convert '#3A7F8C' --format md --output teal.md
chromatarium convert teal coral gold --format json > palette.json
printf 'teal\ncoral\n' | chromatarium name -      # one color per line from stdin
```

Terminal colors follow `--color auto|always|never` and honor the [`NO_COLOR`](https://no-color.org) convention. Exit codes: `0` success, `1` the command failed (for example an invalid color), `2` usage error.

Settings commands use `--file FILE`, then `$CHROMATARIUM_CONFIG`, then `./chromatarium.config.json`:

```bash
chromatarium config keys                  # every setting and its value
chromatarium config set demo.colorCount 8 # validated before anything is written
chromatarium config validate              # reports every problem at once
```

## Ways to run it

The same app ships five ways:

| Capability | GitHub Pages | Cloudflare | Netlify | Vercel | Portable binary | Docker |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Runs the full app | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Works offline after first load | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ ⁴ |
| Strict security headers (CSP and more) | Partial ¹ | ✓ | ✓ | ✓ | ✓ | ✓ |
| HTTPS only (HSTS) | ✓ (Pages) | ✓ | ✓ | ✓ | n/a ⁵ | n/a ⁵ |
| Multithreaded WASM (COOP/COEP headers) | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Save settings straight to the config file | Download ² | Download ² | Download ² | Download ² | ✓ | ✓ ³ |
| Smart-bulb sync on your LAN (0.5) | ✗ | ✗ | ✗ | ✗ | ✓ | ✓ |

1. GitHub Pages cannot send custom HTTP headers, so the CSP (Content Security Policy) is delivered by a `<meta>` tag, which covers less.
2. Browsers cannot write files on your disk, so the settings editor hands you the updated file to save.
3. Settings live in the `/config` volume.
4. When opened at `localhost`; browsers only allow offline support on HTTPS or this computer.
5. Plain HTTP on this computer; put a TLS reverse proxy in front for HTTPS.

**Portable app:** download the archive for your system from the [releases](https://github.com/id10tmau5/chromatarium/releases), unzip it, and run `chromatarium-server` (Windows: `chromatarium-server.exe`). Your browser opens the app; settings are kept in `chromatarium.config.json` beside the program. The binaries aren't code-signed yet, so macOS and Windows warn on first run; [apps/server/README.md](apps/server/README.md) shows how to get past that and lists the options.

**Docker:** `docker run -d -p 127.0.0.1:4747:4747 -v chromatarium-config:/config ghcr.io/id10tmau5/chromatarium:latest`, then open http://localhost:4747/. More in [deploy/docker/README.md](deploy/docker/README.md).

**Hosting:** see [deploy/README.md](deploy/README.md).

**Step by step for every environment** (Windows, macOS, Linux, Docker, Cloudflare Pages, Netlify, Vercel, GitHub Pages, from source), both while the repository is private and once it's public: [docs/RUNNING.md](docs/RUNNING.md).

## Browser support

The last two versions of each browser are supported. Some features depend on what the browser offers; when one is missing, Chromatarium falls back gracefully instead of breaking.

| Feature | Chrome / Edge | Firefox | Safari (macOS & iOS) |
|---|:-:|:-:|:-:|
| Core app (all tools) | ✓ | ✓ | ✓ |
| 3D rendering | WebGPU | WebGPU or WebGL2 ¹ | WebGPU or WebGL2 ¹ |
| Wide-gamut (Display P3) color | ✓ | ✓ | ✓ |
| HDR preview | ✓ ² | ✗ | Partial |
| Screen eyedropper | ✓ | ✗ | ✗ |
| Installed system fonts in Glyph | ✓ | ✗ | ✗ |
| Haptic feedback | Android only | Android only | ✗ |
| Tilt controls | ✓ | ✓ | ✓ after a permission tap |

1. Chromatarium uses WebGPU wherever the browser and GPU support it and otherwise falls back to WebGL2 automatically.
2. Requires an HDR-capable display; the toggle only appears when one is detected.

## Privacy

- **No tracking by default.** There is no analytics code in the default build. An optional, self-hostable telemetry adapter can be switched on by whoever hosts a copy; it respects Global Privacy Control and Do Not Track.
- **No storage by default.** Settings live in memory for the session unless you turn on "Remember settings."
- **No third-party requests by default.** Fonts are bundled. Loading Google Fonts in Glyph is opt-in.
- **Your files stay local.** Images, audio and MIDI you load are processed in your browser.

## Accessibility

Chromatarium targets **WCAG (Web Content Accessibility Guidelines) 2.2 level AA** for all interface chrome.

- Every result reachable through a 3D view is also reachable through the **accessible 2D mode** (sliders and text input), fully operable by keyboard.
- Screen readers hear the current color's name and codes through a live region.
- Animations respect the system "reduce motion" setting; the Glass layout respects "reduce transparency."
- Automated accessibility checks (axe-core) run in CI on every layout.

Some tools are visual by nature (flying through 3D space, the Light Lab). Where a tool can't be made fully accessible, its result is still available another way, and the docs say so plainly.

## Building from source

### Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Rust | 1.97.0 | Installed automatically by `rustup` from `rust-toolchain.toml` |
| Node.js | 22.12+ | `.nvmrc` pins major version 22 (web app) |
| pnpm | 10.16+ | Pinned in `package.json` via `packageManager` (web app) |
| wasm-bindgen-cli | 0.2.130 exactly | `cargo install wasm-bindgen-cli --version 0.2.130 --locked` (web app's engine) |
| Git | Any recent | |

### Build and test the Rust workspace

```bash
git clone https://github.com/id10tmau5/chromatarium.git
cd chromatarium

cargo build --workspace            # build everything
cargo test --workspace             # run all tests
cargo clippy --workspace --all-targets -- -D warnings   # lints, as CI runs them
cargo fmt --all --check            # formatting, as CI runs it

cargo run -p chromatarium-cli -- --help          # try the CLI
cargo run -p chromatarium-cli -- convert teal     # a full color report
```

### Build and run the web app

```bash
corepack enable && pnpm install --frozen-lockfile
pnpm build:wasm                              # compile the engine to WebAssembly
pnpm --filter @chromatarium/web dev          # http://localhost:5173

pnpm lint && pnpm typecheck && pnpm test     # checks, as CI runs them
pnpm build && pnpm check:bundle              # production build in apps/web/dist + size budget
```

`apps/web/dist` is a static site you can copy to any web server. More in [apps/web/README.md](apps/web/README.md).

### Build the portable app

```bash
pnpm build                                   # the web app first: it is built into the binary
cargo build --release -p chromatarium-server # target/release/chromatarium-server
```

### Deeper tests

```bash
# Every 8-bit color through every format and back (about 2 minutes)
cargo test --release -p chromatarium-core --test properties -- --ignored

# Coverage-guided fuzzing (needs nightly Rust and cargo-fuzz)
cd crates/chromatarium-core && cargo +nightly fuzz run parse_color
```

### Check file headers

```bash
bash scripts/check-headers.sh            # summary only
bash scripts/check-headers.sh --verbose  # list every file checked
```

## Repository layout

```text
chromatarium/
├── .github/            CI workflows, Dependabot, issue and PR templates
├── apps/
│   ├── server/         Portable app: local server with the web app built in (Rust)
│   └── web/            The web app (React + TypeScript)
├── assets/             Logos, icons and demo recordings for docs
├── config/             Default settings file and its JSON Schema (generated)
├── crates/
│   ├── chromatarium-core/   Color engine (MIT OR Apache-2.0)
│   ├── chromatarium-config/ Settings model and validation (AGPL-3.0)
│   ├── chromatarium-cli/    `chromatarium` terminal tool (AGPL-3.0)
│   └── chromatarium-wasm/   Engine compiled to WebAssembly for the web app (AGPL-3.0)
├── deploy/             Docker image, Cloudflare, Vercel and GitHub Pages configs
├── docs/               Architecture, roadmap, decisions, style guide
├── packages/           Shared TypeScript packages: engine wrapper (core-wasm), strings (i18n)
├── scripts/            Repo maintenance scripts (headers, sign-offs, bundle size)
├── Cargo.toml          Rust workspace
├── package.json        JavaScript workspace (pnpm)
└── README.md           You are here
```

Every folder has a `README.md` that explains what belongs in it.

## Scripts and compatibility

| Script | OS | Script type | Shell |
|---|---|---|---|
| `scripts/check-headers.sh` | Linux, macOS, Windows (WSL2 or Git Bash) | Bash | Bash 4+ |
| `scripts/check-dco.sh` | Linux, macOS, Windows (WSL2 or Git Bash) | Bash | Bash 4+ |
| `scripts/check-bundle-size.mjs` | Linux, macOS, Windows | Node.js ES module | Any (`node` 22+) |
| `scripts/security-report.mjs` | Linux, macOS, Windows | Node.js ES module | Any (`node` 22+) |
| `packages/core-wasm/scripts/build.mjs` | Linux, macOS, Windows | Node.js ES module | Any (`node` 22+) |

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first: it covers setup, the file header standard, commenting expectations, tests, and the DCO (Developer Certificate of Origin) sign-off every commit needs (`git commit -s`).

Project conduct is covered in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Security

Please **do not** open a public issue for a vulnerability. Use GitHub's private reporting instead; see [SECURITY.md](SECURITY.md).

## License

Chromatarium uses a split license so the color math is easy to reuse while the apps stay open:

| Part | License |
|---|---|
| `crates/chromatarium-core` | MIT OR Apache-2.0 ([LICENSE-MIT](crates/chromatarium-core/LICENSE-MIT), [LICENSE-APACHE](crates/chromatarium-core/LICENSE-APACHE)) |
| Everything else (apps, CLI, settings, server, docs, scripts) | AGPL-3.0-or-later ([LICENSE](LICENSE)) |

Every source file states its license on an `SPDX-License-Identifier` line, and CI checks that each file's license matches the folder it lives in. The reasoning is recorded in [docs/DECISIONS.md](docs/DECISIONS.md) (D-003).

## Acknowledgements

- [OKLab and OKLCH](https://bottosson.github.io/posts/oklab/) by Björn Ottosson, the perceptual color space at the heart of Chromatarium
- The xterm project, whose 256-color palette defines the ANSI matches
- Everyone building the FOSS tools this project stands on: Rust, React, three.js, Vite, pnpm and many more

---

Made by Rocky Cooper (id10tmau5).
