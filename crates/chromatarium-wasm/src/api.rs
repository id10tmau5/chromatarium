// =============================================================================
// Name:             api.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Everything the web app can ask the engine, as plain Rust
//                   functions returning Result. Each validates its inputs
//                   (JavaScript can pass NaN, huge numbers or any string), so
//                   lib.rs only has to serialize the answers. Natively
//                   tested; compiled to WebAssembly unchanged.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: lib.rs, envelope.rs, chameleon.rs, plane.rs,
//                   ../../../packages/core-wasm/src/types.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The engine API.
//!
//! **Keep in sync** with `packages/core-wasm/src/types.ts`: every struct
//! serialized here has a matching TypeScript type there.

#![forbid(unsafe_code)]

use chromatarium_config::{ConfigError, MAX_CONFIG_BYTES, Settings, parse_settings, path};
use chromatarium_core::{
    Color, ColorReport, ContrastLevel, HexCase, InputKind, MAX_LIGHTS, Oklch, SplitMix64,
    contrast_level, contrast_ratio, format, mix_lights as core_mix_lights, parse_color_detailed,
    random_color, relative_luminance,
};
use serde::{Deserialize, Serialize};

use crate::chameleon::{self, ChameleonTheme};
use crate::envelope::ApiError;

/// Most random colors in one call.
pub const MAX_RANDOM_COUNT: u32 = 100;
/// Largest integer JavaScript represents exactly; seeds above it would be
/// rounded before they arrived (D-032).
pub const MAX_SAFE_SEED: f64 = 9_007_199_254_740_991.0;

/// Everything the web app shows for one color.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ColorInfo {
    /// The full report (every code, names, gamut flags, mirror colors).
    pub report: ColorReport,
    /// The displayable 8-bit color, as `[r, g, b]`.
    pub srgb8: [u8; 3],
    /// OKLCH of the color as requested (may be outside what screens show).
    pub oklch: Oklch,
    /// OKLCH of the displayable (gamut-mapped) color.
    pub display_oklch: Oklch,
    /// A CSS value safe to paint with, for example `rgb(58, 127, 140)`.
    pub css: String,
    /// WCAG relative luminance of the displayed color, 0–1.
    pub luminance: f64,
    /// Contrast against white, 1–21.
    pub contrast_white: f64,
    /// Contrast against black, 1–21.
    pub contrast_black: f64,
}

/// Result of a contrast check between two colors.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContrastInfo {
    /// The ratio, 1–21.
    pub ratio: f64,
    /// The WCAG level it reaches for text.
    pub level: ContrastLevel,
}

/// Seeded random colors, with the seed echoed back so results can be repeated.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RandomColors {
    /// The seed used.
    pub seed: f64,
    /// Hex codes, in order.
    pub colors: Vec<String>,
}

/// Export file formats.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ExportFormat {
    /// Plain text.
    Text,
    /// Markdown.
    Markdown,
    /// JSON.
    Json,
}

impl ExportFormat {
    /// Parses `txt`, `text`, `md` or `json`.
    ///
    /// # Errors
    ///
    /// [`ApiError`] for anything else.
    pub fn parse(name: &str) -> Result<Self, ApiError> {
        match name {
            "txt" | "text" => Ok(Self::Text),
            "md" => Ok(Self::Markdown),
            "json" => Ok(Self::Json),
            other => Err(ApiError::new(format!(
                "'{other}' is not an export format; use txt, md or json"
            ))),
        }
    }
}

/// Reusable: the hex case for a "lowercase?" flag.
fn case(lowercase: bool) -> HexCase {
    if lowercase {
        HexCase::Lower
    } else {
        HexCase::Upper
    }
}

/// Builds the info for an already-parsed color.
fn info(label: &str, kind: Option<InputKind>, color: Color, lowercase: bool) -> ColorInfo {
    let shown = color.to_srgb_gamut();
    let srgb8 = shown.to_srgb8();
    let white = Color::from_srgb8(chromatarium_core::Srgb8::new(255, 255, 255));
    let black = Color::from_srgb8(chromatarium_core::Srgb8::new(0, 0, 0));
    ColorInfo {
        report: ColorReport::new(label, kind, color, case(lowercase)),
        srgb8: [srgb8.r, srgb8.g, srgb8.b],
        oklch: color.to_oklch(),
        display_oklch: shown.to_oklch(),
        css: format::rgb(srgb8),
        luminance: relative_luminance(shown),
        contrast_white: contrast_ratio(shown, white),
        contrast_black: contrast_ratio(shown, black),
    }
}

