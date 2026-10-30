// =============================================================================
// Name:             config_file.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The settings file this server serves and saves: read
//                   with a size limit, and saved only after the same full
//                   validation the CLI and web app use, through an atomic
//                   replace that refuses symbolic links.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: server.rs, ../../../crates/chromatarium-config/src/file.rs,
//                   ../../../crates/chromatarium-config/src/validate.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Reading and safely saving the settings file.

use std::path::{Path, PathBuf};

use chromatarium_config::{
    ConfigError, MAX_CONFIG_BYTES,
    file::{FileError, read_limited, write_atomic},
    parse_settings,
};

/// Why a save was refused.
#[derive(Debug)]
pub enum SaveError {
    /// The server was started with --read-only.
    ReadOnly,
    /// The settings don't pass validation; each entry is one problem.
    Invalid(Vec<String>),
    /// The file couldn't be written.
    File(FileError),
}

/// The settings file for this run.
#[derive(Clone, Debug)]
pub struct ConfigFile {
    path: PathBuf,
    read_only: bool,
}

impl ConfigFile {
    /// A config file at `path`; `read_only` refuses every save.
    pub fn new(path: PathBuf, read_only: bool) -> Self {
        Self { path, read_only }
    }

    /// Where the file is.
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// True when saves are allowed.
    pub fn writable(&self) -> bool {
        !self.read_only
    }

    /// The file's text, or None when it doesn't exist yet.
    ///
    /// # Errors
    ///
    /// Returns a [`FileError`] if it's too large, not text, or unreadable.
    pub fn read(&self) -> Result<Option<String>, FileError> {
        read_limited(&self.path, MAX_CONFIG_BYTES)
    }

    /// Validates `text` and replaces the file with it.
    ///
    /// # Errors
    ///
    /// Returns a [`SaveError`] when read-only, invalid, or unwritable.
    pub fn save(&self, text: &str) -> Result<(), SaveError> {
        if self.read_only {
            return Err(SaveError::ReadOnly);
        }
        parse_settings(text).map_err(|e| SaveError::Invalid(issues(&e)))?;
        write_atomic(&self.path, text).map_err(SaveError::File)
    }
}

/// A validation error as a list of problems (one per broken rule).
fn issues(error: &ConfigError) -> Vec<String> {
    match error {
        ConfigError::Invalid(list) => list.clone(),
        other => vec![other.to_string()],
    }
}

#[cfg(test)]
mod tests {
    use super::{ConfigFile, SaveError};

    /// A fresh scratch folder for one test.
    fn scratch(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("chroma-server-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn saves_valid_and_refuses_invalid() {
        let dir = scratch("save");
        let file = ConfigFile::new(dir.join("c.json"), false);
        assert!(file.read().unwrap().is_none());
        file.save("{\"schemaVersion\": 1}\n").unwrap();
        assert_eq!(
            file.read().unwrap().as_deref(),
            Some("{\"schemaVersion\": 1}\n")
        );
        assert!(matches!(file.save("{nope"), Err(SaveError::Invalid(list)) if list.len() == 1));
        assert!(matches!(
            file.save("{\"schemaVersion\": 1, \"ui\": {\"theme\": \"plaid\"}}"),
            Err(SaveError::Invalid(_))
        ));
        assert_eq!(
            file.read().unwrap().as_deref(),
            Some("{\"schemaVersion\": 1}\n"),
            "a refused save changes nothing"
        );
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn read_only_never_writes() {
        let dir = scratch("ro");
        let file = ConfigFile::new(dir.join("c.json"), true);
        assert!(!file.writable());
        assert!(matches!(
            file.save("{\"schemaVersion\": 1}"),
            Err(SaveError::ReadOnly)
        ));
        assert!(!dir.join("c.json").exists());
        let _ = std::fs::remove_dir_all(dir);
    }
}
