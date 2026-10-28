// =============================================================================
// Name:             envelope.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The JSON "envelope" every fallible binding returns:
//                   {"ok":true,"value":...} or {"ok":false,"error":"...",
//                   "issues":[...]}. One shape for every call keeps the
//                   TypeScript side simple and makes errors impossible to
//                   ignore silently (D-028).
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: api.rs, lib.rs, ../../../packages/core-wasm/src/envelope.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Result envelopes for the JavaScript boundary.

#![forbid(unsafe_code)]

use serde::Serialize;
use serde_json::json;

/// An error to report to the web app: one message, plus optional details
/// (for example, every rule a settings file broke).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ApiError {
    /// A sentence saying what went wrong and how to fix it.
    pub message: String,
    /// Individual problems, when there is more than one.
    pub issues: Vec<String>,
}

impl ApiError {
    /// An error with a message and no separate issue list.
    pub fn new(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            issues: Vec::new(),
        }
    }
}

impl<E: std::error::Error> From<E> for ApiError {
    fn from(error: E) -> Self {
        Self::new(error.to_string())
    }
}

/// Serializes a result as an envelope string.
///
/// Serialization of our own types cannot fail in practice; if it ever did,
/// the failure itself is reported as an error envelope rather than lost.
pub fn to_envelope<T: Serialize>(result: Result<T, ApiError>) -> String {
    let value = match result {
        Ok(value) => match serde_json::to_value(value) {
            Ok(json_value) => json!({ "ok": true, "value": json_value }),
            Err(error) => error_value(&ApiError::new(format!("internal error: {error}"))),
        },
        Err(error) => error_value(&error),
    };
    value.to_string()
}

/// The JSON value of an error envelope.
fn error_value(error: &ApiError) -> serde_json::Value {
    json!({ "ok": false, "error": error.message, "issues": error.issues })
}

#[cfg(test)]
mod tests {
    use super::{ApiError, to_envelope};

    #[test]
    fn ok_and_error_shapes() {
        assert_eq!(to_envelope::<u8>(Ok(5)), r#"{"ok":true,"value":5}"#);
        let mut err = ApiError::new("bad");
        err.issues.push("one".into());
        assert_eq!(
            to_envelope::<u8>(Err(err)),
            r#"{"error":"bad","issues":["one"],"ok":false}"#
        );
    }
}
