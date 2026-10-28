// =============================================================================
// Name:             oklab.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      OKLab and OKLCH: the perceptual color spaces used for
//                   navigation, distances, palettes and gamut mapping
//                   (D-011). Matrices are Björn Ottosson's published values.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: math.rs, color.rs, gamut.rs, distance.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! OKLab (lightness plus two color axes) and OKLCH (the same space in polar
//! form: lightness, chroma, hue).
//!
//! Reference: <https://bottosson.github.io/posts/oklab/>

#![allow(
    clippy::unreadable_literal,
    reason = "published reference constants are kept digit-for-digit so they can be compared with the source"
)]

use crate::math::{Mat3, Vec3, mul3, normalize_degrees};

/// Linear sRGB → LMS cone response (Ottosson's M1, pre-combined with sRGB → XYZ).
const LINEAR_SRGB_TO_LMS: Mat3 = [
    [0.4122214708, 0.5363325363, 0.0514459929],
    [0.2119034982, 0.6806995451, 0.1073969566],
    [0.0883024619, 0.2817188376, 0.6299787005],
];

/// Cube-rooted LMS → OKLab (Ottosson's M2).
const LMS_TO_OKLAB: Mat3 = [
    [0.2104542553, 0.7936177850, -0.0040720468],
    [1.9779984951, -2.4285922050, 0.4505937099],
    [0.0259040371, 0.7827717662, -0.8086757660],
];

/// OKLab → cube-rooted LMS (inverse of M2).
const OKLAB_TO_LMS: Mat3 = [
    [1.0, 0.3963377774, 0.2158037573],
    [1.0, -0.1055613458, -0.0638541728],
    [1.0, -0.0894841775, -1.2914855480],
];

/// LMS → linear sRGB (inverse of M1 combined with XYZ → sRGB).
const LMS_TO_LINEAR_SRGB: Mat3 = [
    [4.0767416621, -3.3077115913, 0.2309699292],
    [-1.2684380046, 2.6097574011, -0.3413193965],
    [-0.0041960863, -0.7034186147, 1.7076147010],
];

/// A color in OKLab.
///
/// * `l`: perceived lightness, 0 (black) to 1 (white)
/// * `a`: green (negative) to red (positive), roughly -0.4 to 0.4
/// * `b`: blue (negative) to yellow (positive), roughly -0.4 to 0.4
#[derive(Clone, Copy, Debug, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct Oklab {
    /// Lightness, 0–1.
    pub l: f64,
    /// Green–red axis.
    pub a: f64,
    /// Blue–yellow axis.
    pub b: f64,
}

/// A color in OKLCH (OKLab in polar coordinates).
///
/// * `l`: lightness, 0–1
/// * `c`: chroma (colorfulness), 0 for greys, about 0.37 at most for sRGB
/// * `h`: hue angle in degrees, 0–360 (meaningless when `c` is ~0)
#[derive(Clone, Copy, Debug, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct Oklch {
    /// Lightness, 0–1.
    pub l: f64,
    /// Chroma, 0 and up.
    pub c: f64,
    /// Hue in degrees, 0–360.
    pub h: f64,
}

/// Converts linear sRGB (extended range allowed) to OKLab.
#[must_use]
pub(crate) fn linear_srgb_to_oklab(rgb: Vec3) -> Oklab {
    let lms = mul3(&LINEAR_SRGB_TO_LMS, rgb);
    // cbrt (not powf(1/3)) handles negative values from wide-gamut colors.
    let lms_root = [lms[0].cbrt(), lms[1].cbrt(), lms[2].cbrt()];
    let [l, a, b] = mul3(&LMS_TO_OKLAB, lms_root);
    Oklab { l, a, b }
}

/// Converts OKLab to linear sRGB (may fall outside 0–1 for wide-gamut colors).
#[must_use]
pub(crate) fn oklab_to_linear_srgb(lab: Oklab) -> Vec3 {
    let root = mul3(&OKLAB_TO_LMS, [lab.l, lab.a, lab.b]);
    let lms = [root[0].powi(3), root[1].powi(3), root[2].powi(3)];
    mul3(&LMS_TO_LINEAR_SRGB, lms)
}

impl Oklab {
    /// Converts to polar form. Hue is normalized into 0–360.
    #[must_use]
    pub fn to_oklch(self) -> Oklch {
        let c = self.a.hypot(self.b);
        let h = normalize_degrees(self.b.atan2(self.a).to_degrees());
        Oklch { l: self.l, c, h }
    }
}

impl Oklch {
    /// Converts back to OKLab (rectangular form).
    #[must_use]
    pub fn to_oklab(self) -> Oklab {
        let (sin, cos) = self.h.to_radians().sin_cos();
        Oklab {
            l: self.l,
            a: self.c * cos,
            b: self.c * sin,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{Oklab, Oklch, linear_srgb_to_oklab, oklab_to_linear_srgb};

    fn close(a: f64, b: f64, tol: f64) -> bool {
        (a - b).abs() <= tol
    }

    #[test]
    fn white_and_black() {
        let w = linear_srgb_to_oklab([1.0, 1.0, 1.0]);
        assert!(close(w.l, 1.0, 1e-4) && close(w.a, 0.0, 1e-4) && close(w.b, 0.0, 1e-4));
        let k = linear_srgb_to_oklab([0.0, 0.0, 0.0]);
        assert!(close(k.l, 0.0, 1e-12));
    }

    #[test]
    fn pure_red_matches_reference() {
        // Reference: CSS Color 4 / Ottosson, red ≈ oklab(0.6280 0.2249 0.1258).
        let r = linear_srgb_to_oklab([1.0, 0.0, 0.0]);
        assert!(close(r.l, 0.6280, 1e-3), "{r:?}");
        assert!(close(r.a, 0.2249, 1e-3), "{r:?}");
        assert!(close(r.b, 0.1258, 1e-3), "{r:?}");
    }

    #[test]
    fn round_trip_including_out_of_range() {
        // The published matrices have 10 significant digits, so a round trip
        // is accurate to about 1e-7: far below one 8-bit step (1/255 ≈ 0.004).
        for rgb in [[0.2, 0.5, 0.9], [1.0, 0.0, 0.0], [-0.1, 0.4, 1.2]] {
            let back = oklab_to_linear_srgb(linear_srgb_to_oklab(rgb));
            for i in 0..3 {
                assert!(close(back[i], rgb[i], 1e-6), "{rgb:?} -> {back:?}");
            }
        }
    }

    #[test]
    fn polar_round_trip() {
        let lab = Oklab {
            l: 0.6,
            a: -0.05,
            b: 0.12,
        };
        let back = lab.to_oklch().to_oklab();
        assert!(close(back.a, lab.a, 1e-12) && close(back.b, lab.b, 1e-12));
        let lch = Oklch {
            l: 0.5,
            c: 0.1,
            h: 350.0,
        };
        assert!(close(lch.to_oklab().to_oklch().h, 350.0, 1e-9));
    }
}
