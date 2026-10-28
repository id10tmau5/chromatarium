// =============================================================================
// Name:             names.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Color names: lookup of the 148 CSS named colors (name to
//                   color), nearest named color (color to name), and a
//                   generated descriptive name such as "Deep muted teal"
//                   for colors that have no official name.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: suggest.rs, distance.rs, parse.rs, report.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Color names.
//!
//! Most of the 16.7 million hex colors have no official name. Chromatarium
//! offers two things instead:
//!
//! 1. The **nearest CSS named color** and how far away it is.
//! 2. A **generated description** built from lightness, colorfulness and hue
//!    family. It is approximate by design: a helpful label, not a standard.

use crate::color::Color;
use crate::distance::delta_e_ok_raw;
use crate::rgb::Srgb8;
use crate::suggest::closest_match;

/// The CSS Color Module Level 4 named colors, alphabetical.
///
/// The third field marks aliases (duplicate spellings such as `grey` for
/// `gray`, `aqua` for `cyan`). Aliases still parse, but nearest-name results
/// always use the primary spelling so answers are consistent.
pub const CSS_NAMED_COLORS: &[(&str, Srgb8, bool)] = &[
    ("aliceblue", Srgb8::new(240, 248, 255), false),
    ("antiquewhite", Srgb8::new(250, 235, 215), false),
    ("aqua", Srgb8::new(0, 255, 255), true),
    ("aquamarine", Srgb8::new(127, 255, 212), false),
    ("azure", Srgb8::new(240, 255, 255), false),
    ("beige", Srgb8::new(245, 245, 220), false),
    ("bisque", Srgb8::new(255, 228, 196), false),
    ("black", Srgb8::new(0, 0, 0), false),
    ("blanchedalmond", Srgb8::new(255, 235, 205), false),
    ("blue", Srgb8::new(0, 0, 255), false),
    ("blueviolet", Srgb8::new(138, 43, 226), false),
    ("brown", Srgb8::new(165, 42, 42), false),
    ("burlywood", Srgb8::new(222, 184, 135), false),
    ("cadetblue", Srgb8::new(95, 158, 160), false),
    ("chartreuse", Srgb8::new(127, 255, 0), false),
    ("chocolate", Srgb8::new(210, 105, 30), false),
    ("coral", Srgb8::new(255, 127, 80), false),
    ("cornflowerblue", Srgb8::new(100, 149, 237), false),
    ("cornsilk", Srgb8::new(255, 248, 220), false),
    ("crimson", Srgb8::new(220, 20, 60), false),
    ("cyan", Srgb8::new(0, 255, 255), false),
    ("darkblue", Srgb8::new(0, 0, 139), false),
    ("darkcyan", Srgb8::new(0, 139, 139), false),
    ("darkgoldenrod", Srgb8::new(184, 134, 11), false),
    ("darkgray", Srgb8::new(169, 169, 169), false),
    ("darkgreen", Srgb8::new(0, 100, 0), false),
    ("darkgrey", Srgb8::new(169, 169, 169), true),
    ("darkkhaki", Srgb8::new(189, 183, 107), false),
    ("darkmagenta", Srgb8::new(139, 0, 139), false),
    ("darkolivegreen", Srgb8::new(85, 107, 47), false),
    ("darkorange", Srgb8::new(255, 140, 0), false),
    ("darkorchid", Srgb8::new(153, 50, 204), false),
    ("darkred", Srgb8::new(139, 0, 0), false),
    ("darksalmon", Srgb8::new(233, 150, 122), false),
    ("darkseagreen", Srgb8::new(143, 188, 143), false),
    ("darkslateblue", Srgb8::new(72, 61, 139), false),
    ("darkslategray", Srgb8::new(47, 79, 79), false),
    ("darkslategrey", Srgb8::new(47, 79, 79), true),
    ("darkturquoise", Srgb8::new(0, 206, 209), false),
    ("darkviolet", Srgb8::new(148, 0, 211), false),
    ("deeppink", Srgb8::new(255, 20, 147), false),
    ("deepskyblue", Srgb8::new(0, 191, 255), false),
    ("dimgray", Srgb8::new(105, 105, 105), false),
    ("dimgrey", Srgb8::new(105, 105, 105), true),
    ("dodgerblue", Srgb8::new(30, 144, 255), false),
    ("firebrick", Srgb8::new(178, 34, 34), false),
    ("floralwhite", Srgb8::new(255, 250, 240), false),
    ("forestgreen", Srgb8::new(34, 139, 34), false),
    ("fuchsia", Srgb8::new(255, 0, 255), true),
    ("gainsboro", Srgb8::new(220, 220, 220), false),
    ("ghostwhite", Srgb8::new(248, 248, 255), false),
    ("gold", Srgb8::new(255, 215, 0), false),
    ("goldenrod", Srgb8::new(218, 165, 32), false),
    ("gray", Srgb8::new(128, 128, 128), false),
    ("green", Srgb8::new(0, 128, 0), false),
    ("greenyellow", Srgb8::new(173, 255, 47), false),
    ("grey", Srgb8::new(128, 128, 128), true),
    ("honeydew", Srgb8::new(240, 255, 240), false),
    ("hotpink", Srgb8::new(255, 105, 180), false),
    ("indianred", Srgb8::new(205, 92, 92), false),
    ("indigo", Srgb8::new(75, 0, 130), false),
    ("ivory", Srgb8::new(255, 255, 240), false),
    ("khaki", Srgb8::new(240, 230, 140), false),
    ("lavender", Srgb8::new(230, 230, 250), false),
    ("lavenderblush", Srgb8::new(255, 240, 245), false),
    ("lawngreen", Srgb8::new(124, 252, 0), false),
    ("lemonchiffon", Srgb8::new(255, 250, 205), false),
    ("lightblue", Srgb8::new(173, 216, 230), false),
    ("lightcoral", Srgb8::new(240, 128, 128), false),
    ("lightcyan", Srgb8::new(224, 255, 255), false),
    ("lightgoldenrodyellow", Srgb8::new(250, 250, 210), false),
    ("lightgray", Srgb8::new(211, 211, 211), false),
    ("lightgreen", Srgb8::new(144, 238, 144), false),
    ("lightgrey", Srgb8::new(211, 211, 211), true),
    ("lightpink", Srgb8::new(255, 182, 193), false),
    ("lightsalmon", Srgb8::new(255, 160, 122), false),
    ("lightseagreen", Srgb8::new(32, 178, 170), false),
    ("lightskyblue", Srgb8::new(135, 206, 250), false),
    ("lightslategray", Srgb8::new(119, 136, 153), false),
    ("lightslategrey", Srgb8::new(119, 136, 153), true),
    ("lightsteelblue", Srgb8::new(176, 196, 222), false),
    ("lightyellow", Srgb8::new(255, 255, 224), false),
    ("lime", Srgb8::new(0, 255, 0), false),
    ("limegreen", Srgb8::new(50, 205, 50), false),
    ("linen", Srgb8::new(250, 240, 230), false),
    ("magenta", Srgb8::new(255, 0, 255), false),
    ("maroon", Srgb8::new(128, 0, 0), false),
    ("mediumaquamarine", Srgb8::new(102, 205, 170), false),
    ("mediumblue", Srgb8::new(0, 0, 205), false),
    ("mediumorchid", Srgb8::new(186, 85, 211), false),
    ("mediumpurple", Srgb8::new(147, 112, 219), false),
    ("mediumseagreen", Srgb8::new(60, 179, 113), false),
    ("mediumslateblue", Srgb8::new(123, 104, 238), false),
    ("mediumspringgreen", Srgb8::new(0, 250, 154), false),
    ("mediumturquoise", Srgb8::new(72, 209, 204), false),
    ("mediumvioletred", Srgb8::new(199, 21, 133), false),
    ("midnightblue", Srgb8::new(25, 25, 112), false),
    ("mintcream", Srgb8::new(245, 255, 250), false),
    ("mistyrose", Srgb8::new(255, 228, 225), false),
    ("moccasin", Srgb8::new(255, 228, 181), false),
    ("navajowhite", Srgb8::new(255, 222, 173), false),
    ("navy", Srgb8::new(0, 0, 128), false),
    ("oldlace", Srgb8::new(253, 245, 230), false),
    ("olive", Srgb8::new(128, 128, 0), false),
    ("olivedrab", Srgb8::new(107, 142, 35), false),
    ("orange", Srgb8::new(255, 165, 0), false),
    ("orangered", Srgb8::new(255, 69, 0), false),
    ("orchid", Srgb8::new(218, 112, 214), false),
    ("palegoldenrod", Srgb8::new(238, 232, 170), false),
    ("palegreen", Srgb8::new(152, 251, 152), false),
    ("paleturquoise", Srgb8::new(175, 238, 238), false),
    ("palevioletred", Srgb8::new(219, 112, 147), false),
    ("papayawhip", Srgb8::new(255, 239, 213), false),
    ("peachpuff", Srgb8::new(255, 218, 185), false),
    ("peru", Srgb8::new(205, 133, 63), false),
    ("pink", Srgb8::new(255, 192, 203), false),
    ("plum", Srgb8::new(221, 160, 221), false),
    ("powderblue", Srgb8::new(176, 224, 230), false),
    ("purple", Srgb8::new(128, 0, 128), false),
    ("rebeccapurple", Srgb8::new(102, 51, 153), false),
    ("red", Srgb8::new(255, 0, 0), false),
    ("rosybrown", Srgb8::new(188, 143, 143), false),
    ("royalblue", Srgb8::new(65, 105, 225), false),
    ("saddlebrown", Srgb8::new(139, 69, 19), false),
    ("salmon", Srgb8::new(250, 128, 114), false),
    ("sandybrown", Srgb8::new(244, 164, 96), false),
    ("seagreen", Srgb8::new(46, 139, 87), false),
    ("seashell", Srgb8::new(255, 245, 238), false),
    ("sienna", Srgb8::new(160, 82, 45), false),
    ("silver", Srgb8::new(192, 192, 192), false),
    ("skyblue", Srgb8::new(135, 206, 235), false),
    ("slateblue", Srgb8::new(106, 90, 205), false),
    ("slategray", Srgb8::new(112, 128, 144), false),
    ("slategrey", Srgb8::new(112, 128, 144), true),
    ("snow", Srgb8::new(255, 250, 250), false),
    ("springgreen", Srgb8::new(0, 255, 127), false),
    ("steelblue", Srgb8::new(70, 130, 180), false),
    ("tan", Srgb8::new(210, 180, 140), false),
    ("teal", Srgb8::new(0, 128, 128), false),
    ("thistle", Srgb8::new(216, 191, 216), false),
    ("tomato", Srgb8::new(255, 99, 71), false),
    ("turquoise", Srgb8::new(64, 224, 208), false),
    ("violet", Srgb8::new(238, 130, 238), false),
    ("wheat", Srgb8::new(245, 222, 179), false),
    ("white", Srgb8::new(255, 255, 255), false),
    ("whitesmoke", Srgb8::new(245, 245, 245), false),
    ("yellow", Srgb8::new(255, 255, 0), false),
    ("yellowgreen", Srgb8::new(154, 205, 50), false),
];

