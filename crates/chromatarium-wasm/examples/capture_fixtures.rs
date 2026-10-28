// =============================================================================
// Name:             capture_fixtures.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Prints the cross-language contract fixtures. Run:
//                   cargo run -p chromatarium-wasm --example capture_fixtures
//                     > packages/core-wasm/test/fixtures/envelopes.json
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: ../src/fixtures.rs,
//                   ../../../packages/core-wasm/test/fixtures/envelopes.json
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Fixture capture tool.

use std::io::Write;

/// Writes the fixtures to stdout. Calls functions only.
fn main() -> std::process::ExitCode {
    let text = chromatarium_wasm::fixtures::capture_pretty();
    match std::io::stdout().lock().write_all(text.as_bytes()) {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(error) => {
            let _ = writeln!(
                std::io::stderr(),
                "capture_fixtures: could not write output: {error}"
            );
            std::process::ExitCode::FAILURE
        }
    }
}
