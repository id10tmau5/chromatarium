<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Readme for the chromatarium-core crate: usage, features
                    and licensing (shown on crates.io and docs.rs once
                    published).
  Requirements:     None
  Associated Files: Cargo.toml, src/lib.rs, LICENSE-MIT, LICENSE-APACHE
  SPDX-License-Identifier: MIT OR Apache-2.0
  ==============================================================================
-->

# chromatarium-core

The color engine behind [Chromatarium](https://github.com/id10tmau5/chromatarium): a pure-Rust, no-`unsafe`, no-I/O library that the Chromatarium CLI, local server and web app (via WebAssembly) all share.

## Usage

```rust
use chromatarium_core::{parse_color, ColorReport, HexCase, nearest_css_name, opposite};

let color = parse_color("oklch(0.6 0.12 200)")?;
println!("{}", color.to_srgb8().hex_upper());          // closest sRGB hex
println!("{}", nearest_css_name(color).name);           // nearest CSS name
println!("{}", opposite(color).to_srgb8().hex_upper()); // hue flipped

let report = ColorReport::new("my color", None, color, HexCase::Upper);
std::fs::write("color.md", report.to_markdown())?;
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Features

- **Parsing:** hex, `rgb()`, `hsl()`, `oklch()`, `oklab()`, `color(display-p3 ...)`, `color(srgb ...)`, ANSI indexes and escape sequences, and the 148 CSS names. Strict, with errors that explain the fix, and never panics (fuzzed and property-tested).
- **Spaces:** sRGB, linear sRGB, HSL, HSV, OKLab, OKLCH, CIELAB (D65), Display P3, approximate CMYK.
- **Gamut:** sRGB and Display P3 checks; CSS Color 4 gamut mapping.
- **Distance:** ΔE OK (×100) and CIEDE2000.
- **Terminal:** nearest ANSI 256 and 16 colors; truecolor and 256-color escape sequences.
- **Names:** nearest CSS name, "did you mean" suggestions, generated descriptive names.
- **Mirror:** opposite (OKLCH hue + 180°) and inverse (255 − RGB).
- **Contrast:** WCAG 2 relative luminance, contrast ratio and AA/AAA levels.
- **Light:** additive mixing of colored lights in linear light, with a flag when the mix is brighter than a screen can show.
- **Random:** seeded `SplitMix64` colors, identical on every platform.
- **Reports:** every code for a color, with `.txt` and `.md` export; enable the `serde` feature for JSON.

Every formatted string parses back to the same 8-bit color; this is verified for all 16.7 million colors.

## Cargo features

| Feature | Default | Adds |
|---|:-:|---|
| `serde` | no | `Serialize` for reports and color types |

## License

Licensed under either of

- Apache License, Version 2.0 ([LICENSE-APACHE](LICENSE-APACHE))
- MIT license ([LICENSE-MIT](LICENSE-MIT))

at your option.

Unless you explicitly state otherwise, any contribution intentionally submitted for inclusion in this crate by you, as defined in the Apache-2.0 license, shall be dual licensed as above, without any additional terms or conditions.

The rest of the Chromatarium repository (apps, CLI, server) is licensed under AGPL-3.0-or-later. See the repository root `LICENSE`.
