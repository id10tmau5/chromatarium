// =============================================================================
// Name:             gamut.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Gamut mapping: finds the closest displayable sRGB color
//                   for a color a normal screen can't show. Implements the
//                   CSS Color Module Level 4 "binary search in OKLCH with
//                   clipping" algorithm.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: color.rs, oklab.rs, distance.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Gamut mapping into sRGB.
//!
//! Naive clipping (clamping each channel to 0–1) can shift hue badly, for
//! example turning a vivid P3 orange into a flat yellow. Instead, this keeps
//! lightness and hue fixed and lowers chroma until the color fits, accepting
//! a clipped result as soon as clipping would be imperceptible.
//!
//! Reference: <https://www.w3.org/TR/css-color-4/#binsearch>

use crate::color::{Color, in_unit_cube};
use crate::distance::delta_e_ok_raw;
use crate::oklab::{self, Oklch};
use crate::rgb;

/// "Just noticeable difference" in raw OKLab distance used by CSS Color 4.
const JND: f64 = 0.02;
/// Binary search stops when the chroma window is narrower than this.
const EPSILON: f64 = 0.0001;
/// Hard cap on iterations; the window halves each time, so 40 is far more
/// than needed and only guards against pathological float behavior.
const MAX_ITERATIONS: u32 = 40;

/// Maps a color into the sRGB gamut (see module docs).
#[must_use]
pub(crate) fn map_to_srgb(color: Color) -> Color {
    if color.in_srgb_gamut() {
        return color;
    }
    let origin = color.to_oklch();
    // Lightness at or beyond the ends means pure white or black.
    if origin.l >= 1.0 {
        return from_linear_or(color, [1.0, 1.0, 1.0]);
    }
    if origin.l <= 0.0 {
        return from_linear_or(color, [0.0, 0.0, 0.0]);
    }

    // If plain clipping is already imperceptible, use it.
    let clipped = clip(oklch_to_linear(origin));
    if delta_e_ok_raw(linear_to_oklch(clipped).to_oklab(), origin.to_oklab()) < JND {
        return from_linear_or(color, clipped);
    }

    binary_search_chroma(color, origin)
}

/// The CSS Color 4 chroma binary search, split out to keep each function small.
fn binary_search_chroma(color: Color, origin: Oklch) -> Color {
    let mut min = 0.0;
    let mut max = origin.c;
    let mut min_in_gamut = true;
    let mut current = origin;
    let mut clipped = clip(oklch_to_linear(origin));
    let mut iterations = 0;

    while max - min > EPSILON && iterations < MAX_ITERATIONS {
        iterations += 1;
        current.c = f64::midpoint(min, max);
        let candidate = oklch_to_linear(current);
        if min_in_gamut && in_unit_cube(candidate) {
            min = current.c;
            continue;
        }
        clipped = clip(candidate);
        let error = delta_e_ok_raw(linear_to_oklch(clipped).to_oklab(), current.to_oklab());
        if error < JND {
            if JND - error < EPSILON {
                break;
            }
            min_in_gamut = false;
            min = current.c;
        } else {
            max = current.c;
        }
    }
    from_linear_or(color, clipped)
}

/// OKLCH → linear sRGB (extended).
fn oklch_to_linear(lch: Oklch) -> [f64; 3] {
    oklab::oklab_to_linear_srgb(lch.to_oklab())
}

/// Linear sRGB → OKLCH.
fn linear_to_oklch(linear: [f64; 3]) -> Oklch {
    oklab::linear_srgb_to_oklab(linear).to_oklch()
}

/// Clips in gamma-encoded space (as CSS does), then returns linear values.
fn clip(linear: [f64; 3]) -> [f64; 3] {
    let encoded = rgb::encode3(linear);
    rgb::decode3([
        encoded[0].clamp(0.0, 1.0),
        encoded[1].clamp(0.0, 1.0),
        encoded[2].clamp(0.0, 1.0),
    ])
}

/// Builds a color from in-gamut linear values. Those values are always
/// finite here, but the original color is returned rather than panicking if
/// that ever stops being true.
fn from_linear_or(fallback: Color, linear: [f64; 3]) -> Color {
    Color::from_linear_srgb(linear).unwrap_or(fallback)
}

#[cfg(test)]
mod tests {
    use crate::color::Color;
    use crate::oklab::Oklch;
    use crate::rgb::Srgb8;

    #[test]
    fn in_gamut_colors_are_unchanged() {
        let c = Color::from_srgb8(Srgb8::new(58, 127, 140));
        assert_eq!(c.to_srgb_gamut(), c);
    }

    #[test]
    fn out_of_gamut_colors_land_inside_and_keep_hue() {
        // A very saturated OKLCH orange that sRGB cannot show.
        let wide = Color::from_oklch(Oklch {
            l: 0.7,
            c: 0.35,
            h: 50.0,
        })
        .expect("finite input");
        assert!(!wide.in_srgb_gamut());
        let mapped = wide.to_srgb_gamut();
        assert!(mapped.in_srgb_gamut());
        let before = wide.to_oklch();
        let after = mapped.to_oklch();
        assert!(
            (before.l - after.l).abs() < 0.03,
            "lightness drifted: {before:?} -> {after:?}"
        );
        // CSS Color 4 accepts a final clip within one JND (0.02 OKLab), which
        // at this chroma allows a few degrees of hue shift by design.
        assert!(
            (before.h - after.h).abs() < 8.0,
            "hue drifted: {before:?} -> {after:?}"
        );
        assert!(after.c < before.c);
    }

    #[test]
    fn lightness_extremes_become_white_and_black() {
        let bright = Color::from_oklch(Oklch {
            l: 1.2,
            c: 0.1,
            h: 0.0,
        })
        .expect("finite input");
        assert_eq!(bright.to_srgb8(), Srgb8::new(255, 255, 255));
        let dark = Color::from_oklch(Oklch {
            l: -0.1,
            c: 0.1,
            h: 0.0,
        })
        .expect("finite input");
        assert_eq!(dark.to_srgb8(), Srgb8::new(0, 0, 0));
    }
}
