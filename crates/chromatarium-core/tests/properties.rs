// =============================================================================
// Name:             properties.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Property-based tests (proptest): thousands of random
//                   inputs per property, checking the parser never panics,
//                   every output format parses back to the same color, gamut
//                   mapping always lands in gamut, and distances behave.
// Requirements:     Rust 1.85+ (edition 2024), proptest (dev dependency)
// Associated Files: ../src/parse.rs, ../src/format.rs, ../src/gamut.rs,
//                   ../fuzz/fuzz_targets/parse_color.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Property-based tests for chromatarium-core.
//!
//! These run on stable Rust in every CI build. The fuzz targets in `../fuzz`
//! go further (coverage-guided, nightly only) on a schedule.

use chromatarium_core::{
    Color, ColorReport, HexCase, Oklch, Srgb8, delta_e_2000, delta_e_ok, format, inverse,
    parse_color,
};
use proptest::prelude::*;

/// Any 8-bit sRGB color.
fn any_srgb8() -> impl Strategy<Value = Srgb8> {
    (any::<u8>(), any::<u8>(), any::<u8>()).prop_map(|(r, g, b)| Srgb8::new(r, g, b))
}

/// Parses text that the formatter produced; `None` if it doesn't parse, so
/// the calling assertion fails and reports the offending text.
fn reparse(text: &str) -> Option<Srgb8> {
    parse_color(text).ok().map(Color::to_srgb8)
}

/// Exhaustive check behind the precision choices in `format.rs`: every
/// 8-bit color, through every CSS string format, parses back exactly.
/// About 16.7 million colors, so it's ignored by default; run it with
/// `cargo test --release -p chromatarium-core -- --ignored` (the scheduled
/// fuzz workflow does).
#[test]
#[ignore = "exhaustive; takes about two minutes in release mode"]
fn every_8bit_color_round_trips() {
    let mut failures = 0_usize;
    for r in 0..=255_u8 {
        for g in 0..=255_u8 {
            for b in 0..=255_u8 {
                let c = Srgb8::new(r, g, b);
                let color = Color::from_srgb8(c);
                let strings = [
                    format::rgb(c),
                    format::hsl(color.to_hsl()),
                    format::oklch(color.to_oklch()),
                    format::oklab(color.to_oklab()),
                    format::display_p3(color.to_display_p3()),
                ];
                failures += strings.iter().filter(|s| reparse(s) != Some(c)).count();
            }
        }
    }
    assert_eq!(failures, 0, "{failures} format strings did not round-trip");
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(2000))]

    /// The parser returns Ok or Err for ANY string, never panics.
    #[test]
    fn parser_never_panics_on_arbitrary_text(input in any::<String>()) {
        let _ = parse_color(&input);
    }

    /// Same, focused on text that looks like color syntax (more interesting paths).
    #[test]
    fn parser_never_panics_on_color_like_text(input in "[#a-z0-9(),.%/ \\\\\\[;+eE-]{0,64}") {
        let _ = parse_color(&input);
    }

    /// Hex codes round-trip exactly, in both letter cases.
    #[test]
    fn hex_round_trips(c in any_srgb8()) {
        prop_assert_eq!(reparse(&c.hex_upper()), Some(c));
        prop_assert_eq!(reparse(&c.hex_lower()), Some(c));
    }

    /// Every CSS string in a report parses back to the same 8-bit color, so
    /// anything a person copies from Chromatarium means exactly that color.
    #[test]
    fn report_strings_round_trip(c in any_srgb8()) {
        let color = Color::from_srgb8(c);
        let report = ColorReport::new("x", None, color, HexCase::Upper);
        for text in [&report.hex, &report.rgb, &report.hsl, &report.oklch, &report.oklab, &report.display_p3] {
            prop_assert_eq!(reparse(text), Some(c), "via {}", text);
        }
        prop_assert_eq!(reparse(&format::rgb(c)), Some(c));
    }

    /// The truecolor escape sequence in a report parses back to the same color.
    #[test]
    fn escape_round_trips(c in any_srgb8()) {
        let report = ColorReport::new("x", None, Color::from_srgb8(c), HexCase::Upper);
        prop_assert_eq!(reparse(&report.escape_truecolor), Some(c));
    }

    /// Gamut mapping always produces a displayable color.
    #[test]
    fn gamut_mapping_always_lands_in_srgb(l in 0.0_f64..=1.0, c in 0.0_f64..=0.5, h in 0.0_f64..360.0) {
        let color = Color::from_oklch(Oklch { l, c, h }).expect("finite input");
        prop_assert!(color.to_srgb_gamut().in_srgb_gamut());
    }

    /// Inverse is its own undo.
    #[test]
    fn inverse_is_an_involution(c in any_srgb8()) {
        let color = Color::from_srgb8(c);
        prop_assert_eq!(inverse(inverse(color)).to_srgb8(), c);
    }

    /// Distances are non-negative, symmetric and zero for identical colors.
    #[test]
    fn distances_behave(a in any_srgb8(), b in any_srgb8()) {
        let (ca, cb) = (Color::from_srgb8(a), Color::from_srgb8(b));
        for (ab, ba) in [(delta_e_ok(ca, cb), delta_e_ok(cb, ca)), (delta_e_2000(ca, cb), delta_e_2000(cb, ca))] {
            prop_assert!(ab >= 0.0 && ab.is_finite());
            prop_assert!((ab - ba).abs() < 1e-6, "not symmetric: {} vs {}", ab, ba);
        }
        prop_assert!(delta_e_ok(ca, ca) < 1e-9);
    }
}
