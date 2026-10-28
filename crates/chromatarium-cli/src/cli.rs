// =============================================================================
// Name:             cli.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Command-line definition (clap derive): every command,
//                   option, limit and help text. Validation of counts and
//                   ranges happens here so commands receive clean values.
// Requirements:     Rust 1.85+ (edition 2024), clap 4
// Associated Files: main.rs, commands/mod.rs, exit.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The command line.

use std::path::PathBuf;

use clap::{Args, Parser, Subcommand, ValueEnum};

use crate::exit::CliError;

/// Most colors accepted in one command (arguments or stdin lines). Keeps a
/// runaway script from producing gigantic output.
pub const MAX_COLORS: usize = 1000;

/// Top-level command line.
#[derive(Debug, Parser)]
#[command(
    name = "chromatarium",
    version,
    about = "Explore, convert and name colors from the terminal.",
    long_about = "Explore, convert and name colors from the terminal.\n\n\
        Colors can be hex codes (#3A7F8C), CSS functions (rgb(58, 127, 140), hsl(...), \
        oklch(...), oklab(...), color(display-p3 ...)), ANSI indexes (ansi:30), escape \
        sequences (\\e[38;5;30m) or CSS names (teal). Pass - to read one color per line \
        from standard input.",
    propagate_version = true
)]
pub struct Cli {
    /// When to use color in terminal output.
    #[arg(long, value_enum, global = true, default_value_t = ColorChoice::Auto)]
    pub color: ColorChoice,

    /// The command to run.
    #[command(subcommand)]
    pub command: Command,
}

/// Whether terminal output may contain color escape sequences.
#[derive(Clone, Copy, Debug, PartialEq, Eq, ValueEnum)]
pub enum ColorChoice {
    /// Color when writing to a terminal, unless `NO_COLOR` is set.
    Auto,
    /// Always color.
    Always,
    /// Never color.
    Never,
}

/// Output format for reports.
#[derive(Clone, Copy, Debug, PartialEq, Eq, ValueEnum)]
pub enum ReportFormat {
    /// Aligned plain text (.txt). `txt` is accepted too, matching the
    /// `output.defaultExport` setting's spelling.
    #[value(alias = "txt")]
    Text,
    /// Markdown table (.md).
    Md,
    /// JSON (.json).
    Json,
}

/// Every command.
#[derive(Debug, Subcommand)]
pub enum Command {
    /// Show every code for one or more colors (hex, RGB, HSL, OKLCH, ANSI, name, ...).
    Convert(ConvertArgs),
    /// Show the nearest CSS name and a descriptive name for colors.
    Name(ColorsArgs),
    /// Print color swatches in the terminal.
    Swatch(SwatchArgs),
    /// Show the opposite color (hue flipped, same lightness).
    Opposite(ColorsArgs),
    /// Show the inverse color (each RGB channel flipped).
    Inverse(ColorsArgs),
    /// Generate random colors (repeatable with --seed).
    Random(RandomArgs),
    /// Read, change and validate the settings file.
    Config(ConfigArgs),
}

/// One or more colors.
#[derive(Debug, Args)]
pub struct ColorsArgs {
    /// Colors to process, or - to read one per line from standard input.
    #[arg(required = true, num_args = 1.., value_name = "COLOR")]
    pub colors: Vec<String>,
}

/// Arguments for `convert`.
#[derive(Debug, Args)]
pub struct ConvertArgs {
    /// Colors to convert, or - to read one per line from standard input.
    #[arg(required = true, num_args = 1.., value_name = "COLOR")]
    pub colors: Vec<String>,

    /// Output format.
    #[arg(short, long, value_enum, default_value_t = ReportFormat::Text)]
    pub format: ReportFormat,

    /// Write to this file instead of the screen (export).
    #[arg(short, long, value_name = "FILE")]
    pub output: Option<PathBuf>,

    /// Replace the output file if it already exists.
    #[arg(long, requires = "output")]
    pub force: bool,

    /// Write hex codes in lowercase (#3a7f8c).
    #[arg(long)]
    pub lowercase: bool,
}

/// Arguments for `swatch`.
#[derive(Debug, Args)]
pub struct SwatchArgs {
    /// Colors to show, or - to read one per line from standard input.
    #[arg(required = true, num_args = 1.., value_name = "COLOR")]
    pub colors: Vec<String>,

    /// Swatch width in characters (1 to 64).
    #[arg(long, default_value_t = 8, value_parser = clap::value_parser!(u8).range(1..=64))]
    pub width: u8,
}

/// Arguments for `random`.
#[derive(Debug, Args)]
pub struct RandomArgs {
    /// Seed for repeatable results. Without it, a new seed is chosen and printed.
    #[arg(long)]
    pub seed: Option<u64>,

    /// How many colors (1 to 100).
    #[arg(long, default_value_t = 1, value_parser = clap::value_parser!(u8).range(1..=100))]
    pub count: u8,

    /// Output format.
    #[arg(short, long, value_enum, default_value_t = ReportFormat::Text)]
    pub format: ReportFormat,
}

/// Arguments for `config`.
#[derive(Debug, Args)]
pub struct ConfigArgs {
    /// Settings file to use. Defaults to `$CHROMATARIUM_CONFIG`, then
    /// `./chromatarium.config.json`.
    #[arg(long, global = true, value_name = "FILE")]
    pub file: Option<PathBuf>,

    /// The settings operation.
    #[command(subcommand)]
    pub command: ConfigCommand,
}

/// Settings operations.
#[derive(Debug, Subcommand)]
pub enum ConfigCommand {
    /// Show which settings file is used and whether it exists.
    Path,
    /// Show the settings file (or every effective setting with --effective).
    Show {
        /// Show every setting, including defaults the file doesn't set.
        #[arg(long)]
        effective: bool,
    },
    /// List every setting with its current value.
    Keys,
    /// Show one setting's value, for example `ui.layout`.
    Get {
        /// Dotted setting name.
        key: String,
    },
    /// Change one setting, for example `ui.layout studio`.
    Set {
        /// Dotted setting name.
        key: String,
        /// New value (JSON, or plain text for strings).
        value: String,
    },
    /// Remove one setting from the file so it returns to its default.
    Unset {
        /// Dotted setting name.
        key: String,
    },
    /// Reset the file to all defaults (keeps only the schema reference).
    Reset {
        /// Required: confirms you want to discard every change.
        #[arg(long)]
        force: bool,
    },
    /// Check the settings file and report every problem.
    Validate,
    /// Create a settings file containing every default.
    Init {
        /// Replace the file if it already exists.
        #[arg(long)]
        force: bool,
    },
    /// Print (or write) the JSON Schema for settings files.
    Schema {
        /// Write to this file instead of the screen.
        #[arg(short, long, value_name = "FILE")]
        output: Option<PathBuf>,
        /// Replace the output file if it already exists.
        #[arg(long, requires = "output")]
        force: bool,
    },
}

/// Parses the process arguments. Help, version and usage errors come back
/// as [`CliError::Clap`] so they flow through the one exit path.
///
/// # Errors
///
/// Returns [`CliError::Clap`] for help, version and invalid usage.
pub fn parse_args() -> Result<Cli, CliError> {
    Cli::try_parse().map_err(CliError::Clap)
}

#[cfg(test)]
mod tests {
    use super::Cli;
    use clap::CommandFactory;

    /// clap's own consistency check for the whole command definition.
    #[test]
    fn command_definition_is_valid() {
        Cli::command().debug_assert();
    }
}
