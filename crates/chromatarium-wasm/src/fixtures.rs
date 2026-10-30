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
    engine_version, export_color, max_settings_bytes, mix_lights, random_colors, settings_keys,
    settings_set, settings_unset, validate_settings,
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
        "mixLights": mix_lights(r#"[{"color":"red","intensity":1},{"color":"blue","intensity":0.5}]"#, false),
        "mixLightsBad": mix_lights(r#"[{"color":"nope","intensity":1}]"#, false),
    })
}

/// The fixtures as pretty JSON with a trailing newline (the committed form).
pub fn capture_pretty() -> String {
    serde_json::to_string_pretty(&capture()).unwrap_or_default() + "\n"
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::capture;

    /// Largest relative difference allowed between two numbers. Each
    /// platform's math library (`cbrt`, `atan2`, `powf`) may differ in the
    /// last bit or two, so Windows and macOS don't print the exact digits
    /// Linux does; anything beyond float noise is a real change.
    const RELATIVE_TOLERANCE: f64 = 1e-9;

    /// Envelopes are JSON inside a JSON string; decode them so their
    /// numbers can be compared as numbers.
    fn decode(value: &Value) -> Value {
        match value {
            Value::String(text) => serde_json::from_str::<Value>(text)
                .ok()
                .filter(|inner| inner.is_object() || inner.is_array())
                .map_or_else(|| value.clone(), |inner| decode(&inner)),
            Value::Array(items) => Value::Array(items.iter().map(decode).collect()),
            Value::Object(map) => {
                Value::Object(map.iter().map(|(k, v)| (k.clone(), decode(v))).collect())
            }
            other => other.clone(),
        }
    }

    /// Structural equality with float tolerance; returns the first
    /// differing path, if any.
    fn first_difference(path: &str, a: &Value, b: &Value) -> Option<String> {
        match (a, b) {
            (Value::Number(x), Value::Number(y)) => {
                let (x, y) = (
                    x.as_f64().unwrap_or(f64::NAN),
                    y.as_f64().unwrap_or(f64::NAN),
                );
                let scale = x.abs().max(y.abs()).max(1.0);
                ((x - y).abs() > RELATIVE_TOLERANCE * scale).then(|| format!("{path}: {x} vs {y}"))
            }
            (Value::Array(xs), Value::Array(ys)) => {
                if xs.len() != ys.len() {
                    return Some(format!("{path}: length {} vs {}", xs.len(), ys.len()));
                }
                xs.iter()
                    .zip(ys)
                    .enumerate()
                    .find_map(|(i, (x, y))| first_difference(&format!("{path}[{i}]"), x, y))
            }
            (Value::Object(xs), Value::Object(ys)) => {
                let mut keys: Vec<&String> = xs.keys().chain(ys.keys()).collect();
                keys.sort();
                keys.dedup();
                keys.into_iter().find_map(|k| match (xs.get(k), ys.get(k)) {
                    (Some(x), Some(y)) => first_difference(&format!("{path}.{k}"), x, y),
                    _ => Some(format!("{path}.{k}: present on one side only")),
                })
            }
            _ => (a != b).then(|| format!("{path}: {a} vs {b}")),
        }
    }

    /// If this fails after changing an export, regenerate the fixtures (see
    /// the module docs) and re-run the TypeScript tests.
    #[test]
    fn committed_fixtures_match_the_engine() {
        let committed: Value = serde_json::from_str(include_str!(
            "../../../packages/core-wasm/test/fixtures/envelopes.json"
        ))
        .unwrap_or(Value::Null);
        let difference = first_difference("fixtures", &decode(&committed), &decode(&capture()));
        assert!(
            difference.is_none(),
            "packages/core-wasm/test/fixtures/envelopes.json is out of date at {}",
            difference.unwrap_or_default()
        );
    }

    /// The comparison itself must catch real changes but allow float noise.
    #[test]
    fn comparison_tolerates_only_float_noise() {
        let a = serde_json::json!({ "x": 0.1 + 0.2, "s": "{\"ok\":true,\"value\":[1.0]}" });
        let b = serde_json::json!({ "x": 0.3, "s": "{\"ok\":true,\"value\":[1.0]}" });
        let c = serde_json::json!({ "x": 0.3001, "s": "{\"ok\":true,\"value\":[1.0]}" });
        assert!(first_difference("t", &decode(&a), &decode(&b)).is_none());
        assert!(first_difference("t", &decode(&a), &decode(&c)).is_some());
    }
}
