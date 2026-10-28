// =============================================================================
// Name:             parse_color.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Fuzz target for the color parser. libFuzzer feeds it
//                   millions of mutated inputs, steering toward new code
//                   paths. Any panic is a bug. When a color DOES parse, every
//                   output format must parse back to the same 8-bit color.
// Requirements:     Nightly Rust, cargo-fuzz
// Associated Files: ../Cargo.toml, ../../src/parse.rs, ../../src/report.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

#![no_main]

use chromatarium_core::{ColorReport, HexCase, parse_color};
use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    // The parser takes text; non-UTF-8 bytes can't reach it from any caller.
    let Ok(text) = std::str::from_utf8(data) else { return };
    let Ok(color) = parse_color(text) else { return };

    // Property: everything a report prints must mean exactly this color.
    let expected = color.to_srgb8();
    let report = ColorReport::new(text, None, color, HexCase::Upper);
    for printed in [&report.hex, &report.rgb, &report.hsl, &report.oklch, &report.oklab, &report.display_p3] {
        let reparsed = parse_color(printed).map(|c| c.to_srgb8());
        assert_eq!(reparsed, Ok(expected), "{printed:?} did not round-trip (input {text:?})");
    }
    // Exports must never be empty.
    assert!(!report.to_text().is_empty() && !report.to_markdown().is_empty());
});
