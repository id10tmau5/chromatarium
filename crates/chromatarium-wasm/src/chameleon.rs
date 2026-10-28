// =============================================================================
// Name:             chameleon.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The Chameleon theme: builds a full set of interface
//                   colors from one chosen color, for light or dark mode,
//                   and adjusts each one until it meets its WCAG contrast
//                   target. No color choice can make the app unreadable.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: api.rs, ../../chromatarium-core/src/contrast.rs,
//                   ../../../apps/web/src/theme/apply.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Chameleon theme generation.
//!
//! Every token is built in OKLCH from the chosen color's hue, so the whole
//! interface is tinted by it. Then each text-bearing token is nudged in
//! lightness until it reaches its contrast target against the backgrounds
//! it is drawn on:
//!
//! | Token | Target | Against |
//! |---|---|---|
//! | `fg` (body text) | 7:1 (AAA) | `bg`, `surface` |
//! | `muted` (secondary text) | 4.5:1 (AA) | `bg`, `surface` |
//! | `accent` (links, focus, selection) | 4.5:1 (AA) | `bg`, `surface` |
//! | `line` (borders) | 1.4:1 | `bg` (decorative, not text) |
//! | `accentFg` (text on accent) | ≥ 4.5:1 | `accent` |

#![forbid(unsafe_code)]

use std::collections::BTreeMap;

use chromatarium_core::{Color, Oklch, contrast_ratio};
use serde::Serialize;

/// Lightness step used when nudging a token toward its contrast target.
const STEP: f64 = 0.01;
/// Upper bound on nudging steps (lightness only spans 0–1, so 100 steps of
/// 0.01 always reaches an extreme; the cap is a guard, not a limit).
const MAX_STEPS: u32 = 120;

/// A generated theme: CSS hex values by token name, plus the contrast each
/// text token actually achieved (shown in the settings screen and tested).
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChameleonTheme {
    /// Token name → `#RRGGBB`.
    pub tokens: BTreeMap<&'static str, String>,
    /// Token name → worst contrast ratio against its backgrounds.
    pub contrast: BTreeMap<&'static str, f64>,
}

/// Builds the theme for `seed` in dark or light mode.
pub fn build(seed: Color, dark: bool) -> ChameleonTheme {
    let base = seed.to_srgb_gamut().to_oklch();
    let hue = base.h;
    // Greys have no meaningful hue, so keep backgrounds fully neutral.
    let tint = (base.c * 0.25).min(0.03);

    let (bg_l, surface_l, raised_l, line_l, fg_l, muted_l) = if dark {
        (0.17, 0.21, 0.25, 0.34, 0.95, 0.76)
    } else {
        (0.97, 0.995, 0.94, 0.86, 0.22, 0.45)
    };
    let bg = lch(bg_l, tint, hue);
    let surface = lch(surface_l, tint * 0.8, hue);
    let surface2 = lch(raised_l, tint, hue);
    let backgrounds = [bg, surface];

    // Text gets lighter on dark themes and darker on light ones.
    let direction = if dark { 1.0 } else { -1.0 };
    let fg = reach(lch(fg_l, tint * 0.4, hue), &backgrounds, 7.0, direction);
    let muted = reach(lch(muted_l, tint * 0.8, hue), &backgrounds, 4.5, direction);
    let line = reach(lch(line_l, tint, hue), &[bg], 1.4, direction);
    let accent = reach(lch(base.l, base.c, hue), &backgrounds, 4.5, direction);
    let accent_fg = best_text_on(accent);

    let mut tokens = BTreeMap::new();
    let mut contrast = BTreeMap::new();
    for (name, color) in [
        ("bg", bg),
        ("surface", surface),
        ("surface2", surface2),
        ("line", line),
        ("fg", fg),
        ("muted", muted),
        ("accent", accent),
        ("accentFg", accent_fg),
    ] {
        tokens.insert(name, color.to_srgb8().hex_upper());
    }
    for (name, color) in [("fg", fg), ("muted", muted), ("accent", accent)] {
        contrast.insert(name, worst_contrast(color, &backgrounds));
    }
    contrast.insert("accentFg", contrast_ratio(accent_fg, accent));
    ChameleonTheme { tokens, contrast }
}

