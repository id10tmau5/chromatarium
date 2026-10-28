// =============================================================================
// Name:             math.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Small shared numeric helpers used by every color-space
//                   module: 3x3 matrix multiply, angle normalization,
//                   finiteness checks and safe float-to-integer rounding.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: rgb.rs, oklab.rs, cielab.rs, p3.rs, hsl.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Shared numeric helpers. Internal to the crate.

/// Three channel values, used for every color space in this crate.
pub(crate) type Vec3 = [f64; 3];

/// A 3x3 matrix stored row by row.
pub(crate) type Mat3 = [[f64; 3]; 3];

/// Multiplies a 3x3 matrix by a 3-component column vector.
///
/// Reusable: every linear color-space conversion (sRGB ↔ XYZ ↔ Display P3,
/// sRGB ↔ OKLab's LMS) is one of these.
#[must_use]
pub(crate) fn mul3(m: &Mat3, v: Vec3) -> Vec3 {
    [
        m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
        m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
        m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
    ]
}

/// Wraps any angle in degrees into the range `0 <= h < 360`.
///
/// `rem_euclid` handles negative angles correctly (-30 becomes 330). The
/// final check catches the rare float case where the result rounds to
/// exactly 360.
#[must_use]
pub(crate) fn normalize_degrees(degrees: f64) -> f64 {
    let wrapped = degrees.rem_euclid(360.0);
    if wrapped >= 360.0 { 0.0 } else { wrapped }
}

/// True when all three components are finite (not NaN or infinite).
///
/// Every public constructor checks this so a NaN can never sneak into a
/// color and poison later math.
#[must_use]
pub(crate) fn all_finite(v: Vec3) -> bool {
    v.iter().all(|x| x.is_finite())
}

/// Converts a 0.0–1.0 channel to 0–255, clamping out-of-range values first.
///
/// Reusable rounding rule for every place a float becomes an 8-bit value,
/// so hex codes, RGB output and ANSI matching always agree.
#[must_use]
#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "the value is clamped to 0..=255 and rounded first, so the cast is exact"
)]
pub(crate) fn unit_to_u8(x: f64) -> u8 {
    let clamped = if x.is_nan() { 0.0 } else { x.clamp(0.0, 1.0) };
    (clamped * 255.0).round() as u8
}

#[cfg(test)]
mod tests {
    use super::{mul3, normalize_degrees, unit_to_u8};

    #[test]
    fn identity_matrix_is_a_no_op() {
        let id = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
        let out = mul3(&id, [0.25, 0.5, 0.75]);
        assert!(
            out.iter()
                .zip([0.25, 0.5, 0.75])
                .all(|(a, b)| (a - b).abs() < 1e-15)
        );
    }

    #[test]
    fn angles_wrap_into_range() {
        assert!((normalize_degrees(-30.0) - 330.0).abs() < 1e-12);
        assert!((normalize_degrees(720.5) - 0.5).abs() < 1e-9);
        assert!(normalize_degrees(360.0).abs() < 1e-12);
    }

    #[test]
    fn unit_to_u8_clamps_and_rounds() {
        assert_eq!(unit_to_u8(-0.5), 0);
        assert_eq!(unit_to_u8(1.7), 255);
        assert_eq!(unit_to_u8(0.5), 128);
        assert_eq!(unit_to_u8(f64::NAN), 0);
    }
}
