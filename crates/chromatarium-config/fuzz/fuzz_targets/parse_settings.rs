// =============================================================================
// Name:             parse_settings.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Fuzz target for the settings loader. Any panic is a bug.
//                   When a file DOES load, serializing the settings and
//                   loading them again must give identical settings.
// Requirements:     Nightly Rust, cargo-fuzz
// Associated Files: ../Cargo.toml, ../../src/validate.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

#![no_main]

use chromatarium_config::parse_settings;
use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    let Ok(text) = std::str::from_utf8(data) else { return };
    let Ok(settings) = parse_settings(text) else { return };

    // Property: valid settings survive a save-and-reload unchanged.
    let saved = serde_json::to_string(&settings).expect("settings always serialize");
    let reloaded = parse_settings(&saved).expect("saved settings always reload");
    assert_eq!(settings, reloaded);
});
