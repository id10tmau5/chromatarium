// =============================================================================
// Name:             lib.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Crate root for chromatarium-core: declares the modules
//                   and re-exports the public API (Color, parsing, formats,
//                   names, ANSI, distances, gamut, mirror, random, reports).
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: Cargo.toml, README.md, every file in src/ (contrast.rs new in checkpoint 3, mix.rs in checkpoint 4)
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! # chromatarium-core
//!
//! The color engine behind [Chromatarium](https://github.com/id10tmau5/chromatarium).
//!
//! ```
//! use chromatarium_core::{parse_color, ColorReport, HexCase};
//!
//! let color = parse_color("rgb(58, 127, 140)").expect("valid color");
//! assert_eq!(color.to_srgb8().hex_upper(), "#3A7F8C");
//!
//! let report = ColorReport::new("rgb(58, 127, 140)", None, color, HexCase::Upper);
//! println!("{}", report.to_text());
//! ```
//!
//! This crate is licensed `MIT OR Apache-2.0` so it can be reused anywhere,
//! while the Chromatarium apps themselves are `AGPL-3.0-or-later`.
//!
//! ## Design rules (apply to everything added to this crate)
//!
//! * No `unsafe` code (enforced by the workspace lint `unsafe_code = "forbid"`).
//! * No panics on user input: every parser returns a `Result` with an error
//!   that says what was wrong and how to fix it.
//! * No I/O and no clock. The core is pure math so it behaves identically in
//!   the CLI, the local server and the browser (via WebAssembly).
//! * One canonical value per color (extended linear sRGB, see [`Color`]);
//!   every other format is derived from it on demand.
//!
//! ## Module map
//!
//! | Module | Responsibility |
//! |---|---|
//! | [`color`] | The [`Color`] type and its conversions |
//! | [`parse`] | Text → color, with helpful errors |
//! | [`format`](mod@format) | Color → copy-ready strings |
//! | [`report`] | Everything about one color, plus `.txt` / `.md` export |
//! | [`names`] | CSS names, nearest name, descriptive names |
//! | [`ansi`] | Terminal palettes, nearest match, escape sequences |
//! | [`distance`] | ΔE OK and CIEDE2000 |
//! | [`contrast`] | WCAG 2 luminance and contrast ratio |
//! | [`mix`] | Additive mixing of colored lights |
//! | [`transform`] | Opposite and inverse colors |
//! | [`random`] | Seeded random colors |
//! | [`suggest`] | "Did you mean" typo suggestions |

pub mod ansi;
pub mod color;
pub mod contrast;
pub mod distance;
pub mod error;
pub mod format;
pub mod hsl;
pub mod mix;
pub mod names;
pub mod oklab;
pub mod parse;
pub mod random;
pub mod report;
pub mod rgb;
pub mod suggest;
pub mod transform;
pub mod version;
pub mod xyz;

mod gamut;
mod math;

pub use ansi::{AnsiMatch, Layer, nearest_ansi16, nearest_ansi256};
pub use color::{Cmyk, Color};
pub use contrast::{ContrastLevel, contrast_level, contrast_ratio, relative_luminance};
pub use distance::{delta_e_2000, delta_e_ok};
pub use error::{ColorError, ParseError};
pub use format::HexCase;
pub use hsl::{Hsl, Hsv};
pub use mix::{LightMix, MAX_INTENSITY, MAX_LIGHTS, MixError, mix_lights};
pub use names::{NameMatch, describe, lookup_css_name, nearest_css_name};
pub use oklab::{Oklab, Oklch};
pub use parse::{InputKind, MAX_INPUT_LENGTH, ParsedColor, parse_color, parse_color_detailed};
pub use random::{SplitMix64, random_color};
pub use report::ColorReport;
pub use rgb::Srgb8;
pub use transform::{inverse, opposite};
pub use version::{CRATE_NAME, VERSION, parse_three_part_version, version, version_parts};
pub use xyz::CieLab;
