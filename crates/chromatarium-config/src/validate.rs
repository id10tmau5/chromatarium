// =============================================================================
// Name:             validate.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Loading and validating settings text: size limit, JSON
//                   syntax, forbidden keys, schema version and migration,
//                   strict typed parsing, then the range and consistency
//                   rules that types alone can't express.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: settings.rs, error.rs, path.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Settings loading pipeline.
//!
//! ```text
//! text ─► size check ─► JSON syntax ─► forbidden keys ─► version + migrate
//!      ─► typed parse (unknown keys and wrong types rejected) ─► rules ─► Settings
//! ```
//!
//! Each stage stops at the first problem it can't recover from, except the
//! final rules stage, which collects every issue so one run shows them all.

use std::collections::HashSet;

use serde_json::Value;

use crate::error::ConfigError;
use crate::settings::{CURRENT_SCHEMA_VERSION, Settings};

/// Largest settings file accepted, in bytes. A full settings file is about
/// 1 KB, so 64 KiB is generous while still bounding work on hostile input.
pub const MAX_CONFIG_BYTES: usize = 64 * 1024;

/// Keys rejected anywhere in a settings file. They are harmless to Rust,
/// but the web app reads the same files in JavaScript, where they can
/// change object prototypes ("prototype pollution").
pub const FORBIDDEN_KEYS: [&str; 3] = ["__proto__", "constructor", "prototype"];

/// Longest allowed `$schema` reference.
const MAX_SCHEMA_REF_LENGTH: usize = 512;

/// Parses and fully validates settings text.
///
/// # Errors
///
/// Returns the first blocking [`ConfigError`], or [`ConfigError::Invalid`]
/// listing every rule that was broken.
pub fn parse_settings(text: &str) -> Result<Settings, ConfigError> {
    let value = parse_json_value(text)?;
    let settings: Settings = serde_json::from_value(value).map_err(ConfigError::from)?;
    check_rules(&settings)?;
    Ok(settings)
}

/// Runs the pipeline up to (and including) migration, returning the raw
/// JSON value. Reusable by the dotted-key editor, which works on the file's
/// own contents rather than the full effective settings.
///
/// # Errors
///
/// Returns a [`ConfigError`] for size, syntax, forbidden-key or version problems.
pub fn parse_json_value(text: &str) -> Result<Value, ConfigError> {
    if text.len() > MAX_CONFIG_BYTES {
        return Err(ConfigError::TooLarge {
            bytes: text.len(),
            max: MAX_CONFIG_BYTES,
        });
    }
    // A UTF-8 byte-order mark (added by some Windows editors) is not JSON.
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let mut value: Value = serde_json::from_str(text)?;
    if !value.is_object() {
        return Err(ConfigError::NotAnObject);
    }
    reject_forbidden_keys(&value)?;
    let version = read_schema_version(&value)?;
    migrate(&mut value, version);
    Ok(value)
}

/// Walks every object in the value and rejects [`FORBIDDEN_KEYS`].
fn reject_forbidden_keys(value: &Value) -> Result<(), ConfigError> {
    match value {
        Value::Object(map) => {
            for (key, child) in map {
                if FORBIDDEN_KEYS.contains(&key.as_str()) {
                    return Err(ConfigError::ForbiddenKey { key: key.clone() });
                }
                reject_forbidden_keys(child)?;
            }
            Ok(())
        }
        Value::Array(items) => items.iter().try_for_each(reject_forbidden_keys),
        _ => Ok(()),
    }
}

/// Reads `schemaVersion`. Missing means "current" (a file holding only a
/// few overrides is valid); anything else must be an integer from 1 up to
/// the newest version this build understands.
fn read_schema_version(value: &Value) -> Result<u32, ConfigError> {
    let Some(raw) = value.get("schemaVersion") else {
        return Ok(CURRENT_SCHEMA_VERSION);
    };
    let found = raw
        .as_u64()
        .filter(|v| *v >= 1)
        .ok_or(ConfigError::InvalidSchemaVersion)?;
    if found > u64::from(CURRENT_SCHEMA_VERSION) {
        return Err(ConfigError::NewerSchemaVersion {
            found,
            newest: CURRENT_SCHEMA_VERSION,
        });
    }
    u32::try_from(found).map_err(|_| ConfigError::InvalidSchemaVersion)
}

/// Upgrades an older settings layout to the current one, one version at a
/// time. Version 1 is the first format, so there is nothing to migrate yet.
///
/// When version 2 arrives, add a step here, for example:
/// `if version < 2 { rename ui.foo to ui.bar; }`, then set the version.
fn migrate(value: &mut Value, version: u32) {
    if version < CURRENT_SCHEMA_VERSION
        && let Some(map) = value.as_object_mut()
    {
        map.insert(
            "schemaVersion".to_owned(),
            Value::from(CURRENT_SCHEMA_VERSION),
        );
    }
}

