// =============================================================================
// Name:             transform.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Mirror operations: the opposite color (hue flipped in
//                   OKLCH, lightness kept) and the inverse color (each sRGB
//                   channel flipped). Definitions from D-020.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: color.rs, oklab.rs, rgb.rs, report.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Opposite and inverse colors.
//!
//! * **Opposite** rotates the hue 180° in OKLCH and keeps lightness and
//!   chroma, so the result looks equally bright. Greys have no hue, so a
//!   grey's opposite is itself.
//! * **Inverse** replaces each sRGB channel with `255 - value`. This flips
//!   lightness too: a light color's inverse is dark.

use crate::color::Color;
use crate::oklab::Oklch;

/// Chroma below which a color counts as grey (no meaningful hue).
const ACHROMATIC_CHROMA: f64 = 1e-4;

/// The opposite color (see module docs), mapped into sRGB.
#[must_use]
pub fn opposite(color: Color) -> Color {
    let lch = color.to_oklch();
    if lch.c < ACHROMATIC_CHROMA {
        return color.to_srgb_gamut();
    }
    let flipped = Oklch {
        h: crate::math::normalize_degrees(lch.h + 180.0),
        ..lch
    };
    // Inputs are finite, so this cannot fail; fall back to the original
    // rather than panic if that ever changes.
    Color::from_oklch(flipped).map_or(color, Color::to_srgb_gamut)
}

/// The inverse color (see module docs).
#[must_use]
pub fn inverse(color: Color) -> Color {
    Color::from_srgb8(color.to_srgb8().inverted())
}

#[cfg(test)]
mod tests {
    use super::{inverse, opposite};
    use crate::color::Color;
    use crate::rgb::Srgb8;

    #[test]
    fn inverse_flips_channels() {
        let c = Color::from_srgb8(Srgb8::new(58, 127, 140));
        assert_eq!(inverse(c).to_srgb8(), Srgb8::new(197, 128, 115));
        assert_eq!(inverse(inverse(c)).to_srgb8(), c.to_srgb8());
    }

    #[test]
    fn opposite_keeps_lightness_and_flips_hue() {
        let c = Color::from_srgb8(Srgb8::new(58, 127, 140));
        let before = c.to_oklch();
        let after = opposite(c).to_oklch();
        assert!((before.l - after.l).abs() < 0.02, "{before:?} vs {after:?}");
        let hue_shift = (after.h - before.h).rem_euclid(360.0);
        assert!((hue_shift - 180.0).abs() < 3.0, "shift {hue_shift}");
    }

    #[test]
    fn greys_are_their_own_opposite() {
        let grey = Color::from_srgb8(Srgb8::new(128, 128, 128));
        assert_eq!(opposite(grey).to_srgb8(), grey.to_srgb8());
    }
}
