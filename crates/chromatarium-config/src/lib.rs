// =============================================================================
// Name:             lib.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Crate root for chromatarium-config: re-exports the
//                   settings model, validation, dotted-key editing and JSON
//                   Schema generation, and holds the drift tests that keep
//                   the committed schema and defaults files in sync.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: settings.rs, validate.rs, path.rs, error.rs, file.rs,
//                   ../../../config/chromatarium.schema.json,
//                   ../../../config/chromatarium.config.json
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! # chromatarium-config
//!
//! The single definition of every Chromatarium setting (D-009).
//!
//! * [`Settings`] and its parts are the source of truth.
//! * [`parse_settings`] loads and fully validates a settings file.
//! * [`path`] edits individual settings by dotted key (`ui.layout`).
//! * [`schema_json`] generates the JSON Schema the web app and editors use.
//! * [`file`](mod@file) reads and writes settings files safely (CLI and local server).
//!
//! Settings files may be partial: only the settings that differ from the
//! defaults need to be present.

pub mod error;
pub mod file;
pub mod path;
pub mod settings;
pub mod validate;

pub use error::ConfigError;
pub use settings::{CURRENT_SCHEMA_VERSION, Settings};
pub use validate::{FORBIDDEN_KEYS, MAX_CONFIG_BYTES, parse_settings};

/// Relative path from the repository root to the committed schema file.
pub const SCHEMA_FILE: &str = "config/chromatarium.schema.json";
/// Relative path from the repository root to the committed defaults file.
pub const DEFAULTS_FILE: &str = "config/chromatarium.config.json";
/// The `$schema` reference written into generated settings files.
pub const SCHEMA_REFERENCE: &str = "./chromatarium.schema.json";

/// The JSON Schema for settings files, as pretty JSON with a trailing newline.
///
/// # Errors
///
/// Returns [`ConfigError::Json`] if serialization fails (not expected).
pub fn schema_json() -> Result<String, ConfigError> {
    let schema = schemars::schema_for!(Settings);
    let value = serde_json::to_value(&schema).map_err(ConfigError::from)?;
    path::to_pretty_json(&value)
}

/// A complete settings file holding every default, with a `$schema`
/// reference so editors can validate it.
///
/// # Errors
///
/// Returns [`ConfigError::Json`] if serialization fails (not expected).
pub fn defaults_json() -> Result<String, ConfigError> {
    let settings = Settings {
        schema: Some(SCHEMA_REFERENCE.to_owned()),
        ..Settings::default()
    };
    let value = serde_json::to_value(&settings).map_err(ConfigError::from)?;
    path::to_pretty_json(&value)
}

#[cfg(test)]
mod tests {
    use super::{defaults_json, parse_settings, schema_json};

    /// The committed schema must match what the code generates. If this
    /// fails after changing settings.rs, regenerate it with:
    /// `cargo run -p chromatarium-cli -- config schema --output config/chromatarium.schema.json --force`
    #[test]
    fn committed_schema_is_up_to_date() {
        let committed =
            include_str!("../../../config/chromatarium.schema.json").replace("\r\n", "\n");
        assert_eq!(
            committed,
            schema_json().unwrap(),
            "config/chromatarium.schema.json is out of date"
        );
    }

    /// The committed defaults file must match the code's defaults. Regenerate with:
    /// `cargo run -p chromatarium-cli -- config init --file config/chromatarium.config.json --force`
    #[test]
    fn committed_defaults_are_up_to_date() {
        let committed =
            include_str!("../../../config/chromatarium.config.json").replace("\r\n", "\n");
        assert_eq!(
            committed,
            defaults_json().unwrap(),
            "config/chromatarium.config.json is out of date"
        );
        assert!(parse_settings(&committed).is_ok());
    }
}
