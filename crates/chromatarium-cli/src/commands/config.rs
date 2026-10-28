// =============================================================================
// Name:             config.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      `chromatarium config ...`: find, show, list, get, set,
//                   unset, reset, validate and initialize the settings file,
//                   and print or write its JSON Schema. Every change is
//                   validated before anything touches the disk.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: mod.rs, ../output.rs, ../../../chromatarium-config/src/lib.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The `config` command.

use std::path::{Path, PathBuf};

use chromatarium_config::{
    ConfigError, MAX_CONFIG_BYTES, SCHEMA_REFERENCE, Settings, defaults_json, parse_settings,
    path as keys, schema_json,
};
use serde_json::Value;

use crate::cli::{ConfigArgs, ConfigCommand};
use crate::exit::CliError;
use crate::output::{note, print, read_text_file, write_file_safely};

/// Settings file used when neither --file nor the environment variable is set.
const DEFAULT_FILE_NAME: &str = "chromatarium.config.json";
/// Environment variable that can point at the settings file.
const FILE_ENV_VAR: &str = "CHROMATARIUM_CONFIG";

/// Runs a `config` subcommand.
///
/// # Errors
///
/// Settings, file or output errors; see [`CliError`].
pub fn run(args: &ConfigArgs) -> Result<(), CliError> {
    let file = resolve_file(args.file.as_deref());
    match &args.command {
        ConfigCommand::Path => show_path(&file),
        ConfigCommand::Show { effective } => show(&file, *effective),
        ConfigCommand::Keys => list_keys(&file),
        ConfigCommand::Get { key } => get(&file, key),
        ConfigCommand::Set { key, value } => edit(
            &file,
            |text| keys::set(text, key, value),
            &format!("Set {key}"),
        ),
        ConfigCommand::Unset { key } => edit(
            &file,
            |text| keys::unset(text, key),
            &format!("Removed {key}"),
        ),
        ConfigCommand::Reset { force } => reset(&file, *force),
        ConfigCommand::Validate => validate(&file),
        ConfigCommand::Init { force } => init(&file, *force),
        ConfigCommand::Schema { output, force } => schema(output.as_deref(), *force),
    }
}

/// Picks the settings file: `--file`, then `$CHROMATARIUM_CONFIG`, then
/// `./chromatarium.config.json`.
fn resolve_file(explicit: Option<&Path>) -> PathBuf {
    if let Some(path) = explicit {
        return path.to_path_buf();
    }
    match std::env::var_os(FILE_ENV_VAR) {
        Some(value) if !value.is_empty() => PathBuf::from(value),
        _ => PathBuf::from(DEFAULT_FILE_NAME),
    }
}

/// Reusable: wraps a settings error with the file it concerns.
fn config_error(file: &Path, error: ConfigError) -> CliError {
    CliError::Config {
        path: Some(file.to_path_buf()),
        error,
    }
}

/// Reusable: the file's text, or `None` when it doesn't exist yet.
fn read_optional(file: &Path) -> Result<Option<String>, CliError> {
    if file.exists() {
        read_text_file(file, MAX_CONFIG_BYTES).map(Some)
    } else {
        Ok(None)
    }
}

/// Reusable: the effective settings (defaults when there's no file).
fn load_effective(file: &Path) -> Result<Settings, CliError> {
    match read_optional(file)? {
        Some(text) => parse_settings(&text).map_err(|e| config_error(file, e)),
        None => Ok(Settings::default()),
    }
}

/// `config path`.
fn show_path(file: &Path) -> Result<(), CliError> {
    let state = if file.exists() {
        "exists"
    } else {
        "not created yet; defaults are in use"
    };
    print(&format!("{} ({state})\n", file.display()))
}

/// `config show [--effective]`.
fn show(file: &Path, effective: bool) -> Result<(), CliError> {
    if effective {
        let settings = load_effective(file)?;
        let value = serde_json::to_value(&settings).map_err(|e| CliError::Output(e.to_string()))?;
        return print(&keys::to_pretty_json(&value).map_err(|e| config_error(file, e))?);
    }
    if let Some(text) = read_optional(file)? {
        return print(&text);
    }
    note(&format!(
        "{} doesn't exist yet; every setting uses its default.",
        file.display()
    ));
    Ok(())
}

