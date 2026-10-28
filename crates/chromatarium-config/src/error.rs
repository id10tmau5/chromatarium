// =============================================================================
// Name:             error.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Errors for loading, validating and editing settings.
//                   Messages say what is wrong, where, and how to fix it.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: validate.rs, path.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Settings errors.

use std::fmt;

/// Everything that can go wrong with a settings file or edit.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ConfigError {
    /// The file is larger than the limit.
    TooLarge {
        /// Size in bytes.
        bytes: usize,
        /// The limit in bytes.
        max: usize,
    },
    /// The text is not valid JSON, or a value has the wrong type or name.
    Json {
        /// 1-based line number (0 if unknown).
        line: usize,
        /// 1-based column number (0 if unknown).
        column: usize,
        /// The parser's explanation.
        message: String,
    },
    /// The top level of the file is not a JSON object.
    NotAnObject,
    /// A key that is never allowed (prototype-pollution protection).
    ForbiddenKey {
        /// The offending key.
        key: String,
    },
    /// `schemaVersion` is missing a valid positive integer.
    InvalidSchemaVersion,
    /// The file was written by a newer Chromatarium.
    NewerSchemaVersion {
        /// Version in the file.
        found: u64,
        /// Newest version this build understands.
        newest: u32,
    },
    /// The file parsed, but some values break the rules.
    Invalid(Vec<String>),
    /// A dotted key that does not name a setting.
    UnknownKey {
        /// The key as typed.
        key: String,
        /// The closest real key, if any.
        suggestion: Option<String>,
    },
    /// A key that cannot be changed by hand.
    ReadOnlyKey {
        /// The key.
        key: String,
    },
}

impl fmt::Display for ConfigError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::TooLarge { bytes, max } => write!(
                f,
                "the settings file is {bytes} bytes; the limit is {max} bytes (a real settings file is far smaller)"
            ),
            Self::Json {
                line,
                column,
                message,
            } if *line > 0 => {
                write!(f, "line {line}, column {column}: {message}")
            }
            Self::Json { message, .. } => write!(f, "{message}"),
            Self::NotAnObject => write!(
                f,
                "the settings file must be a JSON object, starting with {{ and ending with }}"
            ),
            Self::ForbiddenKey { key } => write!(
                f,
                "the key \"{key}\" is not allowed anywhere in a settings file; remove it"
            ),
            Self::InvalidSchemaVersion => write!(
                f,
                "\"schemaVersion\" must be a whole number of 1 or more; use \"schemaVersion\": 1"
            ),
            Self::NewerSchemaVersion { found, newest } => write!(
                f,
                "this file uses settings format {found}, but this Chromatarium only understands up to {newest}; update Chromatarium or reset the file"
            ),
            Self::Invalid(issues) => write!(f, "{}", issues.join("; ")),
            Self::UnknownKey {
                key,
                suggestion: Some(s),
            } => {
                write!(f, "'{key}' is not a setting; did you mean '{s}'?")
            }
            Self::UnknownKey {
                key,
                suggestion: None,
            } => write!(
                f,
                "'{key}' is not a setting; run 'chromatarium config keys' to list them"
            ),
            Self::ReadOnlyKey { key } => {
                write!(f, "'{key}' is managed automatically and can't be changed")
            }
        }
    }
}

impl std::error::Error for ConfigError {}

impl From<serde_json::Error> for ConfigError {
    fn from(error: serde_json::Error) -> Self {
        // serde_json appends " at line X column Y" to its messages; strip it
        // because the line and column are reported separately.
        let full = error.to_string();
        let message = full.split(" at line ").next().unwrap_or(&full).to_owned();
        Self::Json {
            line: error.line(),
            column: error.column(),
            message,
        }
    }
}
