// =============================================================================
// Name:             random.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      `chromatarium random`: seeded random colors (the CLI side
//                   of Shuffle). The seed is always reported so any result
//                   can be reproduced exactly with --seed.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: mod.rs, ../../../chromatarium-core/src/random.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The `random` command.

use std::time::{SystemTime, UNIX_EPOCH};

use chromatarium_core::{ColorReport, HexCase, SplitMix64, describe, random_color};

use super::render_reports;
use crate::cli::{RandomArgs, ReportFormat};
use crate::exit::CliError;
use crate::output::{Palette, note, print, swatch};

/// Runs `random`. One color in text format prints a full report; several
/// print one compact line each. Markdown and JSON always use full reports.
///
/// # Errors
///
/// Output errors; see [`CliError`].
pub fn run(args: &RandomArgs, palette: Palette) -> Result<(), CliError> {
    let seed = args.seed.unwrap_or_else(fresh_seed);
    let mut rng = SplitMix64::new(seed);
    let colors: Vec<_> = (0..args.count).map(|_| random_color(&mut rng)).collect();
    // The seed goes to stderr so piped stdout contains only colors.
    note(&format!("Seed: {seed} (repeat with --seed {seed})"));

    if args.format == ReportFormat::Text && colors.len() > 1 {
        let lines: Vec<String> = colors
            .iter()
            .map(|c| {
                format!(
                    "{}{}  {}",
                    swatch(*c, 4, palette),
                    c.to_srgb8().hex_upper(),
                    describe(*c)
                )
            })
            .collect();
        return print(&(lines.join("\n") + "\n"));
    }
    let reports: Vec<_> = colors
        .iter()
        .map(|c| {
            (
                ColorReport::new(&c.to_srgb8().hex_upper(), None, *c, HexCase::Upper),
                *c,
            )
        })
        .collect();
    print(&render_reports(&reports, args.format, palette)?)
}

/// A seed from the clock and process id. Not secret and not meant to be:
/// it only needs to differ between runs.
fn fresh_seed() -> u64 {
    let since_epoch = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    since_epoch.as_secs().wrapping_mul(1_000_000_007)
        ^ u64::from(since_epoch.subsec_nanos())
        ^ (u64::from(std::process::id()) << 32)
}
