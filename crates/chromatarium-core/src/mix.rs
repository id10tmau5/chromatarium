// =============================================================================
// Name:             mix.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Additive light mixing, as light actually adds: in linear
//                   sRGB, each light scaled by its intensity. Used by Light
//                   Lab to show the color where colored lights overlap on a
//                   white surface. Also reports whether the mix is brighter
//                   than a screen can show (it "clips").
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: color.rs, rgb.rs, ../../chromatarium-wasm/src/api.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Additive mixing of colored lights.
//!
//! Light adds in *linear* light, not in the gamma-encoded values that hex
//! codes use: red `#FF0000` plus green `#00FF00` makes yellow `#FFFF00`,
//! and red at half intensity is `#BC0000`, not `#800000`.
//!
//! ```
//! use chromatarium_core::{mix_lights, parse_color};
//!
//! let red = parse_color("#FF0000").unwrap();
//! let green = parse_color("#00FF00").unwrap();
//! let mix = mix_lights(&[(red, 1.0), (green, 1.0)]).unwrap();
//! assert_eq!(mix.color.to_srgb8().hex_upper(), "#FFFF00");
//! assert!(!mix.clipped);
//! ```

use std::fmt;

use crate::color::Color;

/// Most lights accepted in one mix (Light Lab uses three).
pub const MAX_LIGHTS: usize = 16;
/// Highest intensity accepted for one light (1 is full brightness).
pub const MAX_INTENSITY: f64 = 4.0;

/// Why a mix was rejected.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum MixError {
    /// More lights than [`MAX_LIGHTS`].
    TooManyLights {
        /// How many were given.
        count: usize,
    },
    /// An intensity outside 0 to [`MAX_INTENSITY`], or not a number.
    Intensity {
        /// Which light (0-based).
        index: usize,
        /// The value given.
        value: f64,
    },
}

impl fmt::Display for MixError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::TooManyLights { count } => {
                write!(
                    f,
                    "at most {MAX_LIGHTS} lights can be mixed, but {count} were given"
                )
            }
            Self::Intensity { index, value } => write!(
                f,
                "light {} has intensity {value}; use a number from 0 to {MAX_INTENSITY}",
                index + 1
            ),
        }
    }
}

impl std::error::Error for MixError {}

/// The result of mixing lights.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct LightMix {
    /// The mixed light, which may be brighter than a screen can show.
    pub color: Color,
    /// True when any channel is above full brightness, so the displayed
    /// color is the nearest one a screen can show.
    pub clipped: bool,
}

/// Mixes lights additively. Each entry is a color and an intensity from 0
/// to [`MAX_INTENSITY`]. No lights at all is darkness (black).
///
/// # Errors
///
/// [`MixError`] if there are more than [`MAX_LIGHTS`] lights or an
/// intensity is negative, above the maximum, or not a number.
pub fn mix_lights(lights: &[(Color, f64)]) -> Result<LightMix, MixError> {
    if lights.len() > MAX_LIGHTS {
        return Err(MixError::TooManyLights {
            count: lights.len(),
        });
    }
    let mut sum = [0.0_f64; 3];
    for (index, (color, intensity)) in lights.iter().enumerate() {
        if !(0.0..=MAX_INTENSITY).contains(intensity) {
            return Err(MixError::Intensity {
                index,
                value: *intensity,
            });
        }
        // Only the displayable part of each light shines: a light can't be
        // a color the screen showing it can't produce.
        let linear = color.to_srgb_gamut().linear_srgb();
        for (total, channel) in sum.iter_mut().zip(linear) {
            *total += channel.max(0.0) * intensity;
        }
    }
    let clipped = sum.iter().any(|&c| c > 1.0 + 1e-9);
    // Every term is finite and bounded, so the sum always is too.
    let color = Color::from_linear_srgb(sum)
        .unwrap_or_else(|_| Color::from_srgb8(crate::Srgb8::new(0, 0, 0)));
    Ok(LightMix { color, clipped })
}

#[cfg(test)]
mod tests {
    use super::{MAX_INTENSITY, MAX_LIGHTS, mix_lights};
    use crate::{Color, Srgb8};

    /// A color from 8-bit channels.
    fn rgb(r: u8, g: u8, b: u8) -> Color {
        Color::from_srgb8(Srgb8::new(r, g, b))
    }

    #[test]
    fn primaries_add_to_white() {
        let mix = mix_lights(&[
            (rgb(255, 0, 0), 1.0),
            (rgb(0, 255, 0), 1.0),
            (rgb(0, 0, 255), 1.0),
        ])
        .unwrap();
        assert_eq!(mix.color.to_srgb8().hex_upper(), "#FFFFFF");
        assert!(!mix.clipped);
    }

    #[test]
    fn mixes_in_linear_light() {
        // Half-intensity red is #BC0000 in sRGB, not #800000.
        let mix = mix_lights(&[(rgb(255, 0, 0), 0.5)]).unwrap();
        assert_eq!(mix.color.to_srgb8().hex_upper(), "#BC0000");
        // Red + blue = magenta.
        let mix = mix_lights(&[(rgb(255, 0, 0), 1.0), (rgb(0, 0, 255), 1.0)]).unwrap();
        assert_eq!(mix.color.to_srgb8().hex_upper(), "#FF00FF");
    }

    #[test]
    fn reports_clipping_and_handles_darkness() {
        let mix = mix_lights(&[(rgb(255, 0, 0), 1.0), (rgb(255, 0, 0), 1.0)]).unwrap();
        assert!(mix.clipped);
        assert!(!mix.color.in_srgb_gamut());
        assert!(mix.color.to_srgb_gamut().in_srgb_gamut());
        let dark = mix_lights(&[]).unwrap();
        assert_eq!(dark.color.to_srgb8().hex_upper(), "#000000");
        assert!(!dark.clipped);
    }

    #[test]
    fn rejects_bad_input() {
        let error = mix_lights(&[(rgb(1, 2, 3), 0.5), (rgb(1, 2, 3), -0.1)]).unwrap_err();
        assert!(error.to_string().contains("light 2"));
        assert!(mix_lights(&[(rgb(1, 2, 3), MAX_INTENSITY + 0.1)]).is_err());
        assert!(mix_lights(&[(rgb(1, 2, 3), f64::NAN)]).is_err());
        let many = vec![(rgb(1, 2, 3), 0.1); MAX_LIGHTS + 1];
        assert!(mix_lights(&many).is_err());
    }
}