/// A named color chosen as the closest match.
#[derive(Clone, Copy, Debug, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct NameMatch {
    /// The CSS name, for example `teal`.
    pub name: &'static str,
    /// The named color's value.
    pub color: Srgb8,
    /// ΔE OK (×100) from the requested color; 0 means an exact match.
    pub delta_e: f64,
}

impl NameMatch {
    /// True when the color is (visually) exactly this named color.
    #[must_use]
    pub fn is_exact(&self) -> bool {
        self.delta_e < 0.05
    }
}

/// Normalizes a name for lookup: lowercase, with spaces, hyphens and
/// underscores removed, so "Rebecca Purple" and "rebecca-purple" both work.
#[must_use]
pub fn normalize_name(input: &str) -> String {
    input
        .chars()
        .filter(|c| !matches!(c, ' ' | '-' | '_'))
        .flat_map(char::to_lowercase)
        .collect()
}

/// Looks up a CSS named color (case- and spacing-insensitive).
#[must_use]
pub fn lookup_css_name(input: &str) -> Option<Srgb8> {
    let wanted = normalize_name(input);
    CSS_NAMED_COLORS
        .iter()
        .find(|(name, _, _)| *name == wanted)
        .map(|(_, color, _)| *color)
}

/// The closest known name to a misspelled one, for "did you mean" hints.
#[must_use]
pub fn suggest_css_name(input: &str) -> Option<&'static str> {
    let wanted = normalize_name(input);
    closest_match(&wanted, CSS_NAMED_COLORS.iter().map(|(name, _, _)| *name))
}

