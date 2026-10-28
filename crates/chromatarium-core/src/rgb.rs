// =============================================================================
// Name:             rgb.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      sRGB transfer functions (gamma encode/decode) and the
//                   8-bit `Srgb8` type used for hex codes, RGB output and
//                   ANSI matching.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: math.rs, color.rs, format.rs, ansi.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! sRGB gamma curves and 8-bit sRGB values.
//!
//! "Linear" values are proportional to light energy and are what the math
//! needs. "Encoded" (gamma) values are what screens, hex codes and CSS use.

use crate::math::{Vec3, unit_to_u8};

/// Converts one linear-light channel to gamma-encoded sRGB.
///
/// Sign-preserving, like CSS Color 4: wide-gamut colors can have negative
/// sRGB components, and mirroring the curve keeps them reversible.
#[must_use]
pub fn srgb_encode(linear: f64) -> f64 {
    let magnitude = linear.abs();
    let encoded = if magnitude <= 0.003_130_8 {
        12.92 * magnitude
    } else {
        1.055 * magnitude.powf(1.0 / 2.4) - 0.055
    };
    encoded.copysign(linear)
}

/// Converts one gamma-encoded sRGB channel to linear light (inverse of
/// [`srgb_encode`], also sign-preserving).
#[must_use]
pub fn srgb_decode(encoded: f64) -> f64 {
    let magnitude = encoded.abs();
    let linear = if magnitude <= 0.040_45 {
        magnitude / 12.92
    } else {
        ((magnitude + 0.055) / 1.055).powf(2.4)
    };
    linear.copysign(encoded)
}

/// Applies [`srgb_encode`] to all three channels.
#[must_use]
pub(crate) fn encode3(v: Vec3) -> Vec3 {
    [srgb_encode(v[0]), srgb_encode(v[1]), srgb_encode(v[2])]
}

/// Applies [`srgb_decode`] to all three channels.
#[must_use]
pub(crate) fn decode3(v: Vec3) -> Vec3 {
    [srgb_decode(v[0]), srgb_decode(v[1]), srgb_decode(v[2])]
}

/// An 8-bit-per-channel sRGB color: what a hex code like `#3A7F8C` means.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct Srgb8 {
    /// Red, 0–255.
    pub r: u8,
    /// Green, 0–255.
    pub g: u8,
    /// Blue, 0–255.
    pub b: u8,
}

impl Srgb8 {
    /// Creates a color from three 0–255 channel values.
    #[must_use]
    pub const fn new(r: u8, g: u8, b: u8) -> Self {
        Self { r, g, b }
    }

    /// Builds from gamma-encoded 0.0–1.0 channels, clamping anything outside.
    #[must_use]
    pub(crate) fn from_unit(v: Vec3) -> Self {
        Self::new(unit_to_u8(v[0]), unit_to_u8(v[1]), unit_to_u8(v[2]))
    }

    /// The channels as gamma-encoded 0.0–1.0 values.
    #[must_use]
    pub fn to_unit(self) -> [f64; 3] {
        [
            f64::from(self.r) / 255.0,
            f64::from(self.g) / 255.0,
            f64::from(self.b) / 255.0,
        ]
    }

    /// The channels as linear-light values.
    #[must_use]
    pub fn to_linear(self) -> [f64; 3] {
        decode3(self.to_unit())
    }

    /// Uppercase hex code with a leading `#`, for example `#3A7F8C`.
    #[must_use]
    pub fn hex_upper(self) -> String {
        format!("#{:02X}{:02X}{:02X}", self.r, self.g, self.b)
    }

    /// Lowercase hex code with a leading `#`, for example `#3a7f8c`.
    #[must_use]
    pub fn hex_lower(self) -> String {
        format!("#{:02x}{:02x}{:02x}", self.r, self.g, self.b)
    }

    /// The RGB inverse: each channel becomes `255 - value` (D-020).
    #[must_use]
    pub const fn inverted(self) -> Self {
        Self::new(255 - self.r, 255 - self.g, 255 - self.b)
    }
}

#[cfg(test)]
mod tests {
    use super::{Srgb8, srgb_decode, srgb_encode};

    #[test]
    fn transfer_functions_round_trip() {
        for i in -20..=20 {
            let x = f64::from(i) / 10.0;
            assert!((srgb_decode(srgb_encode(x)) - x).abs() < 1e-12, "{x}");
        }
    }

    #[test]
    fn transfer_function_reference_points() {
        // 50% encoded grey is about 21.4% linear light (well-known value).
        assert!((srgb_decode(0.5) - 0.214_041).abs() < 1e-6);
        assert!(srgb_encode(0.0).abs() < 1e-15);
        assert!((srgb_encode(1.0) - 1.0).abs() < 1e-12);
    }

    #[test]
    fn hex_and_inverse() {
        let c = Srgb8::new(58, 127, 140);
        assert_eq!(c.hex_upper(), "#3A7F8C");
        assert_eq!(c.hex_lower(), "#3a7f8c");
        assert_eq!(c.inverted(), Srgb8::new(197, 128, 115));
    }
}
