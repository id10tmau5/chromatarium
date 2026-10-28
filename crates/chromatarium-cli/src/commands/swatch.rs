// =============================================================================
// Name:             swatch.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      `chromatarium swatch`: prints a colored block per color,
//                   labeled with its hex code and nearest name. Falls back to
//                   plain labels when color output is off.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: mod.rs, ../output.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The `swatch` command.

use chromatarium_core::nearest_css_name;

use crate::cli::SwatchArgs;
use crate::exit::CliError;
use crate::input::collect_colors;
use crate::output::{Palette, print, swatch};

/// Runs `swatch`. Each color gets two rows of blocks so it reads as a
/// patch of color rather than a thin line.
///
/// # Errors
///
/// Parse or output errors; see [`CliError`].
pub fn run(args: &SwatchArgs, palette: Palette) -> Result<(), CliError> {
    let inputs = collect_colors(&args.colors)?;
    let mut lines = Vec::with_capacity(inputs.len() * 2);
    for input in &inputs {
        let color = input.parsed.color;
        let block = swatch(color, args.width, palette);
        let label = format!(
            "{}  {}",
            color.to_srgb8().hex_upper(),
            nearest_css_name(color).name
        );
        lines.push(format!("{block}{label}"));
        // A second row of blocks makes the swatch read as a patch of color.
        if palette != Palette::None {
            lines.push(block.trim_end().to_owned());
        }
    }
    print(&(lines.join("\n") + "\n"))
}
