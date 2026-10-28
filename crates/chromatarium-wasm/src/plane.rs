// =============================================================================
// Name:             plane.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Renders the 2D picker's color plane in one batched call:
//                   an RGBA image of every hue (left to right) and chroma
//                   (top = most colorful) at one OKLCH lightness. Colors a
//                   standard screen can't show come back transparent.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: api.rs, ../../../apps/web/src/tools/picker/PlaneCanvas.tsx
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The hue × chroma plane image.
//!
//! One call fills the whole image instead of one call per pixel, because
//! crossing the JavaScript/WebAssembly boundary costs more than the color
//! math (see "Rendering" in docs/ARCHITECTURE.md).

#![forbid(unsafe_code)]

use chromatarium_core::{Color, Oklch};

use crate::envelope::ApiError;

/// Largest width or height accepted, in pixels. 1024×1024×4 bytes is 4 MiB,
/// which bounds memory use however the function is called.
pub const MAX_SIDE: u32 = 1024;
/// Largest chroma the plane can span (sRGB never exceeds about 0.37).
pub const MAX_CHROMA: f64 = 0.5;

/// Validated plane parameters.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Plane {
    /// OKLCH lightness of every pixel, 0–1.
    pub lightness: f64,
    /// Image width (hue axis), 1–1024.
    pub width: u32,
    /// Image height (chroma axis), 1–1024.
    pub height: u32,
    /// Chroma at the top row, above 0 and at most 0.5.
    pub max_chroma: f64,
}

impl Plane {
    /// Checks every parameter, explaining any that is out of range.
    ///
    /// # Errors
    ///
    /// [`ApiError`] naming the bad parameter.
    pub fn new(lightness: f64, width: u32, height: u32, max_chroma: f64) -> Result<Self, ApiError> {
        if !(0.0..=1.0).contains(&lightness) {
            return Err(ApiError::new(format!(
                "lightness must be between 0 and 1, but is {lightness}"
            )));
        }
        if !(1..=MAX_SIDE).contains(&width) || !(1..=MAX_SIDE).contains(&height) {
            return Err(ApiError::new(format!(
                "the plane must be 1 to {MAX_SIDE} pixels on each side, but is {width}×{height}"
            )));
        }
        if !(max_chroma > 0.0 && max_chroma <= MAX_CHROMA) {
            return Err(ApiError::new(format!(
                "max chroma must be above 0 and at most {MAX_CHROMA}, but is {max_chroma}"
            )));
        }
        Ok(Self {
            lightness,
            width,
            height,
            max_chroma,
        })
    }

    /// The hue (degrees) at pixel column `x`, at the pixel's center.
    pub fn hue_at(&self, x: u32) -> f64 {
        (f64::from(x) + 0.5) / f64::from(self.width) * 360.0
    }

    /// The chroma at pixel row `y` (row 0 is the top, the most colorful).
    pub fn chroma_at(&self, y: u32) -> f64 {
        (1.0 - (f64::from(y) + 0.5) / f64::from(self.height)) * self.max_chroma
    }

    /// Renders the plane as RGBA bytes, row by row from the top.
    pub fn render(&self) -> Vec<u8> {
        let pixel_count = self.width as usize * self.height as usize;
        let mut rgba = Vec::with_capacity(pixel_count * 4);
        for y in 0..self.height {
            let chroma = self.chroma_at(y);
            for x in 0..self.width {
                let lch = Oklch {
                    l: self.lightness,
                    c: chroma,
                    h: self.hue_at(x),
                };
                match Color::from_oklch(lch) {
                    Ok(color) if color.in_srgb_gamut() => {
                        let c = color.to_srgb8();
                        rgba.extend_from_slice(&[c.r, c.g, c.b, 255]);
                    }
                    // Outside sRGB: transparent, so the page shows through.
                    _ => rgba.extend_from_slice(&[0, 0, 0, 0]),
                }
            }
        }
        rgba
    }
}

#[cfg(test)]
mod tests {
    use super::Plane;

    #[test]
    fn rejects_bad_parameters() {
        assert!(Plane::new(1.5, 10, 10, 0.3).is_err());
        assert!(Plane::new(0.5, 0, 10, 0.3).is_err());
        assert!(Plane::new(0.5, 10, 2000, 0.3).is_err());
        assert!(Plane::new(0.5, 10, 10, 0.0).is_err());
        assert!(Plane::new(0.5, 10, 10, f64::NAN).is_err());
        assert!(Plane::new(f64::NAN, 10, 10, 0.3).is_err());
    }

    #[test]
    fn renders_the_right_size_with_gamut_holes() {
        let plane = Plane::new(0.7, 36, 10, 0.37).unwrap();
        let rgba = plane.render();
        assert_eq!(rgba.len(), 36 * 10 * 4);
        let alphas: Vec<u8> = rgba.chunks(4).map(|p| p[3]).collect();
        assert!(
            alphas.contains(&0),
            "the most vivid row includes out-of-gamut colors"
        );
        assert!(
            alphas[alphas.len() - 36..].iter().all(|a| *a == 255),
            "the bottom row is near grey, always in gamut"
        );
    }

    #[test]
    fn axes_map_as_documented() {
        let plane = Plane::new(0.5, 360, 100, 0.3).unwrap();
        assert!((plane.hue_at(0) - 0.5).abs() < 1e-9);
        assert!((plane.chroma_at(0) - 0.2985).abs() < 1e-9);
        assert!(plane.chroma_at(99) < 0.002);
    }
}
