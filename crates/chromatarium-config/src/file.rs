// =============================================================================
// Name:             file.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Safe reading and writing of settings files, shared by the
//                   CLI and the portable server: size-limited reads, and
//                   writes that refuse symbolic links and folders and go
//                   through a temporary file plus rename, so a crash never
//                   leaves a half-written settings file.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: lib.rs, ../../chromatarium-cli/src/output.rs,
//                   ../../../apps/server/src/config_file.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Reading and writing settings files safely.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

/// Why a file couldn't be read or written, in words for people.
#[derive(Debug)]
pub enum FileError {
    /// The path is a symbolic link (writing through it could replace another file).
    SymbolicLink,
    /// The path is a folder.
    Folder,
    /// The file is larger than the limit.
    TooLarge {
        /// Its size in bytes.
        size: u64,
        /// The limit in bytes.
        max: usize,
    },
    /// The file isn't UTF-8 text.
    NotText,
    /// Anything the operating system reported.
    Io(io::Error),
}

impl std::fmt::Display for FileError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::SymbolicLink => write!(f, "is a symbolic link; use the real file instead"),
            Self::Folder => write!(f, "is a folder; give a file name instead"),
            Self::TooLarge { size, max } => write!(f, "is {size} bytes; the limit is {max} bytes"),
            Self::NotText => write!(f, "is not valid UTF-8 text"),
            Self::Io(error) => write!(f, "{error}"),
        }
    }
}

impl std::error::Error for FileError {}

impl From<io::Error> for FileError {
    fn from(error: io::Error) -> Self {
        Self::Io(error)
    }
}

/// Reads a text file, checking its size before reading so a huge file is
/// never loaded. Returns `Ok(None)` when the file doesn't exist.
///
/// # Errors
///
/// [`FileError`] if the file is too large, not text, or unreadable.
pub fn read_limited(path: &Path, max_bytes: usize) -> Result<Option<String>, FileError> {
    let meta = match fs::metadata(path) {
        Ok(meta) => meta,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.into()),
    };
    if meta.is_dir() {
        return Err(FileError::Folder);
    }
    if meta.len() > max_bytes as u64 {
        return Err(FileError::TooLarge {
            size: meta.len(),
            max: max_bytes,
        });
    }
    let bytes = fs::read(path)?;
    String::from_utf8(bytes)
        .map(Some)
        .map_err(|_| FileError::NotText)
}

/// Writes `contents` to `path` atomically: a temporary file in the same
/// folder, then a rename over the target. Refuses symbolic links and folders.
/// Replaces an existing regular file (callers decide whether that's allowed).
///
/// # Errors
///
/// [`FileError`] for a link, a folder, or any I/O failure.
pub fn write_atomic(path: &Path, contents: &str) -> Result<(), FileError> {
    if let Ok(meta) = fs::symlink_metadata(path) {
        if meta.file_type().is_symlink() {
            return Err(FileError::SymbolicLink);
        }
        if meta.is_dir() {
            return Err(FileError::Folder);
        }
    }
    let temp = temp_path_for(path);
    fs::write(&temp, contents)?;
    if let Err(error) = fs::rename(&temp, path) {
        // Best effort clean-up; the rename error is the one worth reporting.
        let _ = fs::remove_file(&temp);
        return Err(error.into());
    }
    Ok(())
}

/// A temporary file name next to `path`: `.name.tmp-<process id>`.
fn temp_path_for(path: &Path) -> PathBuf {
    let name = path
        .file_name()
        .map_or_else(|| "settings".into(), |n| n.to_string_lossy().into_owned());
    path.with_file_name(format!(".{name}.tmp-{}", std::process::id()))
}

#[cfg(test)]
mod tests {
    use super::{FileError, read_limited, write_atomic};

    /// A fresh folder under the system temp folder for one test.
    fn scratch(name: &str) -> std::path::PathBuf {
        let dir =
            std::env::temp_dir().join(format!("chromatarium-file-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn writes_reads_and_replaces() {
        let dir = scratch("rw");
        let file = dir.join("settings.json");
        assert!(read_limited(&file, 100).unwrap().is_none());
        write_atomic(&file, "{}").unwrap();
        write_atomic(&file, "{\"a\":1}").unwrap();
        assert_eq!(
            read_limited(&file, 100).unwrap().as_deref(),
            Some("{\"a\":1}")
        );
        // No temporary files are left behind.
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
    }

    #[test]
    fn refuses_folders_large_files_and_non_text() {
        let dir = scratch("refuse");
        assert!(matches!(write_atomic(&dir, "{}"), Err(FileError::Folder)));
        let big = dir.join("big.json");
        std::fs::write(&big, "x".repeat(200)).unwrap();
        assert!(matches!(
            read_limited(&big, 100),
            Err(FileError::TooLarge {
                size: 200,
                max: 100
            })
        ));
        let binary = dir.join("bin.json");
        std::fs::write(&binary, [0xff, 0xfe]).unwrap();
        assert!(matches!(
            read_limited(&binary, 100),
            Err(FileError::NotText)
        ));
    }

    #[cfg(unix)]
    #[test]
    fn refuses_symbolic_links() {
        let dir = scratch("link");
        let target = dir.join("real.json");
        std::fs::write(&target, "{}").unwrap();
        let link = dir.join("link.json");
        std::os::unix::fs::symlink(&target, &link).unwrap();
        assert!(matches!(
            write_atomic(&link, "{}"),
            Err(FileError::SymbolicLink)
        ));
        assert_eq!(std::fs::read_to_string(&target).unwrap(), "{}");
    }
}
