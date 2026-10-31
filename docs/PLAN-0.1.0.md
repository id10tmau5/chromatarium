<!--
  ==============================================================================
  Name:             PLAN-0.1.0.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.1.0
  Description:      The plan for Chromatarium 0.1.0 ("Mix"): what each new
                    tool does, the engine work behind it, how the work is
                    split into checkpoints, the decisions it needs, what is
                    deliberately left out, and the open questions for the
                    maintainer. Approved before any code is written.
  Requirements:     None
  Associated Files: ROADMAP.md, DECISIONS.md, ARCHITECTURE.md, ../CHANGELOG.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# Plan: 0.1.0 "Mix"

**Status:** choices made (see [Decisions made](#decisions-made)); waiting for the plan's approval and merge. Nothing below is built yet.

0.1.0 adds five things, all about combining and comparing colors:

| Tool | Where | In one line |
|---|---|---|
| **Mirror** | New screen | A color, its opposite and its inverse side by side, with codes, contrast and ΔE |
| **Slice** | Dive mode (`#/dive?m=slice`) | Cut a plane through color space and pick from the cross-section |
| **Breed** | Dive mode (`#/dive?m=breed`) | Blends between two or three parent colors, with optional seeded "mutation" |
| **Paint Table** | Dive mode (`#/dive?m=paint`) | Mix colors like paint (subtractive), next to Light Lab's mixing of light |
| **Showroom** | New screen | A color on real materials, under real light sources |

The rules from 0.0.1 still hold: the color math lives in `chromatarium-core` so the web app and CLI give the same answers (D-011); every 3D view has a keyboard path and a non-3D equivalent (D-015); nothing loads from another site (D-031); the size budgets stay (D-037).

---

## 1. Mirror

**What you see:** three large swatches (the color, its opposite, its inverse), each with its codes, a copy button and "make current". Below them: the WCAG contrast ratio and ΔE (perceptual difference) between each pair, and a note when the opposite had to be gamut-mapped to stay displayable.

**Engine:** already there. `opposite` and `inverse` exist in the core (D-020) and the CLI. New: one engine call that returns all three reports plus the pairwise numbers, so the screen makes one round trip.

**Extras:** "Show in Dive" flies the camera to each in turn (the autopilot, D-012). Output panel export gets a "Mirror" report (text, Markdown, JSON).

**CLI:** `chromatarium mirror <color>` prints the same three-way report.

## 2. Slice (Dive mode)

**What you see:** a flat plane cutting through the 3D color space, coloured with the colors it passes through. Three cut types:

- **Lightness:** a horizontal plane at one L (a hue × chroma disc, like the Picker's plane but in 3D)
- **Hue:** a vertical half-plane at one hue (lightness × chroma, the classic "hue page" of a color atlas)
- **Chroma:** a cylinder at one chroma (lightness × hue, unrolled into a strip in the side panel)

Outside the displayable gamut the plane is dimmed or hatched, so you can see the gamut's edge. Drag or use the arrow keys to move the cut; click (or Enter on the focused cell) to pick a color.

**Accessibility:** the side panel shows the same slice as a 2D grid you can walk with the arrow keys, each cell announced by name and code, so the 3D view is never required.

**Engine:** a batched `gamut_slice(kind, value, resolution)` call returning colors plus an in-gamut mask, rendered as a texture on the plane (the same batching idea as `gamutCloud`).

## 3. Breed (Dive mode)

**What you see:** pick two parents (the current color plus one more) and get a row of children between them; add a third parent and the children fill a triangle. In 3D, the parents are marked and the children sit along the path or across the triangle, so you can see the route the blend takes through color space.

**Options:**

- **Blend space:** OKLab (default: even, natural steps), OKLCH (keeps chroma up, goes around the hue wheel the short way), or linear sRGB (how light physically adds, often muddy in the middle). Showing the same parents in each is the teaching moment.
- **Children:** 3 to 15.
- **Mutation:** 0 (pure blends, the default) up to a small random nudge per child, from a seed (D-032), so a "litter" can be reproduced from its link.

**Engine:** `breed(parents, space, count, mutation, seed)` in the core.

**CLI:** `chromatarium breed <a> <b> [<c>] --space oklab --count 7 [--mutation 0.1 --seed 42]`.

## 4. Paint Table (Dive mode)

**What you see:** a table of up to six paint "pots" (any color you type or pick), each with an amount slider. The mix appears on a swatch, next to what the same colors would make as *light* (Light Lab's answer), so the difference between mixing paint and mixing light is obvious. In 3D, the pots and the mix are marked in color space.

**Chosen: both models, switchable (option C).** Paint doesn't average: yellow and blue paint make green, while averaging their codes gives gray. Kubelka–Munk is the default ("Paint"); the simple model is offered as "Filters" (stacked colored glass), and the screen can show both results side by side with Light Lab's.

| Option | How it works | Yellow + blue | Cost |
|---|---|---|---|
| **A. Kubelka–Munk, spectral (recommended)** | Turn each color into a plausible reflectance spectrum (31 bands, 400–700 nm), mix the pigments' absorption-to-scattering ratios (K/S) by amount, turn the result back into a color | Green, as with real paint | A few KB of tables in the engine; well inside the WebAssembly budget |
| B. Simple subtractive | Multiply the colors' linear RGB (like stacking filters) | Dark, often near-black or muddy | Tiny, but looks wrong for paint |
| C. Both, switchable | A, with B offered as "filters" | Both | A plus a toggle |

The spectrum step uses a published, freely usable method (Smits 1999, a small set of basis spectra), checked against known pigment pairs in tests. If its results disappoint in practice, the fallback is fitted spectra per input color, decided in checkpoint 3 with examples. **Mixbox**, the well-known pigment-mixing library, is **not** an option: it is licensed CC BY-NC 4.0 (non-commercial only), which is incompatible with this project's licenses.

**Engine:** a new `spectral` module in the core (reflectance spectra, the CIE 1931 observer, standard illuminants, Kubelka–Munk mixing), plus `mix_paints(pots)`. Showroom reuses the same module.

**CLI:** `chromatarium mix --paint "<color>:2" "<color>:1"` (Kubelka–Munk) and `--filters` (the simple model), alongside the existing light mix (`--light`).

## 5. Showroom (new screen)

**What you see:** an object (sphere, cube, a draped cloth, a car-like curved panel) finished in the current color, with three choices:

- **Material:** matte, satin, gloss, metallic, fabric (with sheen), glass/liquid, **glow** (the object emits the color, with a soft bloom) and **neon** (a bright tube core with a colored halo). Per D-021, these are *render styles*: they change how the color looks, never its codes. Glow and neon are steady; animated flicker stays out of 0.1, and reduced-motion settings are respected throughout.
- **Light:** daylight (CIE D65), noon sun (D50), warm tungsten bulb (CIE A), cool-white fluorescent (CIE F2), warm LED and candlelight. The color under each light is **computed** with the spectral module and chromatic adaptation (how your eyes adjust to a light's tint), not just tinted, so the panel can say "under a tungsten bulb this reads as …" with real codes.
- **Background:** a neutral studio, or a light/dark wall.

**Accessibility:** a panel lists the color's appearance under every light, with codes and names, so nothing depends on seeing the 3D object.

**Rendering:** three.js physical materials (clearcoat, sheen, metalness, transmission, emission, with a bloom pass only for glow and neon) on the existing stage (D-034), with a procedurally generated studio environment, so there are no image files to download or allow in the CSP. Showroom is its own lazy chunk (D-037).

**CLI:** `chromatarium under <color> --light tungsten` (or `--light all`).

---

## Checkpoints

Same flow as 0.0.1: each checkpoint is a PR with complete files and a ZIP, CI green, your sign-off, then merge. A full review (your protocol) comes before the tag.

| # | Checkpoint | Contents |
|---|---|---|
| 1 | **Mirror** | Mirror screen, engine call, CLI `mirror`, export report, Lobby tile goes live, tutorial step |
| 2 | **Slice and Breed** | Both Dive modes, `gamut_slice` and `breed` in the core and engine, CLI `breed`, 2D grid alternative, shareable links, tutorial steps |
| 3 | **Spectral core and Paint Table** | `spectral` module (spectra, observer, illuminants, Kubelka–Munk, chromatic adaptation) with reference tests, Paint Table mode, CLI `mix --paint` and `under` |
| 4 | **Showroom** | Showroom screen, materials, light sources from the spectral module, studio environment, appearance panel, tutorial step |
| 5 | **Review and release** | Full review pass, fixes, docs, `v0.1.0` tag |

Mirror goes first because it's small and the math exists; Showroom goes last because it depends on the spectral module from checkpoint 3.

## Decisions to record

Added to `docs/DECISIONS.md` as each checkpoint lands (numbers continue from D-042):

- **Paint model** (Kubelka–Munk by default, simple subtractive as "Filters")
- **Spectral upsampling method** (Smits basis, and the test pigments that keep it honest)
- **Light sources and chromatic adaptation** (which CIE illuminants; CAT16 for adaptation)
- **What Breed means** (blend spaces, seeded mutation off by default)
- **How Slice is drawn** (texture on a plane, gamut-edge treatment, the 2D grid twin)
- **Showroom's render styles for 0.1** (six physical materials plus steady glow and neon)

## Budgets and checks

- WebAssembly engine: about 127 KB of the 150 KB budget is used, so about 23 KB is free; the spectral tables need a few KB.
- Each new 3D view is lazy-loaded; the largest on-demand chunk stays under 300 KB.
- Every new engine function gets property tests (never panics, always returns a displayable color), and the spectral module gets reference values from published data.
- Browser tests cover each new screen in all three engines, with axe accessibility scans in every layout and theme.
- File headers move to `Version: 0.1.0` as files change (D-014).

## Not in 0.1.0

- **Animated render styles** (plasma, neon flicker): later.
- **Loading custom pigments or measured spectra:** later; 0.1.0 works from the colors you type or pick.
- **Print and CMYK accuracy:** Paint Table is about how paints mix, not printing; print profiles are a separate feature.
- **Making the repository public:** still your call, after the remaining features.

## Decisions made

Answered by Rocky on 2026-10-30:

1. **Paint model:** both, switchable: Kubelka–Munk spectral by default ("Paint"), the simple subtractive model as "Filters".
2. **Showroom render styles:** the six physical materials plus glow and neon (steady; no animated styles in 0.1).
3. **Breed mutation:** included, seeded, off by default.
4. **CLI parity:** yes: `mirror`, `breed`, `mix --paint` / `--filters` and `under` ship alongside the screens.
