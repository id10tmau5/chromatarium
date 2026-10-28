// =============================================================================
// Name:             path.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Dotted-key access to settings ("ui.layout"): list every
//                   key, read effective values, set and unset values in a
//                   settings file, with typo suggestions. Every edit is
//                   re-validated before it is returned.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: validate.rs, settings.rs, ../../chromatarium-core/src/suggest.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Dotted-key editing.
//!
//! Edits apply to the file's own contents, not the full effective settings,
//! so a file that only overrides two settings still only contains two
//! settings after `set`. That keeps hand-written files readable.

use serde_json::{Map, Value};

use crate::error::ConfigError;
use crate::settings::Settings;
use crate::validate::{parse_json_value, parse_settings};

/// Keys that are managed automatically and can't be set by hand.
const READ_ONLY_KEYS: [&str; 1] = ["schemaVersion"];

/// Every settable leaf key, in file order (for example `ui.layout`).
#[must_use]
pub fn known_keys() -> Vec<String> {
    let mut keys = Vec::new();
    if let Ok(defaults) = serde_json::to_value(Settings::default()) {
        collect_leaf_keys(&defaults, "", &mut keys);
    }
    keys
}

/// Recursively collects dotted paths of non-object values.
fn collect_leaf_keys(value: &Value, prefix: &str, keys: &mut Vec<String>) {
    match value {
        Value::Object(map) => {
            for (name, child) in map {
                let path = if prefix.is_empty() {
                    name.clone()
                } else {
                    format!("{prefix}.{name}")
                };
                collect_leaf_keys(child, &path, keys);
            }
        }
        _ => keys.push(prefix.to_owned()),
    }
}

/// Confirms a key names a real setting, suggesting the closest one if not.
fn check_known(key: &str) -> Result<(), ConfigError> {
    let keys = known_keys();
    if keys.iter().any(|k| k == key) {
        return Ok(());
    }
    let suggestion =
        chromatarium_core::suggest::closest_match(key, keys.iter().map(String::as_str))
            .map(str::to_owned);
    Err(ConfigError::UnknownKey {
        key: key.to_owned(),
        suggestion,
    })
}

/// Reads the effective value of a setting (the file's value, or the default).
///
/// # Errors
///
/// Returns [`ConfigError::UnknownKey`] for keys that aren't settings.
pub fn get(settings: &Settings, key: &str) -> Result<Value, ConfigError> {
    check_known(key)?;
    let all = serde_json::to_value(settings).map_err(ConfigError::from)?;
    Ok(all
        .pointer(&to_pointer(key))
        .cloned()
        .unwrap_or(Value::Null))
}

/// Sets one setting in a settings file's text and returns the new text.
///
/// `raw_value` is read as JSON when it parses (`true`, `5`, `"x"`, `["hex"]`)
/// and otherwise as a plain string, so `studio` and `"studio"` both work.
///
/// # Errors
///
/// Returns a [`ConfigError`] if the key is unknown or read-only, or if the
/// resulting file would not validate (the original text is never modified).
pub fn set(file_text: &str, key: &str, raw_value: &str) -> Result<String, ConfigError> {
    if READ_ONLY_KEYS.contains(&key) {
        return Err(ConfigError::ReadOnlyKey {
            key: key.to_owned(),
        });
    }
    check_known(key)?;
    let mut file = parse_json_value(file_text)?;
    let new_value = serde_json::from_str::<Value>(raw_value)
        .unwrap_or_else(|_| Value::String(raw_value.to_owned()));
    insert_at(&mut file, key, new_value);
    finish_edit(&file)
}

/// Removes one setting from a settings file's text (it returns to its
/// default) and returns the new text. Removing a key that isn't in the file
/// is not an error.
///
/// # Errors
///
/// Returns a [`ConfigError`] if the key is unknown or read-only, or the file is invalid.
pub fn unset(file_text: &str, key: &str) -> Result<String, ConfigError> {
    if READ_ONLY_KEYS.contains(&key) {
        return Err(ConfigError::ReadOnlyKey {
            key: key.to_owned(),
        });
    }
    check_known(key)?;
    let mut file = parse_json_value(file_text)?;
    remove_at(&mut file, key);
    finish_edit(&file)
}

/// Validates an edited file value and renders it as text.
fn finish_edit(file: &Value) -> Result<String, ConfigError> {
    let text = to_pretty_json(file)?;
    parse_settings(&text)?;
    Ok(text)
}