/// Parses any color text and describes it.
///
/// # Errors
///
/// [`ApiError`] with the parser's explanation.
pub fn analyze(input: &str, lowercase: bool) -> Result<ColorInfo, ApiError> {
    let parsed = parse_color_detailed(input)?;
    Ok(info(input, Some(parsed.kind), parsed.color, lowercase))
}

/// Describes a color given as OKLCH numbers (from the picker's sliders).
/// The report's input label is the matching `oklch(...)` string, so it can
/// be exported and parsed back.
///
/// # Errors
///
/// [`ApiError`] if any number is out of range.
pub fn analyze_oklch(l: f64, c: f64, h: f64, lowercase: bool) -> Result<ColorInfo, ApiError> {
    if !(0.0..=1.0).contains(&l) {
        return Err(ApiError::new(format!(
            "lightness must be between 0 and 1, but is {l}"
        )));
    }
    if !(0.0..=0.5).contains(&c) {
        return Err(ApiError::new(format!(
            "chroma must be between 0 and 0.5, but is {c}"
        )));
    }
    if !h.is_finite() {
        return Err(ApiError::new("hue must be an ordinary number of degrees"));
    }
    let lch = Oklch {
        l,
        c,
        h: h.rem_euclid(360.0),
    };
    let color = Color::from_oklch(lch)?;
    Ok(info(
        &format::oklch(lch),
        Some(InputKind::Oklch),
        color,
        lowercase,
    ))
}

/// An export file's contents for one color.
///
/// # Errors
///
/// [`ApiError`] for an unknown format or unparseable color.
pub fn export(input: &str, format_name: &str, lowercase: bool) -> Result<String, ApiError> {
    let format = ExportFormat::parse(format_name)?;
    let parsed = parse_color_detailed(input)?;
    let report = ColorReport::new(input, Some(parsed.kind), parsed.color, case(lowercase));
    Ok(match format {
        ExportFormat::Text => report.to_text(),
        ExportFormat::Markdown => report.to_markdown(),
        ExportFormat::Json => serde_json::to_string_pretty(&report)? + "\n",
    })
}

/// Seeded random colors.
///
/// # Errors
///
/// [`ApiError`] if the seed isn't a whole number from 0 to 2^53 − 1, or
/// the count isn't 1–100.
pub fn random(seed: f64, count: u32) -> Result<RandomColors, ApiError> {
    if !(seed.is_finite() && seed.fract() == 0.0 && (0.0..=MAX_SAFE_SEED).contains(&seed)) {
        return Err(ApiError::new(format!(
            "the seed must be a whole number from 0 to {MAX_SAFE_SEED}, but is {seed}"
        )));
    }
    if !(1..=MAX_RANDOM_COUNT).contains(&count) {
        return Err(ApiError::new(format!(
            "count must be 1 to {MAX_RANDOM_COUNT}, but is {count}"
        )));
    }
    #[allow(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "seed was checked to be a whole number in 0..=2^53-1, which u64 holds exactly"
    )]
    let mut rng = SplitMix64::new(seed as u64);
    let colors = (0..count)
        .map(|_| random_color(&mut rng).to_srgb8().hex_upper())
        .collect();
    Ok(RandomColors { seed, colors })
}

/// Contrast between two colors given as text.
///
/// # Errors
///
/// [`ApiError`] if either color doesn't parse (the message says which).
pub fn contrast(a: &str, b: &str) -> Result<ContrastInfo, ApiError> {
    let first = parse_color_detailed(a).map_err(|e| ApiError::new(format!("first color: {e}")))?;
    let second =
        parse_color_detailed(b).map_err(|e| ApiError::new(format!("second color: {e}")))?;
    let ratio = contrast_ratio(first.color, second.color);
    Ok(ContrastInfo {
        ratio,
        level: contrast_level(ratio),
    })
}

/// The Chameleon theme for a color.
///
/// # Errors
///
/// [`ApiError`] if the color doesn't parse.
pub fn chameleon_theme(input: &str, dark: bool) -> Result<ChameleonTheme, ApiError> {
    let parsed = parse_color_detailed(input)?;
    Ok(chameleon::build(parsed.color, dark))
}

/// Converts a settings error into an [`ApiError`], keeping the issue list.
fn settings_error(error: ConfigError) -> ApiError {
    match error {
        ConfigError::Invalid(issues) => ApiError {
            message: issues.join("; "),
            issues,
        },
        other => ApiError::new(other.to_string()),
    }
}

