// =============================================================================
// Name:             color.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The central `Color` type. Stores one canonical value
//                   (extended linear sRGB) and converts to every other space
//                   on demand, so there is exactly one source of truth.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: rgb.rs, oklab.rs, xyz.rs, hsl.rs, gamut.rs, error.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! The [`Color`] type.
//!
//! Internally a color is stored as *extended* linear sRGB: channels are
//! usually 0–1, but wide-gamut colors (from Display P3 or OKLCH input) can
//! go outside that range. Nothing is lost until a value is turned into an
//! 8-bit code, and that step gamut-maps instead of crudely clipping.

use crate::error::ColorError;
use crate::gamut;
use crate::hsl::{self, Hsl, Hsv};
use crate::math::{Vec3, all_finite};
use crate::oklab::{self, Oklab, Oklch};
use crate::rgb::{self, Srgb8};
use crate::xyz::{self, CieLab};

/// How far outside 0–1 a channel may be and still count as "in gamut".
/// Absorbs floating-point noise so `#FFFFFF` never reads as out of gamut.
pub(crate) const GAMUT_EPSILON: f64 = 1e-6;

/// A color, stored as extended linear sRGB.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Color {
    linear: Vec3,
}

/// Approximate CMYK, computed naively from sRGB. Real print CMYK depends on
/// ink, paper and an ICC profile; this is only a starting point.
#[derive(Clone, Copy, Debug, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct Cmyk {
    /// Cyan, 0–1.
    pub c: f64,
    /// Magenta, 0–1.
    pub m: f64,
    /// Yellow, 0–1.
    pub y: f64,
    /// Key (black), 0–1.
    pub k: f64,
}

impl Color {
    // ---- Constructors ---------------------------------------------------------

    /// Creates a color from extended linear sRGB values.
    ///
    /// # Errors
    ///
    /// Returns [`ColorError::NonFinite`] if any component is NaN or infinite.
    pub fn from_linear_srgb(linear: [f64; 3]) -> Result<Self, ColorError> {
        if all_finite(linear) {
            Ok(Self { linear })
        } else {
            Err(ColorError::NonFinite)
        }
    }

    /// Creates a color from 8-bit sRGB (always valid).
    #[must_use]
    pub fn from_srgb8(c: Srgb8) -> Self {
        Self {
            linear: c.to_linear(),
        }
    }

    /// Creates a color from gamma-encoded sRGB channels (normally 0–1).
    ///
    /// # Errors
    ///
    /// Returns [`ColorError::NonFinite`] for NaN or infinite input.
    pub fn from_srgb(encoded: [f64; 3]) -> Result<Self, ColorError> {
        Self::from_linear_srgb(rgb::decode3(encoded))
    }

    /// Creates a color from gamma-encoded Display P3 channels (normally 0–1).
    ///
    /// # Errors
    ///
    /// Returns [`ColorError::NonFinite`] for NaN or infinite input.
    pub fn from_display_p3(encoded: [f64; 3]) -> Result<Self, ColorError> {
        let linear_p3 = rgb::decode3(encoded);
        Self::from_linear_srgb(xyz::linear_p3_to_linear_srgb(linear_p3))
    }

    /// Creates a color from OKLab.
    ///
    /// # Errors
    ///
    /// Returns [`ColorError::NonFinite`] for NaN or infinite input.
    pub fn from_oklab(lab: Oklab) -> Result<Self, ColorError> {
        if !all_finite([lab.l, lab.a, lab.b]) {
            return Err(ColorError::NonFinite);
        }
        Self::from_linear_srgb(oklab::oklab_to_linear_srgb(lab))
    }

    /// Creates a color from OKLCH.
    ///
    /// # Errors
    ///
    /// Returns [`ColorError::NonFinite`] for NaN or infinite input.
    pub fn from_oklch(lch: Oklch) -> Result<Self, ColorError> {
        if !all_finite([lch.l, lch.c, lch.h]) {
            return Err(ColorError::NonFinite);
        }
        Self::from_oklab(lch.to_oklab())
    }

    /// Creates a color from HSL (hue in degrees, saturation and lightness 0–1).
    ///
    /// # Errors
    ///
    /// Returns [`ColorError::NonFinite`] for NaN or infinite input.
    pub fn from_hsl(value: Hsl) -> Result<Self, ColorError> {
        if !all_finite([value.h, value.s, value.l]) {
            return Err(ColorError::NonFinite);
        }
        Self::from_srgb(hsl::hsl_to_srgb(value))
    }

    // ---- Raw values -------------------------------------------------------------

    /// The stored extended linear sRGB values.
    #[must_use]
    pub fn linear_srgb(self) -> [f64; 3] {
        self.linear
    }

    /// Gamma-encoded sRGB, NOT clamped (may be outside 0–1 for wide-gamut colors).
    #[must_use]
    pub fn srgb_unclamped(self) -> [f64; 3] {
        rgb::encode3(self.linear)
    }