/// The nearest CSS named color (primary spellings only).
#[must_use]
pub fn nearest_css_name(color: Color) -> NameMatch {
    let target = color.to_oklab();
    let mut best = NameMatch {
        name: "black",
        color: Srgb8::new(0, 0, 0),
        delta_e: f64::MAX,
    };
    for (name, value, is_alias) in CSS_NAMED_COLORS {
        if *is_alias {
            continue;
        }
        let distance = delta_e_ok_raw(target, Color::from_srgb8(*value).to_oklab()) * 100.0;
        if distance < best.delta_e {
            best = NameMatch {
                name,
                color: *value,
                delta_e: distance,
            };
        }
    }
    best
}

/// Hue families by their typical OKLCH hue angle, in degrees.
const HUE_FAMILIES: [(f64, &str); 14] = [
    (25.0, "red"),
    (50.0, "orange"),
    (75.0, "amber"),
    (100.0, "yellow"),
    (125.0, "lime"),
    (145.0, "green"),
    (172.0, "turquoise"),
    (200.0, "cyan"),
    (235.0, "azure"),
    (262.0, "blue"),
    (282.0, "indigo"),
    (305.0, "violet"),
    (335.0, "magenta"),
    (355.0, "rose"),
];

/// Generates a descriptive name such as "Deep muted teal" or "Pale vivid rose".
///
/// Built from three parts, each optional: a lightness word, an intensity
/// word, and the nearest hue family. Near-greys get grey-scale names.
#[must_use]
pub fn describe(color: Color) -> String {
    let lch = color.to_srgb_gamut().to_oklch();
    if lch.c < 0.022 {
        return grey_name(lch.l).to_owned();
    }
    let lightness = match lch.l {
        l if l < 0.38 => "deep",
        l if l < 0.52 => "dark",
        l if l < 0.70 => "",
        l if l < 0.84 => "light",
        _ => "pale",
    };
    let intensity = match lch.c {
        c if c < 0.06 => "muted",
        c if c < 0.11 => "soft",
        c if c > 0.17 => "vivid",
        _ => "",
    };
    // Teal and cyan share a hue; teal is simply the darker one (CSS teal
    // sits at OKLCH lightness 0.54, cyan at 0.91).
    let family = match nearest_hue_family(lch.h) {
        "cyan" if lch.l < 0.70 => "teal",
        other => other,
    };
    let words: Vec<&str> = [lightness, intensity, family]
        .into_iter()
        .filter(|w| !w.is_empty())
        .collect();
    capitalize_first(&words.join(" "))
}