/// Validates settings text and returns the complete effective settings.
///
/// # Errors
///
/// [`ApiError`] listing every problem.
pub fn validate_settings(text: &str) -> Result<Settings, ApiError> {
    parse_settings(text).map_err(settings_error)
}

/// The built-in default settings.
pub fn default_settings() -> Settings {
    Settings::default()
}

/// Every settable dotted key.
pub fn settings_keys() -> Vec<String> {
    path::known_keys()
}

/// Sets one setting in settings-file text, returning the new text.
///
/// # Errors
///
/// [`ApiError`] if the key or value is invalid (the text is unchanged).
pub fn settings_set(text: &str, key: &str, value: &str) -> Result<String, ApiError> {
    path::set(text, key, value).map_err(settings_error)
}

/// Removes one setting from settings-file text, returning the new text.
///
/// # Errors
///
/// [`ApiError`] if the key or file is invalid.
pub fn settings_unset(text: &str, key: &str) -> Result<String, ApiError> {
    path::unset(text, key).map_err(settings_error)
}

/// The largest settings text accepted, in bytes (shared with the web app so
/// it can refuse oversized files before sending them across).
pub fn max_settings_bytes() -> usize {
    MAX_CONFIG_BYTES
}

#[cfg(test)]
mod tests {
    use super::{
        analyze, analyze_oklch, chameleon_theme, contrast, export, random, settings_set,
        validate_settings,
    };

    #[test]
    fn analyze_reports_codes_and_display_values() {
        let info = analyze("teal", false).unwrap();
        assert_eq!(info.report.hex, "#008080");
        assert_eq!(info.srgb8, [0, 128, 128]);
        assert_eq!(info.css, "rgb(0, 128, 128)");
        assert!(info.contrast_white > 4.5);
        assert!(
            analyze("#12", false)
                .unwrap_err()
                .message
                .contains("3 or 6")
        );
        assert_eq!(analyze("teal", true).unwrap().report.hex, "#008080");
        assert_eq!(analyze("#ABCDEF", true).unwrap().report.hex, "#abcdef");
    }

    #[test]
    fn oklch_input_is_validated_and_labelled_for_round_trips() {
        let info = analyze_oklch(0.62796, 0.25768, 29.234, false).unwrap();
        assert_eq!(info.report.hex, "#FF0000");
        assert!(info.report.input.starts_with("oklch("));
        assert!(
            analyze(&info.report.input, false).is_ok(),
            "the label parses back"
        );
        assert!(analyze_oklch(1.2, 0.1, 0.0, false).is_err());
        assert!(analyze_oklch(0.5, -0.1, 0.0, false).is_err());
        assert!(analyze_oklch(0.5, 0.1, f64::NAN, false).is_err());
        // Negative hues wrap; the 1e-4 tolerance absorbs the published
        // OKLab matrices' 10-digit precision on the way through sRGB.
        let wrapped = analyze_oklch(0.5, 0.1, -30.0, false).unwrap();
        assert!(
            (wrapped.oklch.h - 330.0).abs() < 1e-4,
            "{}",
            wrapped.oklch.h
        );
    }

    #[test]
    fn wide_gamut_colors_paint_safely() {
        let info = analyze("color(display-p3 1 0 0)", false).unwrap();
        assert!(!info.report.in_srgb_gamut);
        assert!(
            info.display_oklch.c < info.oklch.c,
            "the display color was gamut-mapped"
        );
    }

    #[test]
    fn exports() {
        assert!(
            export("teal", "md", false)
                .unwrap()
                .starts_with("# Color report: teal")
        );
        assert!(export("teal", "txt", false).unwrap().contains("#008080"));
        let json: serde_json::Value =
            serde_json::from_str(&export("teal", "json", false).unwrap()).unwrap();
        assert_eq!(json["hex"], "#008080");
        assert!(export("teal", "pdf", false).is_err());
    }

    #[test]
    fn random_validates_seed_and_count() {
        let a = random(42.0, 3).unwrap();
        assert_eq!(a.colors.len(), 3);
        assert_eq!(a, random(42.0, 3).unwrap(), "same seed, same colors");
        for bad in [-1.0, 1.5, f64::NAN, f64::INFINITY, 9_007_199_254_740_992.0] {
            assert!(random(bad, 1).is_err(), "seed {bad}");
        }
        assert!(random(1.0, 0).is_err() && random(1.0, 101).is_err());
    }

