// =============================================================================
// Name:             main.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Entry point for the `chromatarium` command. Following the
//                   project rule, main() only calls functions: parse the
//                   command line, run the command, and turn the outcome into
//                   a process exit code.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: cli.rs, exit.rs, commands/mod.rs, Cargo.toml
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The `chromatarium` command-line tool.
//!
//! Run `chromatarium --help` for the command list, or see the README.

mod cli;
mod commands;
mod exit;
mod input;
mod output;

use std::process::ExitCode;

/// Program entry point. Calls functions only; contains no logic of its own.
fn main() -> ExitCode {
    let outcome = cli::parse_args().and_then(|parsed| commands::run(&parsed));
    exit::finish(outcome)
}
