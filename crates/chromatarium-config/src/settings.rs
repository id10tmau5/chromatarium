// =============================================================================
// Name:             settings.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The typed settings model. These structs ARE the source
//                   of truth: the JSON Schema, the defaults file, the
//                   settings editor and the docs are all generated from them.
//                   Doc comments become the descriptions people see.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: validate.rs, schema.rs, ../../../config/chromatarium.schema.json
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The settings model.
//!
//! **Adding a setting:** add a field with a doc comment and a default, add
//! any range rules to `validate.rs`, then regenerate the schema and defaults
//! files (`chromatarium config schema --output config/chromatarium.schema.json`
//! and `chromatarium config init --file config/chromatarium.config.json --force`).
//! A test fails until both files match.
//!
//! Every struct uses `#[serde(default)]`, so a config file only needs the
//! settings it changes; everything else falls back to the defaults below.

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

/// The current settings format version. Bump it (and add a migration in
/// `validate.rs`) whenever a change would break older config files.
pub const CURRENT_SCHEMA_VERSION: u32 = 1;

/// Largest integer JavaScript can hold exactly (2^53 - 1). The web app
/// reads settings with `JSON.parse`, which silently rounds bigger numbers,
/// so integer settings must stay at or below this (D-032).
pub const MAX_SAFE_INTEGER: u64 = 9_007_199_254_740_991;

/// All Chromatarium settings.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
#[schemars(title = "Chromatarium settings")]
pub struct Settings {
    /// Optional path or URL of this file's JSON Schema, so editors such as
    /// VS Code can offer autocomplete and validation.
    #[serde(rename = "$schema", skip_serializing_if = "Option::is_none")]
    pub schema: Option<String>,
    /// Format version of this file. Managed automatically; do not edit.
    pub schema_version: u32,
    /// Look and layout.
    pub ui: UiSettings,
    /// Animation and performance.
    pub motion: MotionSettings,
    /// Color codes, copying and exporting.
    pub output: OutputSettings,
    /// Guided tutorials.
    pub tutorial: TutorialSettings,
    /// Privacy and storage. Everything here is off by default.
    pub privacy: PrivacySettings,
    /// Demo mode (the self-running showcase used for recordings).
    pub demo: DemoSettings,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            schema: None,
            schema_version: CURRENT_SCHEMA_VERSION,
            ui: UiSettings::default(),
            motion: MotionSettings::default(),
            output: OutputSettings::default(),
            tutorial: TutorialSettings::default(),
            privacy: PrivacySettings::default(),
            demo: DemoSettings::default(),
        }
    }
}

/// Look and layout.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
pub struct UiSettings {
    /// Screen layout: observatory (calm, default), studio (dense, pro panels)
    /// or glass (full-screen 3D with floating panels).
    pub layout: Layout,
    /// Show the three-button layout switcher. The keyboard shortcut still
    /// works when hidden.
    pub show_layout_switcher: bool,
    /// Color theme. "chameleon" builds the interface colors from your
    /// chosen color, with readable contrast guaranteed.
    pub theme: Theme,
    /// Interface language.
    pub language: Language,
}

impl Default for UiSettings {
    fn default() -> Self {
        Self {
            layout: Layout::Observatory,
            show_layout_switcher: true,
            theme: Theme::System,
            language: Language::En,
        }
    }
}

/// Animation and performance.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
pub struct MotionSettings {
    /// Reduce motion: "system" follows your operating system setting.
    pub reduce_motion: SystemToggle,
    /// Skip the animated fly-through and jump straight to results.
    pub skip_animations: bool,
    /// Low-power mode: fewer particles, no blur, 30 fps cap. "auto" turns
    /// it on where the browser reports battery saver.
    pub low_power: AutoToggle,
}

impl Default for MotionSettings {
    fn default() -> Self {
        Self {
            reduce_motion: SystemToggle::System,
            skip_animations: false,
            low_power: AutoToggle::Auto,
        }
    }
}

/// Color codes, copying and exporting.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
pub struct OutputSettings {
    /// Letter case for hex codes.
    pub hex_case: HexCaseSetting,
    /// Which codes to show, in this order. At least one, no duplicates.
    pub formats: Vec<OutputFormat>,
    /// File format chosen first when exporting.
    pub default_export: ExportFormat,
}

impl Default for OutputSettings {
    fn default() -> Self {
        Self {
            hex_case: HexCaseSetting::Upper,
            formats: OutputFormat::ALL.to_vec(),
            default_export: ExportFormat::Md,
        }
    }
}