/// Pretty JSON (2-space indent) with a trailing newline.
///
/// # Errors
///
/// Returns [`ConfigError::Json`] if serialization fails (not expected for
/// plain JSON values).
pub fn to_pretty_json(value: &Value) -> Result<String, ConfigError> {
    let mut text = serde_json::to_string_pretty(value).map_err(ConfigError::from)?;
    text.push('\n');
    Ok(text)
}

/// Inserts a value at a dotted path, creating parent objects as needed.
/// Replaces any non-object found on the way (validation then decides
/// whether the result is acceptable).
fn insert_at(root: &mut Value, key: &str, value: Value) {
    let mut node = root;
    let parts: Vec<&str> = key.split('.').collect();
    let Some((last, parents)) = parts.split_last() else {
        return;
    };
    for part in parents {
        if !node.is_object() {
            *node = Value::Object(Map::new());
        }
        let Some(map) = node.as_object_mut() else {
            return;
        };
        node = map
            .entry((*part).to_owned())
            .or_insert_with(|| Value::Object(Map::new()));
    }
    if !node.is_object() {
        *node = Value::Object(Map::new());
    }
    if let Some(map) = node.as_object_mut() {
        map.insert((*last).to_owned(), value);
    }
}

/// Removes a dotted path, then removes any parent objects left empty.
fn remove_at(root: &mut Value, key: &str) {
    let parts: Vec<&str> = key.split('.').collect();
    remove_recursive(root, &parts);
}

/// Helper for [`remove_at`]: returns true when `node` became an empty object.
fn remove_recursive(node: &mut Value, parts: &[&str]) -> bool {
    let Some(map) = node.as_object_mut() else {
        return false;
    };
    match parts {
        [] => false,
        [last] => {
            map.remove(*last);
            map.is_empty()
        }
        [first, rest @ ..] => {
            let child_empty = map
                .get_mut(*first)
                .is_some_and(|child| remove_recursive(child, rest));
            if child_empty {
                map.remove(*first);
            }
            map.is_empty()
        }
    }
}

/// Converts `ui.layout` to the JSON Pointer `/ui/layout`, escaping `~` and
/// `/` as RFC 6901 requires.
fn to_pointer(key: &str) -> String {
    let mut pointer = String::with_capacity(key.len() + 1);
    for part in key.split('.') {
        pointer.push('/');
        pointer.push_str(&part.replace('~', "~0").replace('/', "~1"));
    }
    pointer
}

#[cfg(test)]
mod tests {
    use super::{get, known_keys, set, unset};
    use crate::error::ConfigError;
    use crate::settings::Settings;
    use serde_json::json;

    #[test]
    fn keys_cover_every_setting() {
        let keys = known_keys();
        assert!(keys.contains(&"ui.layout".to_owned()));
        assert!(keys.contains(&"demo.colorCount".to_owned()));
        assert!(keys.contains(&"output.formats".to_owned()));
        assert!(!keys.iter().any(|k| k == "ui"), "only leaf keys");
    }

    #[test]
    fn get_reads_effective_values() {
        assert_eq!(
            get(&Settings::default(), "ui.layout").unwrap(),
            json!("observatory")
        );
        assert!(matches!(
            get(&Settings::default(), "ui.layot"),
            Err(ConfigError::UnknownKey {
                suggestion: Some(_),
                ..
            })
        ));
    }

    #[test]
    fn set_keeps_files_minimal_and_validates() {
        let text = set("{}", "ui.layout", "studio").unwrap();
        assert_eq!(
            serde_json::from_str::<serde_json::Value>(&text).unwrap(),
            json!({"ui": {"layout": "studio"}})
        );
        let text = set(&text, "demo.colorCount", "7").unwrap();
        assert!(text.contains("\"colorCount\": 7"));
        assert!(
            set(&text, "ui.layout", "neon").is_err(),
            "invalid values are rejected"
        );
        assert!(matches!(
            set("{}", "schemaVersion", "2"),
            Err(ConfigError::ReadOnlyKey { .. })
        ));
    }

    #[test]
    fn unset_removes_and_prunes() {
        let text = set("{}", "ui.layout", "glass").unwrap();
        let text = unset(&text, "ui.layout").unwrap();
        assert_eq!(text.trim(), "{}");
        assert!(
            unset("{}", "ui.theme").is_ok(),
            "removing an absent key is fine"
        );
    }
}