/// Rules that types can't express. Collects every problem before returning.
fn check_rules(settings: &Settings) -> Result<(), ConfigError> {
    let mut issues = Vec::new();

    if let Some(reference) = &settings.schema
        && (reference.is_empty() || reference.chars().count() > MAX_SCHEMA_REF_LENGTH)
    {
        issues.push(format!(
            "\"$schema\" must be 1 to {MAX_SCHEMA_REF_LENGTH} characters"
        ));
    }
    if settings.output.formats.is_empty() {
        issues
            .push("output.formats must list at least one format, for example [\"hex\"]".to_owned());
    }
    let mut seen = HashSet::new();
    for format in &settings.output.formats {
        if !seen.insert(format) {
            issues.push(format!(
                "output.formats lists {format:?} more than once; keep each format once"
            ));
        }
    }
    if chromatarium_core::parse_three_part_version(&settings.tutorial.last_seen_version).is_none() {
        issues.push(format!(
            "tutorial.lastSeenVersion must look like 1.2.3, but is \"{}\"",
            settings.tutorial.last_seen_version
        ));
    }
    if settings.demo.seed > crate::settings::MAX_SAFE_INTEGER {
        issues.push(format!(
            "demo.seed must be at most {} (the largest number a browser stores exactly), but is {}",
            crate::settings::MAX_SAFE_INTEGER,
            settings.demo.seed
        ));
    }
    if !(1..=20).contains(&settings.demo.color_count) {
        issues.push(format!(
            "demo.colorCount must be between 1 and 20, but is {}",
            settings.demo.color_count
        ));
    }

    if issues.is_empty() {
        Ok(())
    } else {
        Err(ConfigError::Invalid(issues))
    }
}

#[cfg(test)]
mod tests {
    use super::{MAX_CONFIG_BYTES, parse_settings};
    use crate::error::ConfigError;
    use crate::settings::{Layout, Settings};

    #[test]
    fn empty_object_gives_defaults() {
        assert_eq!(parse_settings("{}").unwrap(), Settings::default());
        assert_eq!(parse_settings("\u{feff}{}").unwrap(), Settings::default());
    }

    #[test]
    fn partial_files_override_only_what_they_set() {
        let s = parse_settings(r#"{ "ui": { "layout": "studio" } }"#).unwrap();
        assert_eq!(s.ui.layout, Layout::Studio);
        assert!(
            s.ui.show_layout_switcher,
            "untouched settings keep their defaults"
        );
    }

    #[test]
    fn rejects_structural_problems() {
        assert!(matches!(
            parse_settings("[]"),
            Err(ConfigError::NotAnObject)
        ));
        assert!(matches!(
            parse_settings("{ nope"),
            Err(ConfigError::Json { line: 1, .. })
        ));
        assert!(matches!(
            parse_settings(r#"{"ui":{"__proto__":{}}}"#),
            Err(ConfigError::ForbiddenKey { .. })
        ));
        assert!(matches!(
            parse_settings(r#"{"constructor":1}"#),
            Err(ConfigError::ForbiddenKey { .. })
        ));
        let huge = format!("{{\"x\":\"{}\"}}", "a".repeat(MAX_CONFIG_BYTES));
        assert!(matches!(
            parse_settings(&huge),
            Err(ConfigError::TooLarge { .. })
        ));
    }

    #[test]
    fn rejects_bad_versions() {
        assert!(matches!(
            parse_settings(r#"{"schemaVersion":0}"#),
            Err(ConfigError::InvalidSchemaVersion)
        ));
        assert!(matches!(
            parse_settings(r#"{"schemaVersion":"1"}"#),
            Err(ConfigError::InvalidSchemaVersion)
        ));
        assert!(matches!(
            parse_settings(r#"{"schemaVersion":99}"#),
            Err(ConfigError::NewerSchemaVersion { .. })
        ));
    }

    #[test]
    fn rejects_unknown_keys_and_wrong_types() {
        let err = parse_settings(r#"{"ui":{"layot":"studio"}}"#).unwrap_err();
        assert!(err.to_string().contains("layot"), "{err}");
        assert!(matches!(
            parse_settings(r#"{"ui":{"layout":"neon"}}"#),
            Err(ConfigError::Json { .. })
        ));
        assert!(matches!(
            parse_settings(r#"{"demo":{"colorCount":-1}}"#),
            Err(ConfigError::Json { .. })
        ));
    }

    #[test]
    fn collects_every_rule_violation() {
        let text = r#"{"output":{"formats":["hex","hex"]},"tutorial":{"lastSeenVersion":"v1"},"demo":{"colorCount":50}}"#;
        match parse_settings(text) {
            Err(ConfigError::Invalid(issues)) => assert_eq!(issues.len(), 3, "{issues:?}"),
            other => panic!("expected three issues, got {other:?}"),
        }
        assert!(matches!(
            parse_settings(r#"{"output":{"formats":[]}}"#),
            Err(ConfigError::Invalid(_))
        ));
    }

    #[test]
    fn seeds_stay_javascript_safe() {
        // 2^53 would be silently rounded by JSON.parse in the web app.
        assert!(matches!(
            parse_settings(r#"{"demo":{"seed":9007199254740992}}"#),
            Err(ConfigError::Invalid(_))
        ));
        assert!(parse_settings(r#"{"demo":{"seed":9007199254740991}}"#).is_ok());
    }
}
