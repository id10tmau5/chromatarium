// =============================================================================
// Name:             mirror.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      `chromatarium opposite` and `chromatarium inverse`: show
//                   each color next to its mirrored color (D-020).
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: mod.rs, ../../../chromatarium-core/src/transform.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The `opposite` and `inverse` commands.

use chromatarium_core::{Color, inverse, opposite};

use crate::cli::ColorsArgs;
use crate::exit::CliError;
use crate::input::collect_colors;
use crate::output::{Palette, print, swatch};

/// Which mirror operation to apply.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode {
    /// Hue flipped, lightness kept.
    Opposite,
    /// RGB channels flipped.
    Inverse,
}

/// Runs `opposite` or `inverse`. Output per line: `[swatch]#FROM  →  [swatch]#TO`.
///
/// # Errors
///
/// Parse or output errors; see [`CliError`].
pub fn run(args: &ColorsArgs, palette: Palette, mode: Mode) -> Result<(), CliError> {
    let inputs = collect_colors(&args.colors)?;
    let mut lines = Vec::with_capacity(inputs.len());
    for input in &inputs {
        let from = input.parsed.color;
        let to: Color = match mode {
            Mode::Opposite => opposite(from),
            Mode::Inverse => inverse(from),
        };
        lines.push(format!(
            "{}{}  →  {}{}",
            swatch(from, 4, palette),
            from.to_srgb8().hex_upper(),
            swatch(to, 4, palette),
            to.to_srgb8().hex_upper()
        ));
    }
    print(&(lines.join("\n") + "\n"))
}
