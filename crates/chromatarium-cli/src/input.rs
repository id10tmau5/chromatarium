// =============================================================================
// Name:             input.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Collects color inputs from arguments or standard input
//                   (`-`), enforces count and size limits, and parses them
//                   all, reporting every failure at once.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: cli.rs, exit.rs, commands/mod.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Reading and parsing color inputs.

use std::io::{BufRead, Read};

use chromatarium_core::{ParsedColor, parse_color_detailed};

use crate::cli::MAX_COLORS;
use crate::exit::CliError;

/// Most bytes read from standard input (1 MiB). Plenty for 1000 colors.
const MAX_STDIN_BYTES: u64 = 1024 * 1024;

/// A successfully parsed input, keeping the original text for display.
#[derive(Debug)]
pub struct ColorInput {
    /// The text as given (trimmed).
    pub text: String,
    /// The parsed color and its input kind.
    pub parsed: ParsedColor,
}

/// Turns command-line color arguments into parsed colors.
///
/// A single `-` argument means "read one color per line from standard
/// input"; blank lines are skipped. Every input is parsed before anything
/// is returned, so either all succeed or the caller gets every failure.
///
/// # Errors
///
/// [`CliError::Input`] if stdin can't be read or there are too many colors;
/// [`CliError::Colors`] listing every input that failed to parse.
pub fn collect_colors(args: &[String]) -> Result<Vec<ColorInput>, CliError> {
    let texts = if args.len() == 1 && args[0] == "-" {
        read_stdin_lines()?
    } else {
        args.to_vec()
    };
    if texts.is_empty() {
        return Err(CliError::Input(
            "no colors were given on standard input".to_owned(),
        ));
    }
    if texts.len() > MAX_COLORS {
        return Err(CliError::Input(format!(
            "{} colors were given; the limit is {MAX_COLORS} per command",
            texts.len()
        )));
    }
    parse_all(texts)
}

/// Parses every text, collecting all failures instead of stopping at one.
fn parse_all(texts: Vec<String>) -> Result<Vec<ColorInput>, CliError> {
    let mut parsed = Vec::with_capacity(texts.len());
    let mut failures = Vec::new();
    for text in texts {
        match parse_color_detailed(&text) {
            Ok(value) => parsed.push(ColorInput {
                text: text.trim().to_owned(),
                parsed: value,
            }),
            Err(error) => failures.push((text, error)),
        }
    }
    if failures.is_empty() {
        Ok(parsed)
    } else {
        Err(CliError::Colors(failures))
    }
}

/// Reads non-blank lines from stdin, capped at [`MAX_STDIN_BYTES`].
fn read_stdin_lines() -> Result<Vec<String>, CliError> {
    let stdin = std::io::stdin().lock();
    let mut limited = stdin.take(MAX_STDIN_BYTES + 1);
    let mut buffer = Vec::new();
    limited
        .read_to_end(&mut buffer)
        .map_err(|error| CliError::Input(error.to_string()))?;
    if buffer.len() as u64 > MAX_STDIN_BYTES {
        return Err(CliError::Input(format!(
            "standard input is larger than {MAX_STDIN_BYTES} bytes"
        )));
    }
    let mut lines = Vec::new();
    for line in buffer.as_slice().lines() {
        let line =
            line.map_err(|_| CliError::Input("standard input is not valid UTF-8 text".to_owned()))?;
        if !line.trim().is_empty() {
            lines.push(line);
        }
    }
    Ok(lines)
}

#[cfg(test)]
mod tests {
    use super::collect_colors;
    use crate::exit::CliError;

    #[test]
    fn parses_all_arguments() {
        let colors = collect_colors(&["teal".into(), "#fff".into()]).unwrap();
        assert_eq!(colors.len(), 2);
        assert_eq!(colors[1].parsed.color.to_srgb8().hex_upper(), "#FFFFFF");
    }

    #[test]
    fn reports_every_failure() {
        match collect_colors(&["teal".into(), "#12".into(), "nope".into()]) {
            Err(CliError::Colors(failures)) => assert_eq!(failures.len(), 2),
            other => panic!("expected two failures, got {other:?}"),
        }
    }

    #[test]
    fn enforces_the_limit() {
        let many: Vec<String> = (0..=crate::cli::MAX_COLORS)
            .map(|_| "teal".to_owned())
            .collect();
        assert!(matches!(collect_colors(&many), Err(CliError::Input(_))));
    }
}
