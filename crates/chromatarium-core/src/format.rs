// =============================================================================
// Name:             format.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Turns color values into the exact strings people copy:
//                   CSS functions (rgb, hsl, oklch, oklab, lab, display-p3),
//                   HSV and CMYK. Shared by the CLI and web app so every
//                   output is byte-for-byte identical everywhere.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: report.rs, color.rs, hsl.rs, oklab.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Copy-ready strings for every color format.
//!
//! Precision is the smallest that round-trips: every one of the 16.7 million
//! 8-bit colors, printed in any format here and parsed back, gives the exact
//! same color. This was checked exhaustively (see the ignored test
//! `every_8bit_color_round_trips` in `tests/properties.rs`). For example,
//! OKLCH and OKLab need 5 decimals: at 4, about 13,600 and 41,000 colors
//! respectively come back one step off. Trailing zeros are dropped (`0.5`,
//! not `0.500`).

use crate::color::Cmyk;
use crate::hsl::{Hsl, Hsv};
use crate::oklab::{Oklab, Oklch};
use crate::rgb::Srgb8;
use crate::xyz::CieLab;

/// Below this chroma, hue is meaningless and printed as CSS `none`.
const HUE_NONE_CHROMA: f64 = 0.0005;

/// Letter case for hex codes.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum HexCase {
    /// `#3A7F8C` (the default).
    #[default]
    Upper,
    /// `#3a7f8c`.
    Lower,
}

/// Formats a number with at most `places` decimals, dropping trailing
/// zeros and never printing `-0`.
///
/// Reusable for every numeric output in this module.
#[must_use]
pub fn number(value: f64, places: usize) -> String {
    let fixed = format!("{value:.places$}");
    let trimmed = if fixed.contains('.') {
        fixed.trim_end_matches('0').trim_end_matches('.')
    } else {
        &fixed
    };
    if trimmed == "-0" {
        "0".to_owned()
    } else {
        trimmed.to_owned()
    }
}

/// Hex code in the requested case.
#[must_use]
pub fn hex(c: Srgb8, case: HexCase) -> String {
    match case {
        HexCase::Upper => c.hex_upper(),
        HexCase::Lower => c.hex_lower(),
    }
}

/// `rgb(58, 127, 140)`: comma syntax, which every CSS engine accepts.
#[must_use]
pub fn rgb(c: Srgb8) -> String {
    format!("rgb({}, {}, {})", c.r, c.g, c.b)
}

/// `hsl(190, 41%, 39%)`.
#[must_use]
pub fn hsl(value: Hsl) -> String {
    format!(
        "hsl({}, {}%, {}%)",
        number(value.h, 1),
        number(value.s * 100.0, 1),
        number(value.l * 100.0, 1)
    )
}

/// `hsv(190, 59%, 55%)`. Not CSS, but common in design tools.
#[must_use]
pub fn hsv(value: Hsv) -> String {
    format!(
        "hsv({}, {}%, {}%)",
        number(value.h, 1),
        number(value.s * 100.0, 1),
        number(value.v * 100.0, 1)
    )
}

/// `oklch(0.55743 0.07183 211.66)`; hue is `none` for greys, as CSS allows.
#[must_use]
pub fn oklch(value: Oklch) -> String {
    let hue = if value.c < HUE_NONE_CHROMA {
        "none".to_owned()
    } else {
        number(value.h, 2)
    };
    format!("oklch({} {} {hue})", number(value.l, 5), number(value.c, 5))
}

/// `oklab(0.55743 -0.06106 -0.03774)`.
#[must_use]
pub fn oklab(value: Oklab) -> String {
    format!(
        "oklab({} {} {})",
        number(value.l, 5),
        number(value.a, 5),
        number(value.b, 5)
    )
}

/// `lab(48.5 -20.1 -11.3)` (CIELAB, D65; CSS uses D50 so this is labeled CIELAB).
#[must_use]
pub fn cielab(value: CieLab) -> String {
    format!(
        "lab({} {} {})",
        number(value.l, 2),
        number(value.a, 2),
        number(value.b, 2)
    )
}

/// `color(display-p3 0.2724 0.4935 0.5398)`.
#[must_use]
pub fn display_p3(channels: [f64; 3]) -> String {
    format!(
        "color(display-p3 {} {} {})",
        number(channels[0], 4),
        number(channels[1], 4),
        number(channels[2], 4)
    )
}

/// `cmyk(59%, 9%, 0%, 45%)` (approximate; see [`Cmyk`]).
#[must_use]
pub fn cmyk(value: Cmyk) -> String {
    format!(
        "cmyk({}%, {}%, {}%, {}%)",
        number(value.c * 100.0, 1),
        number(value.m * 100.0, 1),
        number(value.y * 100.0, 1),
        number(value.k * 100.0, 1)
    )
}

#[cfg(test)]
mod tests {
    use super::{HexCase, hex, number, oklch};
    use crate::oklab::Oklch;
    use crate::rgb::Srgb8;

    #[test]
    fn numbers_trim_cleanly() {
        assert_eq!(number(0.5, 3), "0.5");
        assert_eq!(number(2.0, 3), "2");
        assert_eq!(number(-0.0001, 2), "0");
        assert_eq!(number(205.349, 1), "205.3");
        assert_eq!(number(100.0, 0), "100");
    }

    #[test]
    fn hex_case() {
        let c = Srgb8::new(58, 127, 140);
        assert_eq!(hex(c, HexCase::Upper), "#3A7F8C");
        assert_eq!(hex(c, HexCase::Lower), "#3a7f8c");
    }

    #[test]
    fn grey_hue_is_none() {
        assert_eq!(
            oklch(Oklch {
                l: 0.5,
                c: 0.0,
                h: 123.0
            }),
            "oklch(0.5 0 none)"
        );
    }
}
