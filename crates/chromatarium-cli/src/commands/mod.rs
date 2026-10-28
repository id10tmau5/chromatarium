// =============================================================================
// Name:             mod.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Command dispatch: routes each parsed command to its
//                   module and holds helpers shared by several commands
//                   (report rendering in text, Markdown or JSON).
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: convert.rs, name.rs, swatch.rs, mirror.rs, random.rs,
//                   config.rs, ../cli.rs, ../output.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Commands.

mod config;
mod convert;
mod mirror;
mod name;
mod random;
mod swatch;

use chromatarium_core::ColorReport;

use crate::cli::{Cli, Command, ReportFormat};
use crate::exit::CliError;
use crate::output::{Palette, detect_palette, swatch};

/// Runs the parsed command.
///
/// # Errors
///
/// Whatever the command returns; see [`CliError`].
pub fn run(cli: &Cli) -> Result<(), CliError> {
    let palette = detect_palette(cli.color);
    match &cli.command {
        Command::Convert(args) => convert::run(args, palette),
        Command::Name(args) => name::run(args, palette),
        Command::Swatch(args) => swatch::run(args, palette),
        Command::Opposite(args) => mirror::run(args, palette, mirror::Mode::Opposite),
        Command::Inverse(args) => mirror::run(args, palette, mirror::Mode::Inverse),
        Command::Random(args) => random::run(args, palette),
        Command::Config(args) => config::run(args),
    }
}

/// Reusable: renders reports in the chosen format. Text output gets a color
/// swatch above each report when the terminal supports it (`palette`), and
/// never when writing to a file (callers pass `Palette::None` for files).
///
/// # Errors
///
/// [`CliError::Output`] if JSON serialization fails (not expected).
pub(crate) fn render_reports(
    reports: &[(ColorReport, chromatarium_core::Color)],
    format: ReportFormat,
    palette: Palette,
) -> Result<String, CliError> {
    match format {
        ReportFormat::Text => {
            let blocks: Vec<String> = reports
                .iter()
                .map(|(report, color)| {
                    let text = report.to_text();
                    if palette == Palette::None {
                        text
                    } else {
                        format!("{}\n{text}", swatch(*color, 12, palette).trim_end())
                    }
                })
                .collect();
            Ok(blocks.join("\n"))
        }
        ReportFormat::Md => Ok(reports
            .iter()
            .map(|(r, _)| r.to_markdown())
            .collect::<Vec<_>>()
            .join("\n---\n\n")),
        ReportFormat::Json => {
            let json = if let [(only, _)] = reports {
                serde_json::to_string_pretty(only)
            } else {
                serde_json::to_string_pretty(&reports.iter().map(|(r, _)| r).collect::<Vec<_>>())
            };
            json.map(|text| text + "\n")
                .map_err(|error| CliError::Output(error.to_string()))
        }
    }
}