/// An in-gamut color from OKLCH values. Inputs are always finite here, so
/// the fallback (mid grey) only guards against a future mistake.
fn lch(l: f64, c: f64, h: f64) -> Color {
    Color::from_oklch(Oklch {
        l: l.clamp(0.0, 1.0),
        c,
        h,
    })
    .map_or_else(|_| grey(0.5), Color::to_srgb_gamut)
}

/// A neutral grey at an OKLCH lightness.
fn grey(l: f64) -> Color {
    Color::from_oklch(Oklch { l, c: 0.0, h: 0.0 })
        .unwrap_or_else(|_| Color::from_srgb8(chromatarium_core::Srgb8::new(128, 128, 128)))
}

/// Lowest contrast between `color` and any of `backgrounds`.
fn worst_contrast(color: Color, backgrounds: &[Color]) -> f64 {
    backgrounds
        .iter()
        .map(|bg| contrast_ratio(color, *bg))
        .fold(f64::INFINITY, f64::min)
}

/// Reusable: moves `color`'s lightness in `direction` (+1 lighter, −1
/// darker) until it has at least `target` contrast against every
/// background, keeping hue and as much chroma as the gamut allows. If the
/// end of the lightness range is reached first, the best value found is
/// returned (pure white or black always meets the targets used here).
fn reach(color: Color, backgrounds: &[Color], target: f64, direction: f64) -> Color {
    let start = color.to_oklch();
    let mut current = color;
    for step in 0..=MAX_STEPS {
        if worst_contrast(current, backgrounds) >= target {
            return current;
        }
        let l = start.l + direction * STEP * f64::from(step + 1);
        if !(0.0..=1.0).contains(&l) {
            break;
        }
        current = lch(l, start.c, start.h);
    }
    if direction > 0.0 {
        grey(1.0)
    } else {
        grey(0.0)
    }
}

/// Black or white text, whichever contrasts more with `background`. One of
/// the two always reaches at least 4.58:1, whatever the background.
fn best_text_on(background: Color) -> Color {
    let white = grey(1.0);
    let black = grey(0.0);
    if contrast_ratio(white, background) >= contrast_ratio(black, background) {
        white
    } else {
        black
    }
}

#[cfg(test)]
mod tests {
    use super::build;
    use chromatarium_core::{Color, Srgb8};

    /// Seeds that stress the generator: vivid, pale, dark, grey, pure primaries.
    fn seeds() -> Vec<Color> {
        [
            (58, 127, 140),
            (255, 255, 0),
            (255, 0, 0),
            (0, 0, 255),
            (250, 250, 250),
            (5, 5, 5),
            (128, 128, 128),
            (255, 182, 193),
            (0, 255, 0),
        ]
        .into_iter()
        .map(|(r, g, b)| Color::from_srgb8(Srgb8::new(r, g, b)))
        .collect()
    }

    #[test]
    fn every_seed_meets_every_target_in_both_modes() {
        for seed in seeds() {
            for dark in [true, false] {
                let theme = build(seed, dark);
                let get = |k: &str| theme.contrast.get(k).copied().unwrap_or(0.0);
                assert!(
                    get("fg") >= 7.0,
                    "fg {} for {:?} dark={dark}",
                    get("fg"),
                    seed.to_srgb8()
                );
                assert!(
                    get("muted") >= 4.5,
                    "muted {} for {:?} dark={dark}",
                    get("muted"),
                    seed.to_srgb8()
                );
                assert!(
                    get("accent") >= 4.5,
                    "accent {} for {:?} dark={dark}",
                    get("accent"),
                    seed.to_srgb8()
                );
                assert!(
                    get("accentFg") >= 4.5,
                    "accentFg {} for {:?}",
                    get("accentFg"),
                    seed.to_srgb8()
                );
                assert_eq!(theme.tokens.len(), 8);
                assert!(
                    theme
                        .tokens
                        .values()
                        .all(|v| v.len() == 7 && v.starts_with('#'))
                );
            }
        }
    }

    #[test]
    fn theme_is_tinted_by_the_seed() {
        let teal = build(Color::from_srgb8(Srgb8::new(0, 128, 128)), true);
        let red = build(Color::from_srgb8(Srgb8::new(200, 30, 30)), true);
        assert_ne!(
            teal.tokens["bg"], red.tokens["bg"],
            "different seeds give different backgrounds"
        );
    }
}
