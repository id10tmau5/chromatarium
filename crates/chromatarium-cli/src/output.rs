// =============================================================================
// Name:             output.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Everything that leaves the program: printing to stdout,
//                   deciding whether terminal color is allowed (NO_COLOR,
//                   --color, TTY detection, truecolor support), drawing
//                   swatches, and writing files safely (no accidental
//                   overwrites, atomic replace).
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: cli.rs, exit.rs, commands/*.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Output helpers.

use std::fs;
use std::io::{IsTerminal, Write};
use std::path::{Path, PathBuf};

use chromatarium_core::ansi::{self, Layer};
use chromatarium_core::{Color, nearest_ansi256};

use crate::cli::ColorChoice;
use crate::exit::CliError;

/// What kind of color the terminal can show.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Palette {
    /// No color at all.
    None,
    /// The fixed 256-color palette.
    Ansi256,
    /// 24-bit "truecolor".
    Truecolor,
}

/// Decides the palette from `--color`, the environment and the terminal.
///
/// * `never`, or `NO_COLOR` set to anything non-empty (<https://no-color.org>),
///   or `TERM=dumb` → no color (`always` overrides the last two).
/// * `auto` only colors when stdout is a terminal.
/// * `COLORTERM=truecolor` or `24bit` → truecolor; otherwise 256 colors.
#[must_use]
pub fn detect_palette(choice: ColorChoice) -> Palette {
    let env = |name: &str| std::env::var(name).unwrap_or_default();
    let allowed = match choice {
        ColorChoice::Never => false,
        ColorChoice::Always => true,
        ColorChoice::Auto => {
            std::io::stdout().is_terminal() && env("NO_COLOR").is_empty() && env("TERM") != "dumb"
        }
    };
    if !allowed {
        return Palette::None;
    }
    match env("COLORTERM").to_ascii_lowercase().as_str() {
        "truecolor" | "24bit" => Palette::Truecolor,
        _ => Palette::Ansi256,
    }
}

/// A block of `width` colored spaces followed by two spaces, or an empty
/// string when color is off (the hex code printed beside it already says
/// everything a plain-text reader needs).
#[must_use]
pub fn swatch(color: Color, width: u8, palette: Palette) -> String {
    let block = " ".repeat(usize::from(width));
    match palette {
        Palette::None => String::new(),
        Palette::Truecolor => {
            format!(
                "{}{block}{}  ",
                ansi::truecolor_escape(color.to_srgb8(), Layer::Background),
                ansi::RESET
            )
        }
        Palette::Ansi256 => {
            let index = nearest_ansi256(color).index;
            format!(
                "{}{block}{}  ",
                ansi::ansi256_escape(index, Layer::Background),
                ansi::RESET
            )
        }
    }
}

/// Writes text to stdout and flushes, mapping failures to [`CliError`].
///
/// # Errors
///
/// [`CliError::Output`] if stdout is closed or unwritable.
pub fn print(text: &str) -> Result<(), CliError> {
    let mut stdout = std::io::stdout().lock();
    stdout
        .write_all(text.as_bytes())
        .and_then(|()| stdout.flush())
        .map_err(|error| CliError::Output(error.to_string()))
}

/// Writes a short note to stderr (seeds, hints). Kept off stdout so piped
/// output stays clean. A broken stderr is ignored: there's no better place
/// to report it.
pub fn note(text: &str) {
    let _ = writeln!(std::io::stderr().lock(), "{text}");
}

/// Writes a file without surprises.
///
/// * Refuses to replace an existing file unless `force` is set.
/// * Refuses directories and symbolic links as targets.
/// * Writes to a temporary file in the same folder first, then renames it
///   into place, so a crash never leaves a half-written file behind.
///
/// # Errors
///
/// [`CliError::FileExists`] or [`CliError::Io`].
pub fn write_file_safely(path: &Path, contents: &str, force: bool) -> Result<(), CliError> {
    let io_error = |detail: String| CliError::Io {
        path: path.to_path_buf(),
        detail,
    };
    if let Ok(meta) = fs::symlink_metadata(path) {
        if meta.file_type().is_symlink() {
            return Err(io_error(
                "is a symbolic link; write to the real file instead".to_owned(),
            ));
        }
        if meta.is_dir() {
            return Err(io_error("is a folder; give a file name instead".to_owned()));
        }
        if !force {
            return Err(CliError::FileExists(path.to_path_buf()));
        }
    }
    let temp = temp_path_for(path);
    fs::write(&temp, contents).map_err(|e| io_error(e.to_string()))?;
    if let Err(error) = fs::rename(&temp, path) {
        // Best effort clean-up; the rename error is the one worth reporting.
        let _ = fs::remove_file(&temp);
        return Err(io_error(error.to_string()));
    }
    Ok(())
}

/// A temporary file name next to `path`: `.name.tmp-<process id>`.
fn temp_path_for(path: &Path) -> PathBuf {
    let name = path
        .file_name()
        .map_or_else(|| "output".into(), |n| n.to_string_lossy().into_owned());
    path.with_file_name(format!(".{name}.tmp-{}", std::process::id()))
}

/// Reads a text file with a size limit, checked before reading so a huge
/// file is never loaded into memory.
///
/// # Errors
///
/// [`CliError::Io`] if the file is missing, too large, unreadable or not UTF-8.
pub fn read_text_file(path: &Path, max_bytes: usize) -> Result<String, CliError> {
    let io_error = |detail: String| CliError::Io {
        path: path.to_path_buf(),
        detail,
    };
    let meta = fs::metadata(path).map_err(|e| io_error(e.to_string()))?;
    if meta.len() > max_bytes as u64 {
        return Err(io_error(format!(
            "is {} bytes; the limit is {max_bytes} bytes",
            meta.len()
        )));
    }
    let bytes = fs::read(path).map_err(|e| io_error(e.to_string()))?;
    String::from_utf8(bytes).map_err(|_| io_error("is not valid UTF-8 text".to_owned()))
}

#[cfg(test)]
mod tests {
    use super::{Palette, read_text_file, swatch, write_file_safely};
    use crate::exit::CliError;
    use chromatarium_core::{Color, Srgb8};

    /// A unique scratch folder for one test.
    fn scratch(name: &str) -> std::path::PathBuf {
        let dir =
            std::env::temp_dir().join(format!("chromatarium-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn swatches() {
        let teal = Color::from_srgb8(Srgb8::new(0, 128, 128));
        assert_eq!(swatch(teal, 4, Palette::None), "");
        assert!(swatch(teal, 2, Palette::Truecolor).starts_with("\x1b[48;2;0;128;128m  "));
        assert!(swatch(teal, 2, Palette::Ansi256).starts_with("\x1b[48;5;"));
    }

    #[test]
    fn safe_writes_refuse_overwrites_without_force() {
        let dir = scratch("write");
        let file = dir.join("out.md");
        write_file_safely(&file, "one", false).unwrap();
        assert!(matches!(
            write_file_safely(&file, "two", false),
            Err(CliError::FileExists(_))
        ));
        write_file_safely(&file, "two", true).unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "two");
        assert!(matches!(
            write_file_safely(&dir, "x", true),
            Err(CliError::Io { .. })
        ));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn reads_respect_the_size_limit() {
        let dir = scratch("read");
        let file = dir.join("big.json");
        std::fs::write(&file, "x".repeat(100)).unwrap();
        assert!(read_text_file(&file, 10).is_err());
        assert_eq!(read_text_file(&file, 100).unwrap().len(), 100);
        assert!(read_text_file(&dir.join("missing.json"), 10).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
