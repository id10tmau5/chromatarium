// =============================================================================
// Name:             name.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      `chromatarium name`: nearest CSS name and generated
//                   descriptive name for each color, one line per color.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: mod.rs, ../input.rs, ../../../chromatarium-core/src/names.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The `name` command.

use chromatarium_core::{describe, format, nearest_css_name};

use crate::cli::ColorsArgs;
use crate::exit::CliError;
use crate::input::collect_colors;
use crate::output::{Palette, print, swatch};

/// Runs `name`. Output per line: `[swatch]#HEX  nearest (exact|ΔE n)  Description`.
///
/// # Errors
///
/// Parse or output errors; see [`CliError`].
pub fn run(args: &ColorsArgs, palette: Palette) -> Result<(), CliError> {
    let inputs = collect_colors(&args.colors)?;
    let mut lines = Vec::with_capacity(inputs.len());
    for input in &inputs {
        let color = input.parsed.color;
        let nearest = nearest_css_name(color);
        let closeness = if nearest.is_exact() {
            "exact".to_owned()
        } else {
            format!("ΔE {}", format::number(nearest.delta_e, 1))
        };
        lines.push(format!(
            "{}{}  {} ({closeness})  {}",
            swatch(color, 4, palette),
            color.to_srgb8().hex_upper(),
            nearest.name,
            describe(color)
        ));
    }
    print(&(lines.join("\n") + "\n"))
}
