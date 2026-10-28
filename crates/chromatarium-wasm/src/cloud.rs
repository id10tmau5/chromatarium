// =============================================================================
// Name:             cloud.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The 3D color space for Dive, in one call: an even grid
//                   through the sRGB cube, converted to OKLab, returned as a
//                   flat Float32Array of [L, a, b, r, g, b] per point. One
//                   batch call instead of thousands of tiny ones, because
//                   crossing into WebAssembly costs more than the math.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: lib.rs, ../../../apps/web/src/three/color-space.ts,
//                   ../../../packages/core-wasm/src/engine.ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Sample points of the sRGB gamut in OKLab.

#![forbid(unsafe_code)]

use chromatarium_core::Color;

use crate::envelope::ApiError;

/// Fewest grid steps per channel (2 = the cube's 8 corners).
pub const MIN_STEPS: u32 = 2;
/// Most grid steps per channel: 40³ = 64,000 points, about 1.5 MiB.
pub const MAX_STEPS: u32 = 40;
/// Floats per point: OKLab L, a, b, then sRGB r, g, b (0–1).
pub const FLOATS_PER_POINT: usize = 6;

/// Samples `steps`³ evenly spaced sRGB colors and returns them as
/// `[L, a, b, r, g, b]` per point (OKLab, then gamma-encoded sRGB 0–1).
///
/// # Errors
///
/// [`ApiError`] if `steps` is outside [`MIN_STEPS`]–[`MAX_STEPS`].
pub fn gamut_cloud(steps: u32) -> Result<Vec<f32>, ApiError> {
    if !(MIN_STEPS..=MAX_STEPS).contains(&steps) {
        return Err(ApiError::new(format!(
            "the color space can be sampled with {MIN_STEPS} to {MAX_STEPS} steps per channel, not {steps}"
        )));
    }
    let n = steps as usize;
    let mut out = Vec::with_capacity(n * n * n * FLOATS_PER_POINT);
    let unit = |i: u32| f64::from(i) / f64::from(steps - 1);
    for r in 0..steps {
        for g in 0..steps {
            for b in 0..steps {
                let rgb = [unit(r), unit(g), unit(b)];
                // Grid values are always within 0–1, so this can't fail.
                let Ok(color) = Color::from_srgb(rgb) else {
                    continue;
                };
                let lab = color.to_oklab();
                #[expect(
                    clippy::cast_possible_truncation,
                    reason = "f32 is ample precision for drawing points"
                )]
                out.extend([lab.l, lab.a, lab.b, rgb[0], rgb[1], rgb[2]].map(|v| v as f32));
            }
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::{FLOATS_PER_POINT, MAX_STEPS, gamut_cloud};

    #[test]
    fn samples_the_cube_in_oklab() {
        let cloud = gamut_cloud(3).unwrap();
        assert_eq!(cloud.len(), 27 * FLOATS_PER_POINT);
        // First point is black (L 0), last is white (L 1, a and b near 0).
        assert!(cloud[0].abs() < 1e-6);
        let last = &cloud[cloud.len() - FLOATS_PER_POINT..];
        assert!((last[0] - 1.0).abs() < 1e-4 && last[1].abs() < 1e-4 && last[2].abs() < 1e-4);
        assert_eq!(&last[3..], &[1.0, 1.0, 1.0]);
        for point in cloud.chunks(FLOATS_PER_POINT) {
            assert!((0.0..=1.0001).contains(&point[0]));
            assert!(point[1].abs() < 0.4 && point[2].abs() < 0.4);
        }
    }

    #[test]
    fn rejects_out_of_range_steps() {
        assert!(gamut_cloud(1).is_err());
        assert!(gamut_cloud(MAX_STEPS + 1).is_err());
        assert_eq!(
            gamut_cloud(MAX_STEPS).unwrap().len(),
            40 * 40 * 40 * FLOATS_PER_POINT
        );
    }
}