/// Names for near-grey colors, by lightness.
fn grey_name(lightness: f64) -> &'static str {
    match lightness {
        l if l < 0.12 => "Near black",
        l if l < 0.35 => "Charcoal",
        l if l < 0.55 => "Slate grey",
        l if l < 0.80 => "Silver grey",
        l if l < 0.97 => "Off-white",
        _ => "Near white",
    }
}

/// The hue family whose angle is closest to `hue` (going around the wheel).
fn nearest_hue_family(hue: f64) -> &'static str {
    let mut best = HUE_FAMILIES[0];
    let mut best_distance = f64::MAX;
    for family in HUE_FAMILIES {
        let raw = (family.0 - hue).abs();
        let distance = raw.min(360.0 - raw);
        if distance < best_distance {
            best_distance = distance;
            best = family;
        }
    }
    best.1
}

/// Uppercases the first character of a string.
fn capitalize_first(text: &str) -> String {
    let mut chars = text.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::{CSS_NAMED_COLORS, describe, lookup_css_name, nearest_css_name, suggest_css_name};
    use crate::color::Color;
    use crate::rgb::Srgb8;

    #[test]
    fn table_is_complete_and_sorted() {
        assert_eq!(CSS_NAMED_COLORS.len(), 148);
        assert!(
            CSS_NAMED_COLORS.windows(2).all(|w| w[0].0 < w[1].0),
            "names must stay sorted"
        );
        assert_eq!(
            CSS_NAMED_COLORS.iter().filter(|e| e.2).count(),
            9,
            "9 alias spellings"
        );
    }

    #[test]
    fn lookup_is_forgiving() {
        assert_eq!(
            lookup_css_name("RebeccaPurple"),
            Some(Srgb8::new(102, 51, 153))
        );
        assert_eq!(
            lookup_css_name("rebecca purple"),
            Some(Srgb8::new(102, 51, 153))
        );
        assert_eq!(
            lookup_css_name("dark-slate_grey"),
            Some(Srgb8::new(47, 79, 79))
        );
        assert_eq!(lookup_css_name("notacolor"), None);
        assert_eq!(suggest_css_name("rebecapurple"), Some("rebeccapurple"));
    }

    #[test]
    fn nearest_name_prefers_primary_spellings() {
        let grey = Color::from_srgb8(Srgb8::new(128, 128, 128));
        assert_eq!(nearest_css_name(grey).name, "gray");
        let cyan = Color::from_srgb8(Srgb8::new(0, 255, 255));
        let found = nearest_css_name(cyan);
        assert_eq!(found.name, "cyan");
        assert!(found.is_exact());
    }

    #[test]
    fn descriptions() {
        assert_eq!(
            describe(Color::from_srgb8(Srgb8::new(0, 0, 0))),
            "Near black"
        );
        assert_eq!(
            describe(Color::from_srgb8(Srgb8::new(255, 255, 255))),
            "Near white"
        );
        let red = describe(Color::from_srgb8(Srgb8::new(255, 0, 0)));
        assert!(red.contains("red"), "{red}");
        let teal = describe(Color::from_srgb8(Srgb8::new(0, 128, 128)));
        assert!(teal.ends_with("teal"), "{teal}");
        let cyan = describe(Color::from_srgb8(Srgb8::new(0, 255, 255)));
        assert!(cyan.ends_with("cyan"), "{cyan}");
    }
}