/// `config keys`: every setting with its effective value.
fn list_keys(file: &Path) -> Result<(), CliError> {
    let settings = load_effective(file)?;
    let mut lines = Vec::new();
    for key in keys::known_keys() {
        let value = keys::get(&settings, &key).map_err(|e| config_error(file, e))?;
        lines.push(format!("{key} = {}", display_value(&value)));
    }
    print(&(lines.join("\n") + "\n"))
}

/// `config get KEY`.
fn get(file: &Path, key: &str) -> Result<(), CliError> {
    let settings = load_effective(file)?;
    let value = keys::get(&settings, key).map_err(|e| config_error(file, e))?;
    print(&format!("{}\n", display_value(&value)))
}

/// Strings print bare (`studio`); everything else prints as JSON.
fn display_value(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        other => other.to_string(),
    }
}

/// Shared by `set` and `unset`: applies an edit to the file's text (or an
/// empty file), and writes the result only if it validated.
fn edit<F>(file: &Path, apply: F, done_message: &str) -> Result<(), CliError>
where
    F: FnOnce(&str) -> Result<String, ConfigError>,
{
    let current = read_optional(file)?.unwrap_or_else(|| "{}".to_owned());
    let updated = apply(&current).map_err(|e| config_error(file, e))?;
    write_file_safely(file, &updated, true)?;
    note(&format!("{done_message} in {}", file.display()));
    Ok(())
}

/// `config reset --force`: back to a file with no overrides.
fn reset(file: &Path, force: bool) -> Result<(), CliError> {
    if !force {
        return Err(config_error(
            file,
            ConfigError::Invalid(vec![
                "reset discards every change; run again with --force to confirm".to_owned(),
            ]),
        ));
    }
    let minimal = serde_json::json!({ "$schema": SCHEMA_REFERENCE, "schemaVersion": chromatarium_config::CURRENT_SCHEMA_VERSION });
    let text = keys::to_pretty_json(&minimal).map_err(|e| config_error(file, e))?;
    write_file_safely(file, &text, true)?;
    note(&format!("Reset {} to defaults", file.display()));
    Ok(())
}

/// `config validate`.
fn validate(file: &Path) -> Result<(), CliError> {
    let text = read_text_file(file, MAX_CONFIG_BYTES)?;
    parse_settings(&text).map_err(|e| config_error(file, e))?;
    print(&format!("{} is valid\n", file.display()))
}

/// `config init [--force]`: a file containing every default.
fn init(file: &Path, force: bool) -> Result<(), CliError> {
    let text = defaults_json().map_err(|e| config_error(file, e))?;
    write_file_safely(file, &text, force)?;
    note(&format!("Created {} with every default", file.display()));
    Ok(())
}

/// `config schema [--output FILE [--force]]`.
fn schema(output: Option<&Path>, force: bool) -> Result<(), CliError> {
    let text = schema_json().map_err(|error| CliError::Config { path: None, error })?;
    match output {
        Some(path) => {
            write_file_safely(path, &text, force)?;
            note(&format!("Wrote the settings schema to {}", path.display()));
            Ok(())
        }
        None => print(&text),
    }
}

#[cfg(test)]
mod tests {
    use super::{display_value, resolve_file};
    use serde_json::json;
    use std::path::Path;

    #[test]
    fn explicit_file_wins() {
        assert_eq!(resolve_file(Some(Path::new("x.json"))), Path::new("x.json"));
    }

    #[test]
    fn values_display_plainly() {
        assert_eq!(display_value(&json!("studio")), "studio");
        assert_eq!(display_value(&json!(true)), "true");
        assert_eq!(display_value(&json!(["hex", "rgb"])), "[\"hex\",\"rgb\"]");
    }
}
