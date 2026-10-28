// =============================================================================
// Name:             properties.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Property-based tests for settings: the loader never
//                   panics on arbitrary text, and any valid file written by
//                   the dotted-key editor reloads to the same settings.
// Requirements:     Rust 1.85+ (edition 2024), proptest (dev dependency)
// Associated Files: ../src/validate.rs, ../src/path.rs,
//                   ../fuzz/fuzz_targets/parse_settings.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Property-based tests for chromatarium-config.

use chromatarium_config::{parse_settings, path};
use proptest::prelude::*;

proptest! {
    #![proptest_config(ProptestConfig::with_cases(1000))]

    /// The loader returns Ok or Err for ANY text, never panics.
    #[test]
    fn loader_never_panics(input in any::<String>()) {
        let _ = parse_settings(&input);
    }

    /// Same, for text shaped like JSON objects with real setting names.
    #[test]
    fn loader_never_panics_on_json_like_text(
        input in "\\{(\"(ui|layout|demo|colorCount|schemaVersion|__proto__)\": ?(\\{|\\}|\\[|\\]|[0-9-]{1,4}|\"[a-z]{0,8}\"|true|null),? ?){0,6}\\}"
    ) {
        let _ = parse_settings(&input);
    }

    /// Setting the demo color count to any value in range always produces a
    /// file that reloads with exactly that value; out of range is rejected.
    #[test]
    fn set_then_reload_round_trips(count in 0_u16..40) {
        let result = path::set("{}", "demo.colorCount", &count.to_string());
        if (1..=20).contains(&count) {
            let text = result.expect("in-range values are accepted");
            let settings = parse_settings(&text).expect("edited file is valid");
            prop_assert_eq!(u16::from(settings.demo.color_count), count);
        } else {
            prop_assert!(result.is_err());
        }
    }
}
