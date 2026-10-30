// =============================================================================
// Name:             main.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Entry point for chromatarium-server. Following the
//                   project rule, main() only calls functions: parse the
//                   options, run the server, report how it ended.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: lib.rs, server.rs, cli.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! `chromatarium-server`: Chromatarium, served from this computer.

use std::process::ExitCode;

use chromatarium_server::{cli, server};

/// Program entry point. Calls functions only.
fn main() -> ExitCode {
    let options = cli::parse();
    finish(server::run(&options))
}

/// Turns the outcome into an exit code, printing any error.
fn finish(outcome: Result<(), String>) -> ExitCode {
    match outcome {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("chromatarium-server: {message}");
            ExitCode::FAILURE
        }
    }
}
