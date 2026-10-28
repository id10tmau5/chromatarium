// =============================================================================
// Name:             contrast.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      WCAG 2 contrast: relative luminance, contrast ratio, and
//                   the AA / AAA pass levels. Used by the Chameleon theme to
//                   guarantee readable text, by the Glass layout's contrast
//                   guard, and later by the contrast checker tool.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: color.rs, rgb.rs, ../../chromatarium-wasm/src/chameleon.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! WCAG 2 contrast ratio.
//!
//! Reference: <https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio>
//!
//! The ratio runs from 1 (identical) to 21 (black on white). WCAG 2.2 level
//! AA needs 4.5 for normal text and 3 for large text and interface parts;
//! level AAA needs 7 for normal text.

use crate::color::Color;

/// Contrast needed for normal-size text at level AA.
pub const AA_NORMAL_TEXT: f64 = 4.5;
/// Contrast needed for large text (24px, or 19px bold) and interface parts at level AA.
pub const AA_LARGE_TEXT: f64 = 3.0;
/// Contrast needed for normal-size text at level AAA.
pub const AAA_NORMAL_TEXT: f64 = 7.0;

/// How well a color pair passes WCAG 2 for text.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub enum ContrastLevel {
    /// Below 3: fails for all text.
    Fail,
    /// 3 to 4.5: passes only for large text and interface parts.
    AaLarge,
    /// 4.5 to 7: passes AA for all text.
    Aa,
    /// 7 and up: passes AAA for all text.
    Aaa,
}

/// WCAG relative luminance (0 black to 1 white) of the sRGB-displayed color.
///
/// WCAG defines luminance on the color as shown, so wide-gamut colors are
/// gamut-mapped into sRGB first. The coefficients are the Rec. 709 / sRGB
/// luminance weights applied to linear-light channels.
#[must_use]
pub fn relative_luminance(color: Color) -> f64 {
    let [r, g, b] = color.to_srgb8().to_linear();
    0.2126 * r + 0.7152 * g + 0.0722 * b
}

/// Contrast ratio between two colors, from 1 to 21. Order doesn't matter.
#[must_use]
pub fn contrast_ratio(a: Color, b: Color) -> f64 {
    let la = relative_luminance(a);
    let lb = relative_luminance(b);
    let (lighter, darker) = if la >= lb { (la, lb) } else { (lb, la) };
    (lighter + 0.05) / (darker + 0.05)
}

/// The WCAG level a contrast ratio reaches for text.
#[must_use]
pub fn contrast_level(ratio: f64) -> ContrastLevel {
    if ratio >= AAA_NORMAL_TEXT {
        ContrastLevel::Aaa
    } else if ratio >= AA_NORMAL_TEXT {
        ContrastLevel::Aa
    } else if ratio >= AA_LARGE_TEXT {
        ContrastLevel::AaLarge
    } else {
        ContrastLevel::Fail
    }
}

#[cfg(test)]
mod tests {
    use super::{ContrastLevel, contrast_level, contrast_ratio, relative_luminance};
    use crate::color::Color;
    use crate::rgb::Srgb8;

    fn c(r: u8, g: u8, b: u8) -> Color {
        Color::from_srgb8(Srgb8::new(r, g, b))
    }

    #[test]
    fn extremes() {
        assert!((relative_luminance(c(255, 255, 255)) - 1.0).abs() < 1e-9);
        assert!(relative_luminance(c(0, 0, 0)).abs() < 1e-12);
        assert!((contrast_ratio(c(0, 0, 0), c(255, 255, 255)) - 21.0).abs() < 1e-9);
        assert!((contrast_ratio(c(9, 9, 9), c(9, 9, 9)) - 1.0).abs() < 1e-12);
    }

    #[test]
    fn known_reference_values() {
        // #767676 on white is the well-known lightest grey passing AA (≈ 4.54).
        let ratio = contrast_ratio(c(0x76, 0x76, 0x76), c(255, 255, 255));
        assert!((ratio - 4.54).abs() < 0.01, "{ratio}");
        // #777777 on white just fails AA (≈ 4.48).
        let ratio = contrast_ratio(c(0x77, 0x77, 0x77), c(255, 255, 255));
        assert!(ratio < 4.5 && ratio > 4.4, "{ratio}");
    }

    #[test]
    fn order_does_not_matter() {
        let (a, b) = (c(58, 127, 140), c(240, 230, 140));
        assert!((contrast_ratio(a, b) - contrast_ratio(b, a)).abs() < 1e-12);
    }

    #[test]
    fn levels() {
        assert_eq!(contrast_level(21.0), ContrastLevel::Aaa);
        assert_eq!(contrast_level(4.5), ContrastLevel::Aa);
        assert_eq!(contrast_level(3.2), ContrastLevel::AaLarge);
        assert_eq!(contrast_level(1.5), ContrastLevel::Fail);
    }
}
