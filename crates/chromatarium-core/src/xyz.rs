// =============================================================================
// Name:             xyz.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      CIE XYZ (D65) as the hub between sRGB, Display P3 and
//                   CIELAB. Matrices are the CSS Color Module Level 4 values.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: math.rs, color.rs, distance.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! CIE XYZ, Display P3 and CIELAB conversions.
//!
//! Display P3 is the wide gamut used by most modern phones and laptops; it
//! shares sRGB's gamma curve and white point but has more saturated
//! primaries. CIELAB is needed only for the CIEDE2000 distance formula.

#![allow(
    clippy::unreadable_literal,
    reason = "CSS Color 4 reference constants are kept digit-for-digit"
)]

use crate::math::{Mat3, Vec3, mul3};

/// Linear sRGB → XYZ (D65).
const LINEAR_SRGB_TO_XYZ: Mat3 = [
    [0.41239079926595934, 0.357584339383878, 0.1804807884018343],
    [0.21263900587151027, 0.715168678767756, 0.07219231536073371],
    [0.01933081871559182, 0.11919477979462598, 0.9505321522496607],
];

/// XYZ (D65) → linear sRGB.
const XYZ_TO_LINEAR_SRGB: Mat3 = [
    [3.2409699419045226, -1.537383177570094, -0.4986107602930034],
    [-0.9692436362808796, 1.8759675015077202, 0.04155505740717559],
    [
        0.05563007969699366,
        -0.20397695888897652,
        1.0569715142428786,
    ],
];

/// Linear Display P3 → XYZ (D65).
const LINEAR_P3_TO_XYZ: Mat3 = [
    [0.4865709486482162, 0.26566769316909306, 0.1982172852343625],
    [0.2289745640697488, 0.6917385218365064, 0.079286914093745],
    [0.0, 0.04511338185890264, 1.043944368900976],
];

/// XYZ (D65) → linear Display P3.
const XYZ_TO_LINEAR_P3: Mat3 = [
    [2.493496911941425, -0.9313836179191239, -0.40271078445071684],
    [
        -0.8294889695615747,
        1.7626640603183463,
        0.023624685841943577,
    ],
    [
        0.03584583024378447,
        -0.07617238926804182,
        0.9568845240076872,
    ],
];

/// D65 reference white in XYZ, derived from the sRGB matrix row sums so
/// that sRGB white maps to exactly L* = 100, a* = b* = 0.
const D65_WHITE: Vec3 = [
    0.41239079926595934 + 0.357584339383878 + 0.1804807884018343,
    0.21263900587151027 + 0.715168678767756 + 0.07219231536073371,
    0.01933081871559182 + 0.11919477979462598 + 0.9505321522496607,
];

/// A color in CIELAB (D65).
#[derive(Clone, Copy, Debug, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct CieLab {
    /// Lightness L*, 0–100.
    pub l: f64,
    /// Green–red axis a*.
    pub a: f64,
    /// Blue–yellow axis b*.
    pub b: f64,
}

/// Linear sRGB → linear Display P3.
#[must_use]
pub(crate) fn linear_srgb_to_linear_p3(rgb: Vec3) -> Vec3 {
    mul3(&XYZ_TO_LINEAR_P3, mul3(&LINEAR_SRGB_TO_XYZ, rgb))
}

/// Linear Display P3 → linear sRGB.
#[must_use]
pub(crate) fn linear_p3_to_linear_srgb(p3: Vec3) -> Vec3 {
    mul3(&XYZ_TO_LINEAR_SRGB, mul3(&LINEAR_P3_TO_XYZ, p3))
}

/// Linear sRGB → CIELAB (D65).
#[must_use]
pub(crate) fn linear_srgb_to_cielab(rgb: Vec3) -> CieLab {
    let xyz = mul3(&LINEAR_SRGB_TO_XYZ, rgb);
    let fx = lab_f(xyz[0] / D65_WHITE[0]);
    let fy = lab_f(xyz[1] / D65_WHITE[1]);
    let fz = lab_f(xyz[2] / D65_WHITE[2]);
    CieLab {
        l: 116.0 * fy - 16.0,
        a: 500.0 * (fx - fy),
        b: 200.0 * (fy - fz),
    }
}

/// The CIELAB companding function: cube root above a small threshold and a
/// straight line below it (so very dark colors stay well-behaved).
fn lab_f(t: f64) -> f64 {
    const DELTA: f64 = 6.0 / 29.0;
    if t > DELTA * DELTA * DELTA {
        t.cbrt()
    } else {
        t / (3.0 * DELTA * DELTA) + 4.0 / 29.0
    }
}

#[cfg(test)]
mod tests {
    use super::{linear_p3_to_linear_srgb, linear_srgb_to_cielab, linear_srgb_to_linear_p3};

    fn close(a: f64, b: f64, tol: f64) -> bool {
        (a - b).abs() <= tol
    }

    #[test]
    fn white_is_white_in_every_space() {
        let p3 = linear_srgb_to_linear_p3([1.0, 1.0, 1.0]);
        assert!(p3.iter().all(|v| close(*v, 1.0, 1e-9)), "{p3:?}");
        let lab = linear_srgb_to_cielab([1.0, 1.0, 1.0]);
        assert!(close(lab.l, 100.0, 1e-9) && close(lab.a, 0.0, 1e-9) && close(lab.b, 0.0, 1e-9));
    }

    #[test]
    fn p3_red_is_outside_srgb() {
        // Reference (CSS Color 4): color(display-p3 1 0 0) ≈ linear sRGB (1.2249, -0.0421, -0.0196).
        let srgb = linear_p3_to_linear_srgb([1.0, 0.0, 0.0]);
        assert!(
            close(srgb[0], 1.2249, 1e-3) && close(srgb[1], -0.0421, 1e-3),
            "{srgb:?}"
        );
        assert!(close(srgb[2], -0.0196, 1e-3), "{srgb:?}");
    }

    #[test]
    fn srgb_red_lab_matches_reference() {
        // Reference: sRGB red ≈ lab(53.24 80.09 67.20).
        let lab = linear_srgb_to_cielab([1.0, 0.0, 0.0]);
        assert!(
            close(lab.l, 53.24, 0.02) && close(lab.a, 80.09, 0.05) && close(lab.b, 67.20, 0.05)
        );
    }

    #[test]
    fn p3_round_trip() {
        let v = [0.3, 0.6, 0.1];
        let back = linear_p3_to_linear_srgb(linear_srgb_to_linear_p3(v));
        assert!((0..3).all(|i| close(back[i], v[i], 1e-9)));
    }
}
