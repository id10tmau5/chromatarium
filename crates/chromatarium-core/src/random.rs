// =============================================================================
// Name:             random.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Seeded, deterministic random colors for Shuffle and demo
//                   mode. Same seed, same colors, on every platform, which is
//                   what makes demo recordings repeatable.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: color.rs, oklab.rs, ../../chromatarium-cli/src/commands/random.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Deterministic random colors.
//!
//! **Not for security.** `SplitMix64` is a fast, well-distributed generator
//! for visuals and tests. Never use it for anything secret.

use crate::color::Color;
use crate::oklab::Oklch;

/// How many random OKLCH samples to try before falling back to gamut
/// mapping. Most samples land in gamut, so this is rarely reached.
const MAX_ATTEMPTS: u32 = 64;

/// The `SplitMix64` pseudo-random generator (Steele, Lea and Flood, 2014).
#[derive(Clone, Debug)]
pub struct SplitMix64 {
    state: u64,
}

impl SplitMix64 {
    /// Creates a generator from a seed. Any `u64` (including 0) is fine.
    #[must_use]
    pub const fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    /// Next 64 random bits.
    pub fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// Next value in `0.0..1.0`, using the top 53 bits (a full f64 mantissa).
    #[allow(
        clippy::cast_precision_loss,
        reason = "a 53-bit integer converts to f64 exactly"
    )]
    pub fn next_f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1_u64 << 53) as f64
    }

    /// Next value in `min..max`.
    pub fn next_range(&mut self, min: f64, max: f64) -> f64 {
        min + (max - min) * self.next_f64()
    }
}

/// A random, pleasant, displayable color.
///
/// Samples OKLCH with lightness 0.30–0.92 and chroma 0.03–0.30, so results
/// skip near-black, near-white and dull grey (which make boring demos), and
/// keeps the first sample that fits in sRGB.
pub fn random_color(rng: &mut SplitMix64) -> Color {
    let mut fallback = Color::from_srgb8(crate::rgb::Srgb8::new(128, 128, 128));
    for _ in 0..MAX_ATTEMPTS {
        let sample = Oklch {
            l: rng.next_range(0.30, 0.92),
            c: rng.next_range(0.03, 0.30),
            h: rng.next_range(0.0, 360.0),
        };
        let Ok(color) = Color::from_oklch(sample) else {
            continue;
        };
        if color.in_srgb_gamut() {
            return color;
        }
        fallback = color;
    }
    fallback.to_srgb_gamut()
}

#[cfg(test)]
mod tests {
    use super::{SplitMix64, random_color};

    #[test]
    fn known_first_outputs() {
        // Published reference values for SplitMix64 with seed 0.
        let mut rng = SplitMix64::new(0);
        assert_eq!(rng.next_u64(), 0xE220_A839_7B1D_CDAF);
        assert_eq!(rng.next_u64(), 0x6E78_9E6A_A1B9_65F4);
    }

    #[test]
    fn same_seed_same_colors() {
        let mut a = SplitMix64::new(42);
        let mut b = SplitMix64::new(42);
        for _ in 0..20 {
            assert_eq!(
                random_color(&mut a).to_srgb8(),
                random_color(&mut b).to_srgb8()
            );
        }
    }

    #[test]
    fn colors_are_displayable_and_floats_in_range() {
        let mut rng = SplitMix64::new(7);
        for _ in 0..200 {
            assert!(random_color(&mut rng).in_srgb_gamut());
            let x = rng.next_f64();
            assert!((0.0..1.0).contains(&x));
        }
    }
}
