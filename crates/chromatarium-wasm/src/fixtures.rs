// =============================================================================
// Name:             fixtures.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The cross-language contract. Captures real answers from
//                   every export into packages/core-wasm/test/fixtures/
//                   envelopes.json, which the TypeScript wrapper's tests run
//                   against. A Rust test fails if the committed file no
//                   longer matches, so neither side can drift silently.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: lib.rs, ../examples/capture_fixtures.rs,
//                   ../../../packages/core-wasm/test/fixtures/envelopes.json,
//                   ../../../packages/core-wasm/test/wasm-engine.test.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Contract fixtures for the TypeScript wrapper.
//!
//! Regenerate after changing any export:
//!
//! ```text
//! cargo run -p chromatarium-wasm --example capture_fixtures > packages/core-wasm/test/fixtures/envelopes.json
//! ```

#![forbid(unsafe_code)]

use serde_json::{Value, json};

use crate::{
    analyze_color, analyze_oklch, chameleon_theme, contrast_between, default_settings,
    engine_version, export_color, max_settings_bytes, random_colors, settings_keys, settings_set,
    settings_unset, validate_settings,
};

/// Every export's answer for a fixed set of inputs, keyed by case name.
pub fn capture() -> Value {
    json!({
        "analyzeTeal": analyze_color("teal", false),
        "analyzeBad": analyze_color("#12", false),
        "analyzeOklch": analyze_oklch(0.62796, 0.25768, 29.234, false),
        "exportMd": export_color("teal", "md", false),
        "random": random_colors(42.0, 3),
        "contrast": contrast_between("black", "white"),
        "chameleon": chameleon_theme("teal", true),
        "validateOk": validate_settings(r#"{"ui":{"layout":"studio"}}"#),
        "validateBad": validate_settings(r#"{"demo":{"colorCount":50},"output":{"formats":[]}}"#),
        "defaults": default_settings(),
        "keys": settings_keys(),
        "set": settings_set("{}", "ui.layout", "glass"),
        "unset": settings_unset(r#"{"ui":{"layout":"glass"}}"#, "ui.layout"),
        "engineVersion": engine_version(),
        "maxSettingsBytes": max_settings_bytes(),
    })
}

/// The fixtures as pretty JSON with a trailing newline (the committed form).
pub fn capture_pretty() -> String {
    serde_json::to_string_pretty(&capture()).unwrap_or_default() + "\n"
}

#[cfg(test)]
mod tests {
    use super::capture_pretty;

    /// If this fails after changing an export, regenerate the fixtures (see
    /// the module docs) and re-run the TypeScript tests.
    #[test]
    fn committed_fixtures_match_the_engine() {
        let committed = include_str!("../../../packages/core-wasm/test/fixtures/envelopes.json")
            .replace("\r\n", "\n");
        assert_eq!(
            committed,
            capture_pretty(),
            "packages/core-wasm/test/fixtures/envelopes.json is out of date"
        );
    }
}
