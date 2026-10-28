// =============================================================================
// Name:             exit.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Error type and exit-code handling for the CLI. Every
//                   failure path goes through finish(), so error formatting
//                   and exit codes stay consistent across all commands.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: main.rs, cli.rs, commands/mod.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Errors, exit codes and the single place where results become exit codes.
//!
//! | Code | Meaning |
//! |---|---|
//! | 0 | Success |
//! | 1 | The command ran but failed (bad color, invalid settings, file error) |
//! | 2 | Usage error (unknown command or option); printed by clap |

use std::fmt;
use std::io::Write;
use std::path::PathBuf;
use std::process::ExitCode;

use chromatarium_config::ConfigError;
use chromatarium_core::ParseError;

/// Exit code for success.
pub const EXIT_OK: u8 = 0;
/// Exit code for a command that ran but failed.
pub const EXIT_FAILURE: u8 = 1;
/// Exit code for bad command-line usage (matches clap and most Unix tools).
pub const EXIT_USAGE: u8 = 2;

/// Every way the CLI can fail.
#[derive(Debug)]
pub enum CliError {
    /// clap rejected the command line, or printed help/version. clap
    /// formats and prints these itself.
    Clap(clap::Error),
    /// One or more colors failed to parse: (input, error) pairs.
    Colors(Vec<(String, ParseError)>),
    /// A settings problem, with the file it concerns (if any).
    Config {
        /// The settings file involved.
        path: Option<PathBuf>,
        /// What went wrong.
        error: ConfigError,
    },
    /// Refusing to overwrite an existing file without `--force`.
    FileExists(PathBuf),
    /// A file could not be read or written.
    Io {
        /// The file involved.
        path: PathBuf,
        /// The operating system's explanation.
        detail: String,
    },
    /// Reading standard input failed or exceeded its limits.
    Input(String),
    /// Writing to stdout failed (for example a closed pipe).
    Output(String),
}

impl CliError {
    /// Maps each error to its process exit code.
    #[must_use]
    pub fn exit_code(&self) -> u8 {
        match self {
            Self::Clap(error) => u8::try_from(error.exit_code()).unwrap_or(EXIT_USAGE),
            _ => EXIT_FAILURE,
        }
    }
}

impl fmt::Display for CliError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Clap(error) => write!(f, "{error}"),
            Self::Colors(failures) => {
                let lines: Vec<String> = failures
                    .iter()
                    .map(|(input, error)| format!("'{input}': {error}"))
                    .collect();
                write!(f, "{}", lines.join("\nchromatarium: error: "))
            }
            Self::Config {
                path: Some(path),
                error,
            } => write!(f, "{}: {error}", path.display()),
            Self::Config { path: None, error } => write!(f, "{error}"),
            Self::FileExists(path) => write!(
                f,
                "{} already exists; add --force to replace it, or choose another file name",
                path.display()
            ),
            Self::Io { path, detail } => write!(f, "{}: {detail}", path.display()),
            Self::Input(detail) => write!(f, "could not read input: {detail}"),
            Self::Output(detail) => write!(f, "could not write output: {detail}"),
        }
    }
}

impl std::error::Error for CliError {}

/// Converts a command outcome into a process exit code, printing any error.
/// This is the only function that writes errors, so the format is always
/// `chromatarium: error: <message>` (clap's own messages are printed as-is).
#[must_use]
pub fn finish(outcome: Result<(), CliError>) -> ExitCode {
    match outcome {
        Ok(()) => ExitCode::from(EXIT_OK),
        Err(CliError::Clap(error)) => {
            // clap prints help and --version to stdout and real errors to
            // stderr. If even that fails there is nowhere left to report.
            let code = u8::try_from(error.exit_code()).unwrap_or(EXIT_USAGE);
            let _ = error.print();
            ExitCode::from(code)
        }
        Err(error) => {
            report_error(&error);
            ExitCode::from(error.exit_code())
        }
    }
}

/// Writes an error to stderr. If stderr itself is broken there is nowhere
/// left to report to, so the write result is deliberately ignored here.
fn report_error(error: &CliError) {
    let mut stderr = std::io::stderr().lock();
    let _ = writeln!(stderr, "chromatarium: error: {error}");
}

#[cfg(test)]
mod tests {
    use super::{CliError, EXIT_FAILURE};
    use chromatarium_core::ParseError;
    use std::path::PathBuf;

    #[test]
    fn runtime_errors_use_failure_code() {
        assert_eq!(
            CliError::FileExists(PathBuf::from("x")).exit_code(),
            EXIT_FAILURE
        );
        assert_eq!(CliError::Output("pipe".into()).exit_code(), EXIT_FAILURE);
    }

    #[test]
    fn color_errors_list_every_input() {
        let err = CliError::Colors(vec![
            ("#12".into(), ParseError::HexLength { digits: 2 }),
            (
                "nope".into(),
                ParseError::UnknownName {
                    name: "nope".into(),
                    suggestion: None,
                },
            ),
        ]);
        let text = err.to_string();
        assert!(text.contains("'#12'") && text.contains("'nope'"), "{text}");
    }
}
