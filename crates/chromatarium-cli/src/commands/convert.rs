// =============================================================================
// Name:             convert.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      `chromatarium convert`: full color reports in text,
//                   Markdown or JSON, to the screen or exported to a file.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: mod.rs, ../input.rs, ../output.rs,
//                   ../../../chromatarium-core/src/report.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The `convert` command.

use chromatarium_core::{ColorReport, HexCase};

use super::render_reports;
use crate::cli::ConvertArgs;
use crate::exit::CliError;
use crate::input::collect_colors;
use crate::output::{Palette, print, write_file_safely};

/// Runs `convert`.
///
/// # Errors
///
/// Parse, output or file errors; see [`CliError`].
pub fn run(args: &ConvertArgs, palette: Palette) -> Result<(), CliError> {
    let inputs = collect_colors(&args.colors)?;
    let case = if args.lowercase {
        HexCase::Lower
    } else {
        HexCase::Upper
    };
    let reports: Vec<_> = inputs
        .iter()
        .map(|input| {
            let color = input.parsed.color;
            (
                ColorReport::new(&input.text, Some(input.parsed.kind), color, case),
                color,
            )
        })
        .collect();

    match &args.output {
        // Files never get terminal escape codes.
        Some(path) => {
            let text = render_reports(&reports, args.format, Palette::None)?;
            write_file_safely(path, &text, args.force)?;
            crate::output::note(&format!(
                "Exported {} color(s) to {}",
                reports.len(),
                path.display()
            ));
            Ok(())
        }
        None => print(&render_reports(&reports, args.format, palette)?),
    }
}