    // ---- Gamut ------------------------------------------------------------------

    /// True if the color can be shown exactly on a standard (sRGB) screen.
    #[must_use]
    pub fn in_srgb_gamut(self) -> bool {
        in_unit_cube(self.linear)
    }

    /// True if the color can be shown exactly on a Display P3 screen.
    #[must_use]
    pub fn in_display_p3_gamut(self) -> bool {
        in_unit_cube(xyz::linear_srgb_to_linear_p3(self.linear))
    }

    /// The closest sRGB-displayable color, found with the CSS Color 4 gamut
    /// mapping algorithm (keeps lightness and hue, reduces chroma). Returns
    /// the color unchanged if it is already in gamut.
    #[must_use]
    pub fn to_srgb_gamut(self) -> Self {
        gamut::map_to_srgb(self)
    }

    // ---- Conversions --------------------------------------------------------------

    /// 8-bit sRGB (gamut-mapped first, so wide-gamut colors stay faithful).
    #[must_use]
    pub fn to_srgb8(self) -> Srgb8 {
        Srgb8::from_unit(self.to_srgb_gamut().srgb_unclamped())
    }

    /// OKLab.
    #[must_use]
    pub fn to_oklab(self) -> Oklab {
        oklab::linear_srgb_to_oklab(self.linear)
    }

    /// OKLCH.
    #[must_use]
    pub fn to_oklch(self) -> Oklch {
        self.to_oklab().to_oklch()
    }

    /// CIELAB (D65).
    #[must_use]
    pub fn to_cielab(self) -> CieLab {
        xyz::linear_srgb_to_cielab(self.linear)
    }

    /// Gamma-encoded Display P3, not clamped.
    #[must_use]
    pub fn to_display_p3(self) -> [f64; 3] {
        rgb::encode3(xyz::linear_srgb_to_linear_p3(self.linear))
    }

    /// HSL of the sRGB-mapped color.
    #[must_use]
    pub fn to_hsl(self) -> Hsl {
        hsl::srgb_to_hsl(self.to_srgb8().to_unit())
    }

    /// HSV of the sRGB-mapped color.
    #[must_use]
    pub fn to_hsv(self) -> Hsv {
        hsl::srgb_to_hsv(self.to_srgb8().to_unit())
    }

    /// Approximate CMYK of the sRGB-mapped color (see [`Cmyk`]).
    #[must_use]
    pub fn to_cmyk(self) -> Cmyk {
        let [r, g, b] = self.to_srgb8().to_unit();
        let k = 1.0 - r.max(g).max(b);
        if k >= 1.0 {
            return Cmyk {
                c: 0.0,
                m: 0.0,
                y: 0.0,
                k: 1.0,
            };
        }
        let scale = 1.0 - k;
        Cmyk {
            c: (1.0 - r - k) / scale,
            m: (1.0 - g - k) / scale,
            y: (1.0 - b - k) / scale,
            k,
        }
    }
}

/// Reusable gamut test: every channel within 0–1, allowing float noise.
#[must_use]
pub(crate) fn in_unit_cube(v: Vec3) -> bool {
    v.iter()
        .all(|x| *x >= -GAMUT_EPSILON && *x <= 1.0 + GAMUT_EPSILON)
}

#[cfg(test)]
mod tests {
    use super::Color;
    use crate::oklab::Oklch;
    use crate::rgb::Srgb8;

    #[test]
    fn srgb8_round_trips_exactly() {
        for c in [
            Srgb8::new(0, 0, 0),
            Srgb8::new(255, 255, 255),
            Srgb8::new(58, 127, 140),
        ] {
            assert_eq!(Color::from_srgb8(c).to_srgb8(), c);
        }
    }

    #[test]
    fn rejects_non_finite_values() {
        assert!(Color::from_linear_srgb([f64::NAN, 0.0, 0.0]).is_err());
        assert!(
            Color::from_oklch(Oklch {
                l: 0.5,
                c: f64::INFINITY,
                h: 0.0
            })
            .is_err()
        );
    }

    #[test]
    fn gamut_flags() {
        let white = Color::from_srgb8(Srgb8::new(255, 255, 255));
        assert!(white.in_srgb_gamut() && white.in_display_p3_gamut());
        let p3_red = Color::from_display_p3([1.0, 0.0, 0.0]).expect("finite input");
        assert!(!p3_red.in_srgb_gamut() && p3_red.in_display_p3_gamut());
    }

    #[test]
    fn cmyk_of_black_and_red() {
        let black = Color::from_srgb8(Srgb8::new(0, 0, 0)).to_cmyk();
        assert!((black.k - 1.0).abs() < 1e-12);
        let red = Color::from_srgb8(Srgb8::new(255, 0, 0)).to_cmyk();
        assert!(red.c.abs() < 1e-12 && (red.m - 1.0).abs() < 1e-12 && (red.y - 1.0).abs() < 1e-12);
    }
}
