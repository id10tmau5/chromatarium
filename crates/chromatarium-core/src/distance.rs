// =============================================================================
// Name:             distance.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Perceptual color difference (ΔE). ΔE OK is the default
//                   (fast, modern); CIEDE2000 is provided for comparison with
//                   print and design tools that report it.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: oklab.rs, xyz.rs, ansi.rs, names.rs, gamut.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Color difference formulas.
//!
//! **Scale:** [`delta_e_ok`] is reported ×100 so it reads on the same scale
//! as CIEDE2000: about 1 is barely perceptible, about 2–3 is a clear
//! difference side by side, and above 10 the colors are obviously different.
//! [`delta_e_ok_raw`] is the unscaled distance (CSS Color 4 uses this).

use crate::color::Color;
use crate::oklab::Oklab;
use crate::xyz::CieLab;

/// Raw Euclidean distance in OKLab (no scaling).
#[must_use]
pub fn delta_e_ok_raw(a: Oklab, b: Oklab) -> f64 {
    let dl = a.l - b.l;
    let da = a.a - b.a;
    let db = a.b - b.b;
    (dl * dl + da * da + db * db).sqrt()
}

/// ΔE OK between two colors, scaled ×100 (see module docs).
#[must_use]
pub fn delta_e_ok(a: Color, b: Color) -> f64 {
    delta_e_ok_raw(a.to_oklab(), b.to_oklab()) * 100.0
}

/// CIEDE2000 between two colors.
#[must_use]
pub fn delta_e_2000(a: Color, b: Color) -> f64 {
    ciede2000(a.to_cielab(), b.to_cielab())
}

/// The CIEDE2000 formula (Sharma, Wu and Dalal, 2005), with kL = kC = kH = 1.
///
/// Long, but each line maps to one numbered equation in the paper, which is
/// the easiest way to check it.
#[must_use]
#[allow(
    clippy::many_single_char_names,
    clippy::similar_names,
    reason = "names follow the published equations"
)]
pub fn ciede2000(lab1: CieLab, lab2: CieLab) -> f64 {
    const POW25_7: f64 = 6_103_515_625.0; // 25^7

    // Step 1: adjusted a' and chroma C', hue h'.
    let c1 = lab1.a.hypot(lab1.b);
    let c2 = lab2.a.hypot(lab2.b);
    let c_bar7 = f64::midpoint(c1, c2).powi(7);
    let g = 0.5 * (1.0 - (c_bar7 / (c_bar7 + POW25_7)).sqrt());
    let a1p = (1.0 + g) * lab1.a;
    let a2p = (1.0 + g) * lab2.a;
    let c1p = a1p.hypot(lab1.b);
    let c2p = a2p.hypot(lab2.b);
    let h1p = hue_degrees(lab1.b, a1p);
    let h2p = hue_degrees(lab2.b, a2p);

    // Step 2: differences ΔL', ΔC', ΔH'.
    let dlp = lab2.l - lab1.l;
    let dcp = c2p - c1p;
    let product = c1p * c2p;
    let dhp = if product == 0.0 {
        0.0
    } else {
        let d = h2p - h1p;
        if d > 180.0 {
            d - 360.0
        } else if d < -180.0 {
            d + 360.0
        } else {
            d
        }
    };
    let big_dhp = 2.0 * product.sqrt() * (dhp / 2.0).to_radians().sin();

    // Step 3: weighting functions.
    let l_bar = f64::midpoint(lab1.l, lab2.l);
    let c_bar_p = f64::midpoint(c1p, c2p);
    let h_bar_p = if product == 0.0 {
        h1p + h2p
    } else if (h1p - h2p).abs() <= 180.0 {
        f64::midpoint(h1p, h2p)
    } else if h1p + h2p < 360.0 {
        (h1p + h2p + 360.0) / 2.0
    } else {
        (h1p + h2p - 360.0) / 2.0
    };
    let t = 1.0 - 0.17 * (h_bar_p - 30.0).to_radians().cos()
        + 0.24 * (2.0 * h_bar_p).to_radians().cos()
        + 0.32 * (3.0 * h_bar_p + 6.0).to_radians().cos()
        - 0.20 * (4.0 * h_bar_p - 63.0).to_radians().cos();
    let d_theta = 30.0 * (-((h_bar_p - 275.0) / 25.0).powi(2)).exp();
    let c_bar_p7 = c_bar_p.powi(7);
    let r_c = 2.0 * (c_bar_p7 / (c_bar_p7 + POW25_7)).sqrt();
    let l50 = (l_bar - 50.0).powi(2);
    let s_l = 1.0 + 0.015 * l50 / (20.0 + l50).sqrt();
    let s_c = 1.0 + 0.045 * c_bar_p;
    let s_h = 1.0 + 0.015 * c_bar_p * t;
    let r_t = -(2.0 * d_theta).to_radians().sin() * r_c;

    // Step 4: combine.
    let l_term = dlp / s_l;
    let c_term = dcp / s_c;
    let h_term = big_dhp / s_h;
    (l_term * l_term + c_term * c_term + h_term * h_term + r_t * c_term * h_term).sqrt()
}

/// Hue angle in degrees (0–360) for CIEDE2000; zero when both inputs are zero.
fn hue_degrees(b: f64, a_prime: f64) -> f64 {
    if a_prime == 0.0 && b == 0.0 {
        0.0
    } else {
        crate::math::normalize_degrees(b.atan2(a_prime).to_degrees())
    }
}

#[cfg(test)]
mod tests {
    use super::{ciede2000, delta_e_ok};
    use crate::color::Color;
    use crate::rgb::Srgb8;
    use crate::xyz::CieLab;

    /// Builds a `CieLab` for the reference table.
    fn lab(l: f64, a: f64, b: f64) -> CieLab {
        CieLab { l, a, b }
    }

    #[test]
    fn ciede2000_matches_sharma_reference_pairs() {
        // Pairs 1, 3, 7, 17 and 25 from Sharma, Wu & Dalal (2005), Table 1.
        let cases = [
            (
                lab(50.0, 2.6772, -79.7751),
                lab(50.0, 0.0, -82.7485),
                2.0425,
            ),
            (
                lab(50.0, 2.8361, -74.0200),
                lab(50.0, 0.0, -82.7485),
                3.4412,
            ),
            (lab(50.0, 0.0, 0.0), lab(50.0, -1.0, 2.0), 2.3669),
            (lab(50.0, 2.5, 0.0), lab(73.0, 25.0, -18.0), 27.1492),
            (
                lab(60.2574, -34.0099, 36.2677),
                lab(60.4626, -34.1751, 39.4387),
                1.2644,
            ),
        ];
        for (a, b, expected) in cases {
            let got = ciede2000(a, b);
            assert!(
                (got - expected).abs() < 1e-4,
                "{a:?} vs {b:?}: got {got}, want {expected}"
            );
            // The formula is symmetric.
            assert!((ciede2000(b, a) - got).abs() < 1e-9);
        }
    }

    #[test]
    fn identical_colors_have_zero_distance() {
        let c = Color::from_srgb8(Srgb8::new(10, 200, 30));
        assert!(delta_e_ok(c, c).abs() < 1e-12);
        assert!(ciede2000(c.to_cielab(), c.to_cielab()).abs() < 1e-12);
    }

    #[test]
    fn black_to_white_is_100() {
        let black = Color::from_srgb8(Srgb8::new(0, 0, 0));
        let white = Color::from_srgb8(Srgb8::new(255, 255, 255));
        assert!((delta_e_ok(black, white) - 100.0).abs() < 0.1);
    }
}
