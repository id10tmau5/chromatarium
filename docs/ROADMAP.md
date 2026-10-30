<!--
  ==============================================================================
  Name:             ROADMAP.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Planned releases and what each one delivers, plus the
                    checkpoint plan and progress for v0.0.1.
  Requirements:     None
  Associated Files: ARCHITECTURE.md, DECISIONS.md, ../CHANGELOG.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# Roadmap

Plans change; [CHANGELOG.md](../CHANGELOG.md) is the record of what actually shipped. Versions use three parts (`MAJOR.MINOR.PATCH`).

## v0.0.1: Foundation

Built in five checkpoints. Each checkpoint is delivered as complete files plus a ZIP, then reviewed.

| # | Checkpoint | Contents | Status |
|---|---|---|---|
| 1 | Repository foundation | Folder framework, licenses, all docs, CI and security workflows, header and sign-off checks, minimal CLI | ✅ Done |
| 2 | Color core + CLI | Conversions, parsing, names, nearest ANSI, ΔE, gamut mapping, opposite and inverse, random, reports and export, settings model and schema, validation, property and fuzz tests; CLI `convert`, `name`, `swatch`, `opposite`, `inverse`, `random`, `config` | ✅ Done |
| 3 | Web shell | Core compiled to WebAssembly, Lobby, three layout shells and switcher, themes (light, dark, system, Chameleon), schema-driven settings editor with JSON review, 2D Picker (the accessible mode), output panel with copy and export (pulled forward), i18n, tutorial framework, browser and accessibility tests | ✅ Done |
| 4 | Dive and autopilot | Dive (Fly mode) and Light Lab, autopilot engine with Shuffle and Homing, demo mode and recorder, WebGPU renderer with WebGL2 fallback | ✅ Done |
| 5 | Runtimes and review | Portable binary, Docker image, GitHub Pages, Cloudflare, Netlify and Vercel configs, release workflow, full review pass | ✅ Done (v0.0.1) |

## Later releases

| Version | Theme | Highlights |
|---|---|---|
| 0.1.x | Mix | Dive's Slice, Breed and Paint Table modes; Mirror (opposite and inverse); Showroom material and lighting preview |
| 0.2.x | Palette | Loom palette builder with templates; Facade web page preview and export; terminal theme generator; palette exports (CSS, Tailwind, SCSS, JSON, GIMP, Adobe ASE, VS Code) |
| 0.3.x | Check | Gamut shells view; contrast checker (WCAG 2 and APCA); colorblind simulation; broadcast-safe (Rec. 709 legal range) and Kelvin color temperature; Testbench monitor tests including PLUGE and color bars |
| 0.4.x | Make | QRaft verified color QR codes; Glyph text and font preview with effects; Drift screensaver generator |
| 0.5.x | Sound and light | Chorus: compose music from colors, visualize uploaded audio, MIDI then ABC notation input, Sonify; smart-bulb sync (WLED, Home Assistant) via the local runtime |
| 0.6.x | Capture | AR eyedropper with gray-card correction; palette from image; Tilt to tune; system eyedropper |
| Later | Desktop and experimental | HDR preview via WebGPU; Tauri desktop build; native screensaver (`.scr`); afterimage mode; metamer explorer; color of the day |

## Always in progress

These grow with every release rather than landing once:

- Demo mode script and README recording
- Basic and advanced tutorials, with "what's new" tours tagged by version
- Accessibility coverage and axe-core checks
- Translations, once string extraction is in place
- Performance budget tracking