    #[test]
    fn contrast_and_theme() {
        let black_white = contrast("black", "white").unwrap();
        assert!((black_white.ratio - 21.0).abs() < 1e-9);
        assert!(
            contrast("nope", "white")
                .unwrap_err()
                .message
                .starts_with("first color")
        );
        assert_eq!(chameleon_theme("teal", true).unwrap().tokens.len(), 8);
    }

    #[test]
    fn settings_round_trip_and_errors_keep_issues() {
        let text = settings_set("{}", "ui.layout", "studio").unwrap();
        assert_eq!(
            validate_settings(&text).unwrap().ui.layout,
            chromatarium_config::settings::Layout::Studio
        );
        let err =
            validate_settings(r#"{"output":{"formats":[]},"demo":{"colorCount":50}}"#).unwrap_err();
        assert_eq!(err.issues.len(), 2, "{err:?}");
        assert!(
            validate_settings(r#"{"__proto__":{}}"#)
                .unwrap_err()
                .message
                .contains("__proto__")
        );
    }
}

/// Longest light list accepted as JSON text (a few hundred bytes per light).
pub const MAX_LIGHTS_TEXT: usize = 8 * 1024;

/// One light for [`mix_lights`]: any color text and an intensity (0–4).
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LightInput {
    /// Color text, for example `"#FF0000"` or `"red"`.
    pub color: String,
    /// Brightness, 0 (off) to 4; 1 is full.
    pub intensity: f64,
}

/// The mixed light and whether it was too bright to show exactly.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LightMixInfo {
    /// The mix, described like any other color (gamut-mapped for display).
    pub info: ColorInfo,
    /// True when the lights add up to more than a screen can show.
    pub clipped: bool,
}

/// Mixes colored lights additively (Light Lab). `text` is a JSON array of
/// `{"color": "...", "intensity": n}`.
///
/// # Errors
///
/// [`ApiError`] for malformed JSON, too many lights, an unreadable color
/// (naming which light), or an intensity out of range.
pub fn mix_lights(text: &str, lowercase: bool) -> Result<LightMixInfo, ApiError> {
    if text.len() > MAX_LIGHTS_TEXT {
        return Err(ApiError::new(format!(
            "the light list is larger than {MAX_LIGHTS_TEXT} bytes"
        )));
    }
    let lights: Vec<LightInput> = serde_json::from_str(text)
        .map_err(|e| ApiError::new(format!("the light list isn't valid: {e}")))?;
    if lights.len() > MAX_LIGHTS {
        return Err(ApiError::new(format!(
            "at most {MAX_LIGHTS} lights can be mixed"
        )));
    }
    let mut parsed = Vec::with_capacity(lights.len());
    for (index, light) in lights.iter().enumerate() {
        let color = parse_color_detailed(&light.color)
            .map_err(|e| ApiError::new(format!("light {}: {e}", index + 1)))?
            .color;
        parsed.push((color, light.intensity));
    }
    let mix = core_mix_lights(&parsed).map_err(|e| ApiError::new(e.to_string()))?;
    let hex = mix.color.to_srgb_gamut().to_srgb8();
    let label = if lowercase {
        hex.hex_lower()
    } else {
        hex.hex_upper()
    };
    Ok(LightMixInfo {
        info: info(&label, None, mix.color, lowercase),
        clipped: mix.clipped,
    })
}

#[cfg(test)]
mod mix_tests {
    use super::mix_lights;

    #[test]
    fn mixes_and_explains_errors() {
        let mix = mix_lights(
            r##"[{"color":"red","intensity":1},{"color":"#00FF00","intensity":1}]"##,
            false,
        )
        .unwrap();
        assert_eq!(mix.info.report.hex, "#FFFF00");
        assert!(!mix.clipped);
        assert_eq!(mix_lights("[]", false).unwrap().info.report.hex, "#000000");
        let bad = mix_lights(
            r#"[{"color":"red","intensity":1},{"color":"nope","intensity":1}]"#,
            false,
        )
        .unwrap_err();
        assert!(bad.message.contains("light 2"), "{}", bad.message);
        assert!(mix_lights(r#"[{"color":"red","intensity":9}]"#, false).is_err());
        assert!(mix_lights(r#"[{"color":"red","intensity":1,"extra":1}]"#, false).is_err());
        assert!(mix_lights("not json", false).is_err());
        assert!(mix_lights(&"x".repeat(10_000), false).is_err());
    }
}
