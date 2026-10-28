// =============================================================================
// Name:             ansi.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Terminal (ANSI) colors: the xterm 16- and 256-color
//                   palettes, nearest-match search by perceptual distance,
//                   and escape-sequence strings for truecolor and 256-color
//                   terminals.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: color.rs, distance.rs, report.rs, parse.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! ANSI terminal colors.
//!
//! **Why two searches?** Indexes 0–15 are the "basic" colors, and every
//! terminal theme redefines them (Solarized, Dracula, ...), so their exact
//! values are unknowable. Indexes 16–255 are fixed by the xterm standard and
//! look the same everywhere. So [`nearest_ansi256`] searches only 16–255 for
//! a reliable match, and [`nearest_ansi16`] searches 0–15 using xterm's
//! default values as an approximation.

use crate::color::Color;
use crate::distance::delta_e_ok_raw;
use crate::rgb::Srgb8;

/// xterm's default values for the 16 basic colors.
const XTERM_16: [Srgb8; 16] = [
    Srgb8::new(0, 0, 0),       // 0 black
    Srgb8::new(205, 0, 0),     // 1 red
    Srgb8::new(0, 205, 0),     // 2 green
    Srgb8::new(205, 205, 0),   // 3 yellow
    Srgb8::new(0, 0, 238),     // 4 blue
    Srgb8::new(205, 0, 205),   // 5 magenta
    Srgb8::new(0, 205, 205),   // 6 cyan
    Srgb8::new(229, 229, 229), // 7 white
    Srgb8::new(127, 127, 127), // 8 bright black
    Srgb8::new(255, 0, 0),     // 9 bright red
    Srgb8::new(0, 255, 0),     // 10 bright green
    Srgb8::new(255, 255, 0),   // 11 bright yellow
    Srgb8::new(92, 92, 255),   // 12 bright blue
    Srgb8::new(255, 0, 255),   // 13 bright magenta
    Srgb8::new(0, 255, 255),   // 14 bright cyan
    Srgb8::new(255, 255, 255), // 15 bright white
];

/// Channel levels of the 6×6×6 color cube (indexes 16–231).
const CUBE_LEVELS: [u8; 6] = [0, 95, 135, 175, 215, 255];

/// A palette entry chosen as the closest match to some color.
#[derive(Clone, Copy, Debug, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct AnsiMatch {
    /// Palette index, 0–255.
    pub index: u8,
    /// The palette entry's color.
    pub color: Srgb8,
    /// ΔE OK (×100) between the requested color and this entry.
    pub delta_e: f64,
}

/// The color of any xterm palette index (0–255).
///
/// 0–15 use xterm's defaults, 16–231 are the color cube, and 232–255 are a
/// 24-step grey ramp from 8 to 238.
#[must_use]
pub fn ansi_color(index: u8) -> Srgb8 {
    match index {
        0..=15 => XTERM_16[usize::from(index)],
        16..=231 => {
            let i = index - 16;
            Srgb8::new(
                CUBE_LEVELS[usize::from(i / 36)],
                CUBE_LEVELS[usize::from((i / 6) % 6)],
                CUBE_LEVELS[usize::from(i % 6)],
            )
        }
        232..=255 => {
            let v = 8 + (index - 232) * 10;
            Srgb8::new(v, v, v)
        }
    }
}

/// Closest of the fixed 256-color entries (16–255) to `color`.
#[must_use]
pub fn nearest_ansi256(color: Color) -> AnsiMatch {
    nearest_in_range(color, 16..=255)
}

/// Closest of the 16 basic colors, using xterm's default values.
#[must_use]
pub fn nearest_ansi16(color: Color) -> AnsiMatch {
    nearest_in_range(color, 0..=15)
}

/// Reusable search: the palette index in `range` with the smallest ΔE OK.
fn nearest_in_range(color: Color, range: std::ops::RangeInclusive<u8>) -> AnsiMatch {
    let target = color.to_oklab();
    let mut best = AnsiMatch {
        index: *range.start(),
        color: ansi_color(*range.start()),
        delta_e: f64::MAX,
    };
    for index in range {
        let entry = ansi_color(index);
        let distance = delta_e_ok_raw(target, Color::from_srgb8(entry).to_oklab()) * 100.0;
        if distance < best.delta_e {
            best = AnsiMatch {
                index,
                color: entry,
                delta_e: distance,
            };
        }
    }
    best
}

/// Which layer of the terminal cell an escape sequence colors.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Layer {
    /// Text color (SGR 38).
    Foreground,
    /// Cell background (SGR 48).
    Background,
}

impl Layer {
    /// The SGR parameter that selects this layer.
    const fn code(self) -> u8 {
        match self {
            Self::Foreground => 38,
            Self::Background => 48,
        }
    }
}

/// The real truecolor escape sequence (starts with the ESC byte), for
/// printing colored output in a terminal.
#[must_use]
pub fn truecolor_escape(c: Srgb8, layer: Layer) -> String {
    format!("\x1b[{};2;{};{};{}m", layer.code(), c.r, c.g, c.b)
}

/// The real 256-color escape sequence for a palette index.
#[must_use]
pub fn ansi256_escape(index: u8, layer: Layer) -> String {
    format!("\x1b[{};5;{index}m", layer.code())
}

/// The escape sequence that resets all colors and styles.
pub const RESET: &str = "\x1b[0m";

/// A printable (copy-pasteable) form of an escape sequence, with ESC
/// written as `\e`, as used in shell scripts and prompts.
#[must_use]
pub fn printable_escape(sequence: &str) -> String {
    sequence.replace('\x1b', "\\e")
}

#[cfg(test)]
mod tests {
    use super::{
        Layer, ansi_color, ansi256_escape, nearest_ansi16, nearest_ansi256, printable_escape,
    };
    use crate::color::Color;
    use crate::rgb::Srgb8;

    #[test]
    fn palette_structure() {
        assert_eq!(ansi_color(16), Srgb8::new(0, 0, 0));
        assert_eq!(ansi_color(196), Srgb8::new(255, 0, 0));
        assert_eq!(ansi_color(231), Srgb8::new(255, 255, 255));
        assert_eq!(ansi_color(232), Srgb8::new(8, 8, 8));
        assert_eq!(ansi_color(255), Srgb8::new(238, 238, 238));
        assert_eq!(ansi_color(9), Srgb8::new(255, 0, 0));
    }

    #[test]
    fn exact_palette_colors_match_themselves() {
        for index in [16_u8, 30, 117, 196, 226, 244] {
            let found = nearest_ansi256(Color::from_srgb8(ansi_color(index)));
            assert_eq!(found.color, ansi_color(index));
            assert!(found.delta_e < 1e-9);
        }
    }

    #[test]
    fn near_matches() {
        let teal = Color::from_srgb8(Srgb8::new(58, 127, 140));
        assert!(nearest_ansi256(teal).delta_e < 5.0);
        let red = Color::from_srgb8(Srgb8::new(250, 5, 5));
        assert_eq!(nearest_ansi16(red).index, 9);
    }

    #[test]
    fn escapes() {
        assert_eq!(
            printable_escape(&ansi256_escape(196, Layer::Foreground)),
            "\\e[38;5;196m"
        );
        assert_eq!(
            printable_escape(&ansi256_escape(21, Layer::Background)),
            "\\e[48;5;21m"
        );
    }
}
