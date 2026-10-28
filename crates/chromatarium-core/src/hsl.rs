// =============================================================================
// Name:             hsl.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      HSL and HSV: the cylindrical versions of gamma-encoded
//                   sRGB that most design tools and CSS use. Not perceptual
//                   (that is OKLCH's job), but universally understood.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: color.rs, format.rs, parse.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! HSL (hue, saturation, lightness) and HSV (hue, saturation, value).

use crate::math::{Vec3, normalize_degrees};

/// A color in HSL. Hue in degrees (0–360); saturation and lightness 0–1.
#[derive(Clone, Copy, Debug, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct Hsl {
    /// Hue in degrees, 0–360.
    pub h: f64,
    /// Saturation, 0–1.
    pub s: f64,
    /// Lightness, 0–1.
    pub l: f64,
}

/// A color in HSV (also called HSB). Hue in degrees; saturation and value 0–1.
#[derive(Clone, Copy, Debug, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct Hsv {
    /// Hue in degrees, 0–360.
    pub h: f64,
    /// Saturation, 0–1.
    pub s: f64,
    /// Value (brightness), 0–1.
    pub v: f64,
}

/// Reusable helper shared by HSL and HSV: the hue angle of an RGB triple
/// plus its max, min and range. Grey (zero range) gets hue 0 by convention.
fn hue_and_extremes(rgb: Vec3) -> (f64, f64, f64, f64) {
    let [r, g, b] = rgb;
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let delta = max - min;
    if delta <= 0.0 {
        return (0.0, max, min, delta);
    }
    // Sector math from the standard HSL/HSV definition.
    let sector = if (max - r).abs() < f64::EPSILON {
        ((g - b) / delta).rem_euclid(6.0)
    } else if (max - g).abs() < f64::EPSILON {
        (b - r) / delta + 2.0
    } else {
        (r - g) / delta + 4.0
    };
    (normalize_degrees(sector * 60.0), max, min, delta)
}

/// Gamma-encoded sRGB (0–1, clamped) → HSL.
#[must_use]
pub(crate) fn srgb_to_hsl(rgb: Vec3) -> Hsl {
    let rgb = clamp3(rgb);
    let (h, max, min, delta) = hue_and_extremes(rgb);
    let l = f64::midpoint(max, min);
    let s = if delta <= 0.0 {
        0.0
    } else {
        delta / (1.0 - (2.0 * l - 1.0).abs())
    };
    Hsl {
        h,
        s: s.clamp(0.0, 1.0),
        l,
    }
}

/// Gamma-encoded sRGB (0–1, clamped) → HSV.
#[must_use]
pub(crate) fn srgb_to_hsv(rgb: Vec3) -> Hsv {
    let rgb = clamp3(rgb);
    let (h, max, _min, delta) = hue_and_extremes(rgb);
    let s = if max <= 0.0 { 0.0 } else { delta / max };
    Hsv { h, s, v: max }
}

/// HSL → gamma-encoded sRGB (0–1).
///
/// Uses the CSS Color 4 formula, which avoids the classic six-way branch.
#[must_use]
#[allow(
    clippy::many_single_char_names,
    reason = "h, s, l, k, a follow the CSS Color 4 formula"
)]
pub(crate) fn hsl_to_srgb(hsl: Hsl) -> Vec3 {
    let h = normalize_degrees(hsl.h);
    let s = hsl.s.clamp(0.0, 1.0);
    let l = hsl.l.clamp(0.0, 1.0);
    let channel = |n: f64| {
        let k = (n + h / 30.0) % 12.0;
        let a = s * l.min(1.0 - l);
        l - a * (k - 3.0).min(9.0 - k).clamp(-1.0, 1.0)
    };
    [channel(0.0), channel(8.0), channel(4.0)]
}

/// Clamps each channel into 0–1 (HSL/HSV are only defined inside sRGB).
fn clamp3(v: Vec3) -> Vec3 {
    [
        v[0].clamp(0.0, 1.0),
        v[1].clamp(0.0, 1.0),
        v[2].clamp(0.0, 1.0),
    ]
}

#[cfg(test)]
mod tests {
    use super::{Hsl, hsl_to_srgb, srgb_to_hsl, srgb_to_hsv};

    fn close(a: f64, b: f64) -> bool {
        (a - b).abs() < 1e-9
    }

    #[test]
    fn primaries() {
        let red = srgb_to_hsl([1.0, 0.0, 0.0]);
        assert!(close(red.h, 0.0) && close(red.s, 1.0) && close(red.l, 0.5));
        let blue = srgb_to_hsl([0.0, 0.0, 1.0]);
        assert!(close(blue.h, 240.0));
        let hsv = srgb_to_hsv([0.0, 1.0, 0.0]);
        assert!(close(hsv.h, 120.0) && close(hsv.s, 1.0) && close(hsv.v, 1.0));
    }

    #[test]
    fn grey_has_zero_saturation() {
        let g = srgb_to_hsl([0.5, 0.5, 0.5]);
        assert!(close(g.s, 0.0) && close(g.h, 0.0) && close(g.l, 0.5));
    }

    #[test]
    fn round_trip() {
        for rgb in [
            [0.2, 0.5, 0.9],
            [0.9, 0.1, 0.4],
            [0.3, 0.3, 0.3],
            [1.0, 1.0, 0.0],
        ] {
            let back = hsl_to_srgb(srgb_to_hsl(rgb));
            assert!(
                (0..3).all(|i| close(back[i], rgb[i])),
                "{rgb:?} -> {back:?}"
            );
        }
        let teal = hsl_to_srgb(Hsl {
            h: 180.0,
            s: 1.0,
            l: 0.25,
        });
        assert!(close(teal[0], 0.0) && close(teal[1], 0.5) && close(teal[2], 0.5));
    }
}
