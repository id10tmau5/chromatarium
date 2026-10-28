// =============================================================================
// Name:             lib.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The WebAssembly exports. Each function is a one-line
//                   wrapper that calls api.rs and serializes the result, so
//                   all logic stays in natively tested code. Names are
//                   camelCase on the JavaScript side.
// Requirements:     Rust 1.85+ (edition 2024), wasm-bindgen 0.2.129
// Associated Files: api.rs, envelope.rs, chameleon.rs, plane.rs, cloud.rs, fixtures.rs,
//                   ../../../packages/core-wasm/src/wasm-engine.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! # chromatarium-wasm
//!
//! WebAssembly bindings for the Chromatarium web app.
//!
//! Every value crosses the boundary as a string, number, boolean or byte
//! array. Fallible calls return a JSON envelope string (see
//! [`envelope::to_envelope`]) that `packages/core-wasm` parses and checks.
//!
//! This is the only module allowed to contain `unsafe`, and only because
//! the `#[wasm_bindgen]` macro generates it (D-027).

pub mod api;
pub mod chameleon;
pub mod cloud;
pub mod envelope;
pub mod fixtures;
pub mod plane;

use wasm_bindgen::prelude::wasm_bindgen;

use crate::envelope::to_envelope;

/// The engine version, for example `"0.0.1"`.
#[wasm_bindgen(js_name = engineVersion)]
pub fn engine_version() -> String {
    chromatarium_core::VERSION.to_owned()
}

/// Envelope with a `ColorInfo` for any color text.
#[wasm_bindgen(js_name = analyzeColor)]
pub fn analyze_color(input: &str, lowercase: bool) -> String {
    to_envelope(api::analyze(input, lowercase))
}

/// Envelope with a `ColorInfo` for OKLCH numbers.
#[wasm_bindgen(js_name = analyzeOklch)]
pub fn analyze_oklch(l: f64, c: f64, h: f64, lowercase: bool) -> String {
    to_envelope(api::analyze_oklch(l, c, h, lowercase))
}

/// Envelope with an export file's text (`txt`, `md` or `json`).
#[wasm_bindgen(js_name = exportColor)]
pub fn export_color(input: &str, format: &str, lowercase: bool) -> String {
    to_envelope(api::export(input, format, lowercase))
}

/// Envelope with seeded random colors.
#[wasm_bindgen(js_name = randomColors)]
pub fn random_colors(seed: f64, count: u32) -> String {
    to_envelope(api::random(seed, count))
}

/// Envelope with the WCAG contrast between two colors.
#[wasm_bindgen(js_name = contrastBetween)]
pub fn contrast_between(a: &str, b: &str) -> String {
    to_envelope(api::contrast(a, b))
}

/// Envelope with the Chameleon theme tokens for a color.
#[wasm_bindgen(js_name = chameleonTheme)]
pub fn chameleon_theme(input: &str, dark: bool) -> String {
    to_envelope(api::chameleon_theme(input, dark))
}

/// RGBA bytes of the hue × chroma plane, or an empty array if any
/// parameter is invalid (the TypeScript wrapper checks parameters first and
/// treats an empty result as an error).
#[wasm_bindgen(js_name = planeRgba)]
pub fn plane_rgba(lightness: f64, width: u32, height: u32, max_chroma: f64) -> Vec<u8> {
    plane::Plane::new(lightness, width, height, max_chroma)
        .map(|p| p.render())
        .unwrap_or_default()
}

/// The sRGB color space sampled `steps`³ times, as `[L, a, b, r, g, b]`
/// per point (empty when `steps` is out of range).
#[wasm_bindgen(js_name = gamutCloud)]
pub fn gamut_cloud(steps: u32) -> Vec<f32> {
    cloud::gamut_cloud(steps).unwrap_or_default()
}

/// Envelope with the additive mix of colored lights (Light Lab).
#[wasm_bindgen(js_name = mixLights)]
pub fn mix_lights(text: &str, lowercase: bool) -> String {
    to_envelope(api::mix_lights(text, lowercase))
}

/// Envelope with the complete effective settings for settings text.
#[wasm_bindgen(js_name = validateSettings)]
pub fn validate_settings(text: &str) -> String {
    to_envelope(api::validate_settings(text))
}

/// Envelope with the default settings (always `ok`).
#[wasm_bindgen(js_name = defaultSettings)]
pub fn default_settings() -> String {
    to_envelope(Ok::<_, envelope::ApiError>(api::default_settings()))
}

/// Envelope with every settable dotted key.
#[wasm_bindgen(js_name = settingsKeys)]
pub fn settings_keys() -> String {
    to_envelope(Ok::<_, envelope::ApiError>(api::settings_keys()))
}

/// Envelope with settings text after setting one key.
#[wasm_bindgen(js_name = settingsSet)]
pub fn settings_set(text: &str, key: &str, value: &str) -> String {
    to_envelope(api::settings_set(text, key, value))
}

/// Envelope with settings text after removing one key.
#[wasm_bindgen(js_name = settingsUnset)]
pub fn settings_unset(text: &str, key: &str) -> String {
    to_envelope(api::settings_unset(text, key))
}

/// The largest settings text accepted, in bytes.
#[wasm_bindgen(js_name = maxSettingsBytes)]
pub fn max_settings_bytes() -> u32 {
    u32::try_from(api::max_settings_bytes()).unwrap_or(u32::MAX)
}

#[cfg(test)]
mod tests {
    use super::{analyze_color, plane_rgba, settings_keys};

    #[test]
    fn wrappers_return_envelopes() {
        let ok: serde_json::Value = serde_json::from_str(&analyze_color("teal", false)).unwrap();
        assert_eq!(ok["ok"], true);
        assert_eq!(ok["value"]["report"]["hex"], "#008080");
        let err: serde_json::Value = serde_json::from_str(&analyze_color("#12", false)).unwrap();
        assert_eq!(err["ok"], false);
        assert!(err["error"].as_str().unwrap().contains("3 or 6"));
        let keys: serde_json::Value = serde_json::from_str(&settings_keys()).unwrap();
        assert!(keys["value"].as_array().unwrap().len() > 10);
    }

    #[test]
    fn invalid_plane_is_empty() {
        assert!(plane_rgba(2.0, 10, 10, 0.3).is_empty());
        assert_eq!(plane_rgba(0.5, 4, 2, 0.3).len(), 32);
    }
}