/// Guided tutorials.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
pub struct TutorialSettings {
    /// Show tutorial hints.
    pub enabled: bool,
    /// Which tutorial to show: basic or advanced.
    pub track: TutorialTrack,
    /// Last version whose features you have seen. Hints appear only for
    /// features newer than this. Format: MAJOR.MINOR.PATCH.
    pub last_seen_version: String,
}

impl Default for TutorialSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            track: TutorialTrack::Basic,
            last_seen_version: "0.0.0".to_owned(),
        }
    }
}

/// Privacy and storage. Everything here is off by default.
#[derive(Clone, Debug, PartialEq, Eq, Default, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
pub struct PrivacySettings {
    /// Keep settings in this browser between visits. When off, settings
    /// last only for the current session.
    pub remember_settings: bool,
    /// Send anonymous usage statistics to the host's self-hosted analytics.
    /// Only works in builds compiled with an analytics adapter.
    pub telemetry: bool,
    /// Let Glyph load fonts from Google Fonts. This sends your IP address
    /// to Google; bundled fonts work without it.
    pub allow_google_fonts: bool,
}

/// Demo mode (the self-running showcase used for recordings).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
pub struct DemoSettings {
    /// Random seed. The same seed always plays the same colors, so
    /// recordings are repeatable. 0 to 9007199254740991.
    #[schemars(range(min = 0, max = 9_007_199_254_740_991_u64))]
    pub seed: u64,
    /// Layout used while the demo runs.
    pub layout: Layout,
    /// How many colors the demo visits (1 to 20).
    #[schemars(range(min = 1, max = 20))]
    pub color_count: u8,
}

impl Default for DemoSettings {
    fn default() -> Self {
        Self {
            seed: 1,
            layout: Layout::Glass,
            color_count: 5,
        }
    }
}

// ---- Enumerations ----------------------------------------------------------------

/// A screen layout (D-008).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum Layout {
    /// Calm, dark stage with one side panel (default).
    Observatory,
    /// Dense panels, faders and a status bar.
    Studio,
    /// Full-screen 3D with translucent floating panels.
    Glass,
}

/// A color theme.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    /// Follow the operating system.
    System,
    /// Always light.
    Light,
    /// Always dark.
    Dark,
    /// Built from your chosen color.
    Chameleon,
}

/// Interface language. English only in 0.0.1; more arrive with translations.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    /// English.
    En,
}

/// On, off, or follow the operating system.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum SystemToggle {
    /// Follow the operating system setting.
    System,
    /// Always on.
    On,
    /// Always off.
    Off,
}

/// On, off, or decide automatically.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum AutoToggle {
    /// Decide automatically.
    Auto,
    /// Always on.
    On,
    /// Always off.
    Off,
}

/// Hex code letter case.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum HexCaseSetting {
    /// `#3A7F8C`.
    Upper,
    /// `#3a7f8c`.
    Lower,
}

/// A color code shown in the output panel.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub enum OutputFormat {
    /// Hex code.
    Hex,
    /// `rgb()`.
    Rgb,
    /// `hsl()`.
    Hsl,
    /// HSV.
    Hsv,
    /// `oklch()`.
    Oklch,
    /// `oklab()`.
    Oklab,
    /// CIELAB.
    Cielab,
    /// `color(display-p3 ...)`.
    DisplayP3,
    /// Approximate CMYK.
    Cmyk,
    /// Nearest ANSI 256-color index.
    Ansi256,
    /// Nearest ANSI 16-color index.
    Ansi16,
    /// Terminal escape sequences.
    Escape,
    /// Nearest name and description.
    Name,
}

impl OutputFormat {
    /// Every format, in the default display order.
    pub const ALL: [Self; 13] = [
        Self::Hex,
        Self::Rgb,
        Self::Hsl,
        Self::Hsv,
        Self::Oklch,
        Self::Oklab,
        Self::Cielab,
        Self::DisplayP3,
        Self::Cmyk,
        Self::Ansi256,
        Self::Ansi16,
        Self::Escape,
        Self::Name,
    ];
}

/// Export file format.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    /// Plain text (`.txt`).
    Txt,
    /// Markdown (`.md`).
    Md,
    /// JSON (`.json`).
    Json,
}

/// Which tutorial to show.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum TutorialTrack {
    /// The essentials.
    Basic,
    /// Every feature, including power-user ones.
    Advanced,
}
