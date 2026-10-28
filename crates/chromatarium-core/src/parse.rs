// =============================================================================
// Name:             parse.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Turns text into a Color. Accepts hex codes, CSS color
//                   functions (rgb, hsl, oklch, oklab, color(display-p3)),
//                   ANSI indexes and escape sequences, and CSS color names.
//                   Strict: ambiguous or out-of-range input is rejected with
//                   a message explaining the fix, and it never panics.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: error.rs, names.rs, ansi.rs, color.rs,
//                   ../fuzz/fuzz_targets/parse_color.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Color parsing.
//!
//! Accepted forms (case-insensitive, surrounding whitespace ignored):
//!
//! | Form | Examples |
//! |---|---|
//! | Hex | `#3A7F8C`, `#3a7`, `3A7F8C` |
//! | RGB | `rgb(58, 127, 140)`, `rgb(58 127 140)`, `rgb(23% 50% 55%)` |
//! | HSL | `hsl(190 41% 39%)`, `hsl(190deg, 41%, 39%)` |
//! | OKLCH | `oklch(0.553 0.075 205)`, `oklch(55% 0.075 205deg)` |
//! | OKLab | `oklab(0.553 -0.068 -0.031)` |
//! | Display P3 / sRGB | `color(display-p3 0.3 0.5 0.55)`, `color(srgb 0.2 0.5 0.55)` |
//! | ANSI | `ansi:30`, `ansi 30` |
//! | Escape sequence | `\e[38;5;30m`, `\x1b[38;2;58;127;140m`, `\033[48;5;30m` |
//! | CSS name | `teal`, `RebeccaPurple`, `rebecca purple` |
//!
//! Not supported (and rejected with an explanation): alpha/transparency,
//! 4- and 8-digit hex, and out-of-range values.

use crate::ansi::ansi_color;
use crate::color::Color;
use crate::error::ParseError;
use crate::hsl::Hsl;
use crate::names::{lookup_css_name, suggest_css_name};
use crate::oklab::{Oklab, Oklch};
use crate::rgb::Srgb8;

/// Longest input accepted, in characters. Real color strings are far
/// shorter; the cap bounds the work done on hostile input.
pub const MAX_INPUT_LENGTH: usize = 256;

/// In CSS, 100% chroma in OKLCH (and 100% of a/b in OKLab) equals 0.4.
const OK_PERCENT_REFERENCE: f64 = 0.4;

/// What kind of input was recognized.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub enum InputKind {
    /// A hex code.
    Hex,
    /// `rgb()` / `rgba()`.
    Rgb,
    /// `hsl()` / `hsla()`.
    Hsl,
    /// `oklch()`.
    Oklch,
    /// `oklab()`.
    Oklab,
    /// `color(display-p3 ...)`.
    DisplayP3,
    /// `color(srgb ...)`.
    Srgb,
    /// `ansi:N`.
    Ansi,
    /// A terminal escape sequence.
    Escape,
    /// A CSS color name.
    Name,
}

/// A parsed color plus what kind of input it came from.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ParsedColor {
    /// The color.
    pub color: Color,
    /// How it was written.
    pub kind: InputKind,
}

/// Parses text into a [`Color`]. See the module docs for accepted forms.
///
/// # Errors
///
/// Returns a [`ParseError`] whose message explains what was wrong and how
/// to fix it.
pub fn parse_color(input: &str) -> Result<Color, ParseError> {
    parse_color_detailed(input).map(|parsed| parsed.color)
}

/// Like [`parse_color`], but also reports which input form was recognized.
///
/// # Errors
///
/// Returns a [`ParseError`] explaining the problem.
pub fn parse_color_detailed(input: &str) -> Result<ParsedColor, ParseError> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(ParseError::Empty);
    }
    let length = trimmed.chars().count();
    if length > MAX_INPUT_LENGTH {
        return Err(ParseError::TooLong {
            length,
            max: MAX_INPUT_LENGTH,
        });
    }
    // ASCII lowercase only: color syntax is ASCII, and this keeps byte
    // offsets identical between `trimmed` and `lower`.
    let lower = trimmed.to_ascii_lowercase();

    if let Some(parsed) = parse_escape(&lower)? {
        return Ok(parsed);
    }
    if let Some(open) = lower.find('(') {
        return parse_function(&lower, open);
    }
    if let Some(index_text) = strip_ansi_prefix(&lower) {
        return parse_ansi_index(index_text, trimmed);
    }
    if let Some(digits) = lower.strip_prefix('#') {
        return parse_hex(digits);
    }
    if let Some(named) = lookup_css_name(&lower) {
        return Ok(ParsedColor {
            color: Color::from_srgb8(named),
            kind: InputKind::Name,
        });
    }
    if lower.chars().all(|c| c.is_ascii_hexdigit()) {
        return parse_hex(&lower);
    }
    Err(ParseError::UnknownName {
        name: trimmed.to_owned(),
        suggestion: suggest_css_name(trimmed),
    })
}

// ---- Hex ------------------------------------------------------------------------

/// Parses the digits of a hex code (without the `#`).
fn parse_hex(digits: &str) -> Result<ParsedColor, ParseError> {
    if let Some(bad) = digits.chars().find(|c| !c.is_ascii_hexdigit()) {
        return Err(ParseError::HexDigit { found: bad });
    }
    let values: Vec<u8> = digits.bytes().map(hex_value).collect();
    let rgb = match values.as_slice() {
        // #RGB is shorthand for #RRGGBB: each digit is doubled (A -> AA).
        [r, g, b] => Srgb8::new(r * 17, g * 17, b * 17),
        [r1, r2, g1, g2, b1, b2] => Srgb8::new(r1 * 16 + r2, g1 * 16 + g2, b1 * 16 + b2),
        [_, _, _, _] | [_, _, _, _, _, _, _, _] => return Err(ParseError::AlphaNotSupported),
        _ => {
            return Err(ParseError::HexLength {
                digits: values.len(),
            });
        }
    };
    Ok(ParsedColor {
        color: Color::from_srgb8(rgb),
        kind: InputKind::Hex,
    })
}

/// Value of one ASCII hex digit (input is already validated).
fn hex_value(byte: u8) -> u8 {
    match byte {
        b'0'..=b'9' => byte - b'0',
        b'a'..=b'f' => byte - b'a' + 10,
        b'A'..=b'F' => byte - b'A' + 10,
        _ => 0,
    }
}

// ---- ANSI ---------------------------------------------------------------------

/// Returns the index part of `ansi:N` / `ansi N`, or `None` if not ANSI form.
fn strip_ansi_prefix(lower: &str) -> Option<&str> {
    lower
        .strip_prefix("ansi:")
        .or_else(|| lower.strip_prefix("ansi "))
        .map(str::trim)
}

/// Parses an ANSI palette index 0–255.
fn parse_ansi_index(text: &str, original: &str) -> Result<ParsedColor, ParseError> {
    let index = parse_u8_strict(text).ok_or_else(|| ParseError::InvalidAnsi {
        found: original.to_owned(),
    })?;
    Ok(ParsedColor {
        color: Color::from_srgb8(ansi_color(index)),
        kind: InputKind::Ansi,
    })
}

/// Parses a terminal escape sequence. Returns `Ok(None)` when the input
/// doesn't start like one, so other parsers get a turn.
fn parse_escape(lower: &str) -> Result<Option<ParsedColor>, ParseError> {
    const PREFIXES: [&str; 5] = ["\\e[", "\\x1b[", "\\033[", "\\u001b[", "\x1b["];
    let Some(body) = PREFIXES
        .iter()
        .find_map(|prefix| lower.strip_prefix(prefix))
    else {
        return Ok(None);
    };
    let invalid = || ParseError::InvalidAnsi {
        found: lower.replace('\x1b', "\\e"),
    };
    let params = body.strip_suffix('m').ok_or_else(invalid)?;
    let numbers: Vec<u8> = params
        .split(';')
        .map(parse_u8_strict)
        .collect::<Option<Vec<u8>>>()
        .ok_or_else(invalid)?;
    let rgb = match numbers.as_slice() {
        [38 | 48, 5, index] => ansi_color(*index),
        [38 | 48, 2, r, g, b] => Srgb8::new(*r, *g, *b),
        _ => return Err(invalid()),
    };
    Ok(Some(ParsedColor {
        color: Color::from_srgb8(rgb),
        kind: InputKind::Escape,
    }))
}

/// Strict 0–255 integer: 1–3 ASCII digits only (no signs, spaces or "+").
fn parse_u8_strict(text: &str) -> Option<u8> {
    let ok = !text.is_empty() && text.len() <= 3 && text.bytes().all(|b| b.is_ascii_digit());
    if ok { text.parse().ok() } else { None }
}

// ---- Functions ----------------------------------------------------------------

/// One value inside a color function.
#[derive(Clone, Copy, Debug)]
enum Value {
    /// A plain number.
    Number(f64),
    /// A percentage (the number before `%`).
    Percent(f64),
    /// The CSS `none` keyword (a missing component, treated as 0).
    None,
}

/// Parses `name(...)`, dispatching on the function name.
fn parse_function(lower: &str, open: usize) -> Result<ParsedColor, ParseError> {
    let name = lower[..open].trim().to_owned();
    let rest = &lower[open + 1..];
    // Exactly one closing parenthesis, at the very end.
    let malformed = || ParseError::MalformedFunction { name: name.clone() };
    let inner = rest.strip_suffix(')').ok_or_else(malformed)?;
    if inner.contains('(') || inner.contains(')') {
        return Err(malformed());
    }
    if inner.contains('/') {
        return Err(ParseError::AlphaNotSupported);
    }
    let tokens: Vec<&str> = inner
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|t| !t.is_empty())
        .collect();

    match name.as_str() {
        "rgb" | "rgba" => parse_rgb(&name, &tokens),
        "hsl" | "hsla" => parse_hsl(&name, &tokens),
        "oklch" => parse_oklch(&name, &tokens),
        "oklab" => parse_oklab(&name, &tokens),
        "color" => parse_color_function(&tokens),
        _ => Err(ParseError::UnknownFunction { name }),
    }
}

/// Reusable: checks the value count, treating one extra value as alpha.
fn expect_count(function: &str, tokens: &[&str], expected: usize) -> Result<(), ParseError> {
    match tokens.len() {
        n if n == expected => Ok(()),
        n if n == expected + 1 => Err(ParseError::AlphaNotSupported),
        found => Err(ParseError::ComponentCount {
            function: function.to_owned(),
            expected,
            found,
        }),
    }
}

/// `rgb(r g b)`: each 0–255 or 0%–100%.
fn parse_rgb(function: &str, tokens: &[&str]) -> Result<ParsedColor, ParseError> {
    expect_count(function, tokens, 3)?;
    let mut channels = [0.0; 3];
    for (i, (token, component)) in tokens.iter().zip(["red", "green", "blue"]).enumerate() {
        channels[i] = match parse_value(function, component, token)? {
            Value::Number(n) => checked(function, component, n, 0.0, 255.0)? / 255.0,
            Value::Percent(p) => checked(function, component, p, 0.0, 100.0)? / 100.0,
            Value::None => 0.0,
        };
    }
    Ok(ParsedColor {
        color: Color::from_srgb(channels)?,
        kind: InputKind::Rgb,
    })
}

/// `hsl(h s l)`: hue as an angle; saturation and lightness 0–100 (with or
/// without `%`).
fn parse_hsl(function: &str, tokens: &[&str]) -> Result<ParsedColor, ParseError> {
    expect_count(function, tokens, 3)?;
    let h = parse_angle(function, "hue", tokens[0])?;
    let s = parse_percent_like(function, "saturation", tokens[1])?;
    let l = parse_percent_like(function, "lightness", tokens[2])?;
    let color = Color::from_hsl(Hsl { h, s, l })?;
    Ok(ParsedColor {
        color,
        kind: InputKind::Hsl,
    })
}

/// `oklch(L C h)`: L 0–1 or 0%–100%; C 0–0.5 or 0%–125%; h an angle.
fn parse_oklch(function: &str, tokens: &[&str]) -> Result<ParsedColor, ParseError> {
    expect_count(function, tokens, 3)?;
    let l = parse_lightness(function, tokens[0])?;
    let c = match parse_value(function, "chroma", tokens[1])? {
        Value::Number(n) => checked(function, "chroma", n, 0.0, 0.5)?,
        Value::Percent(p) => {
            checked(function, "chroma", p, 0.0, 125.0)? / 100.0 * OK_PERCENT_REFERENCE
        }
        Value::None => 0.0,
    };
    let h = parse_angle(function, "hue", tokens[2])?;
    Ok(ParsedColor {
        color: Color::from_oklch(Oklch { l, c, h })?,
        kind: InputKind::Oklch,
    })
}

/// `oklab(L a b)`: L 0–1 or 0%–100%; a and b -0.5–0.5 or -125%–125%.
fn parse_oklab(function: &str, tokens: &[&str]) -> Result<ParsedColor, ParseError> {
    expect_count(function, tokens, 3)?;
    let l = parse_lightness(function, tokens[0])?;
    let mut axes = [0.0; 2];
    for (i, component) in ["a", "b"].into_iter().enumerate() {
        axes[i] = match parse_value(function, component, tokens[i + 1])? {
            Value::Number(n) => checked(function, component, n, -0.5, 0.5)?,
            Value::Percent(p) => {
                checked(function, component, p, -125.0, 125.0)? / 100.0 * OK_PERCENT_REFERENCE
            }
            Value::None => 0.0,
        };
    }
    let color = Color::from_oklab(Oklab {
        l,
        a: axes[0],
        b: axes[1],
    })?;
    Ok(ParsedColor {
        color,
        kind: InputKind::Oklab,
    })
}

/// `color(display-p3 r g b)` or `color(srgb r g b)`: channels 0–1 or 0%–100%.
fn parse_color_function(tokens: &[&str]) -> Result<ParsedColor, ParseError> {
    let Some((space, values)) = tokens.split_first() else {
        return Err(ParseError::ComponentCount {
            function: "color".to_owned(),
            expected: 4,
            found: 0,
        });
    };
    let (function, kind) = match *space {
        "display-p3" => ("color(display-p3)", InputKind::DisplayP3),
        "srgb" => ("color(srgb)", InputKind::Srgb),
        other => {
            return Err(ParseError::UnknownFunction {
                name: format!("color({other} ...)"),
            });
        }
    };
    expect_count(function, values, 3)?;
    let mut channels = [0.0; 3];
    for (i, (token, component)) in values.iter().zip(["red", "green", "blue"]).enumerate() {
        channels[i] = match parse_value(function, component, token)? {
            Value::Number(n) => checked(function, component, n, 0.0, 1.0)?,
            Value::Percent(p) => checked(function, component, p, 0.0, 100.0)? / 100.0,
            Value::None => 0.0,
        };
    }
    let color = if kind == InputKind::DisplayP3 {
        Color::from_display_p3(channels)?
    } else {
        Color::from_srgb(channels)?
    };
    Ok(ParsedColor { color, kind })
}

// ---- Value helpers ----------------------------------------------------------

/// Reusable: OK lightness, 0–1 as a number or 0%–100% as a percentage.
fn parse_lightness(function: &str, token: &str) -> Result<f64, ParseError> {
    Ok(match parse_value(function, "lightness", token)? {
        Value::Number(n) => checked(function, "lightness", n, 0.0, 1.0)?,
        Value::Percent(p) => checked(function, "lightness", p, 0.0, 100.0)? / 100.0,
        Value::None => 0.0,
    })
}

/// Reusable: a 0–100 value written with or without `%`, returned as 0–1.
fn parse_percent_like(
    function: &str,
    component: &'static str,
    token: &str,
) -> Result<f64, ParseError> {
    Ok(match parse_value(function, component, token)? {
        Value::Number(n) | Value::Percent(n) => {
            checked(function, component, n, 0.0, 100.0)? / 100.0
        }
        Value::None => 0.0,
    })
}

/// Reusable: an angle in degrees. Accepts plain numbers (degrees) and the
/// CSS units `deg`, `rad`, `grad` and `turn`, plus `none`. Any finite angle
/// is allowed; it wraps around the color wheel.
fn parse_angle(function: &str, component: &'static str, token: &str) -> Result<f64, ParseError> {
    if token == "none" {
        return Ok(0.0);
    }
    let units: [(&str, f64); 4] = [
        ("deg", 1.0),
        ("grad", 0.9),
        ("rad", 180.0 / std::f64::consts::PI),
        ("turn", 360.0),
    ];
    let (number_text, scale) = units
        .iter()
        .find_map(|(suffix, scale)| token.strip_suffix(suffix).map(|n| (n, *scale)))
        .unwrap_or((token, 1.0));
    parse_number(number_text)
        .map(|n| n * scale)
        .ok_or_else(|| invalid_number(function, component, token))
}

/// Reusable: a number, a percentage, or `none`.
fn parse_value(function: &str, component: &'static str, token: &str) -> Result<Value, ParseError> {
    if token == "none" {
        return Ok(Value::None);
    }
    if let Some(number) = token.strip_suffix('%') {
        return parse_number(number)
            .map(Value::Percent)
            .ok_or_else(|| invalid_number(function, component, token));
    }
    parse_number(token)
        .map(Value::Number)
        .ok_or_else(|| invalid_number(function, component, token))
}

/// Strict decimal number: digits, one optional sign, an optional point and
/// an optional exponent. Rejects words such as `inf` and `nan` (which Rust
/// would otherwise accept) and anything that overflows to infinity.
fn parse_number(text: &str) -> Option<f64> {
    let plausible = !text.is_empty()
        && text
            .bytes()
            .all(|b| b.is_ascii_digit() || matches!(b, b'.' | b'-' | b'+' | b'e' | b'E'))
        && text.bytes().any(|b| b.is_ascii_digit());
    if !plausible {
        return None;
    }
    text.parse::<f64>().ok().filter(|n| n.is_finite())
}

/// Reusable: returns `value` if it is within `min..=max`, else an error.
fn checked(
    function: &str,
    component: &'static str,
    value: f64,
    min: f64,
    max: f64,
) -> Result<f64, ParseError> {
    if (min..=max).contains(&value) {
        Ok(value)
    } else {
        Err(ParseError::OutOfRange {
            function: function.to_owned(),
            component,
            value,
            min,
            max,
        })
    }
}

/// Builds an "invalid number" error.
fn invalid_number(function: &str, component: &'static str, token: &str) -> ParseError {
    ParseError::InvalidNumber {
        function: function.to_owned(),
        component,
        found: token.to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::{InputKind, MAX_INPUT_LENGTH, parse_color, parse_color_detailed};
    use crate::error::ParseError;
    use crate::rgb::Srgb8;

    /// Parses and returns 8-bit sRGB, failing the test on error.
    fn rgb(input: &str) -> Srgb8 {
        parse_color(input)
            .unwrap_or_else(|e| panic!("{input:?} failed: {e}"))
            .to_srgb8()
    }

    #[test]
    fn hex_forms() {
        assert_eq!(rgb("#3A7F8C"), Srgb8::new(58, 127, 140));
        assert_eq!(rgb("  #3a7f8c "), Srgb8::new(58, 127, 140));
        assert_eq!(rgb("3A7F8C"), Srgb8::new(58, 127, 140));
        assert_eq!(rgb("#3a7"), Srgb8::new(0x33, 0xaa, 0x77));
    }

    #[test]
    fn hex_errors() {
        assert_eq!(
            parse_color("#12345"),
            Err(ParseError::HexLength { digits: 5 })
        );
        assert_eq!(parse_color("#3a7f8cff"), Err(ParseError::AlphaNotSupported));
        assert_eq!(
            parse_color("#3a7g8c"),
            Err(ParseError::HexDigit { found: 'g' })
        );
    }

    #[test]
    fn rgb_and_hsl() {
        assert_eq!(rgb("rgb(58, 127, 140)"), Srgb8::new(58, 127, 140));
        assert_eq!(rgb("RGB(58 127 140)"), Srgb8::new(58, 127, 140));
        assert_eq!(rgb("rgb(100% 0% 0%)"), Srgb8::new(255, 0, 0));
        assert_eq!(rgb("hsl(0, 100%, 50%)"), Srgb8::new(255, 0, 0));
        assert_eq!(rgb("hsl(0.5turn 100% 25%)"), Srgb8::new(0, 128, 128));
        assert_eq!(rgb("hsl(120deg 100 50)"), Srgb8::new(0, 255, 0));
    }

    #[test]
    fn ok_spaces_and_p3() {
        // oklch for pure red is about (0.628, 0.2577, 29.23).
        assert_eq!(rgb("oklch(0.62796 0.25768 29.234)"), Srgb8::new(255, 0, 0));
        assert_eq!(rgb("oklab(1 0 0)"), Srgb8::new(255, 255, 255));
        assert_eq!(rgb("oklch(0% 0 none)"), Srgb8::new(0, 0, 0));
        let p3 = parse_color_detailed("color(display-p3 1 0 0)").unwrap();
        assert_eq!(p3.kind, InputKind::DisplayP3);
        assert!(!p3.color.in_srgb_gamut());
        assert_eq!(rgb("color(srgb 1 1 1)"), Srgb8::new(255, 255, 255));
    }

    #[test]
    fn ansi_and_escapes() {
        assert_eq!(rgb("ansi:196"), Srgb8::new(255, 0, 0));
        assert_eq!(rgb("ANSI 21"), Srgb8::new(0, 0, 255));
        assert_eq!(rgb("\\e[38;5;196m"), Srgb8::new(255, 0, 0));
        assert_eq!(rgb("\\x1b[48;2;58;127;140m"), Srgb8::new(58, 127, 140));
        assert_eq!(rgb("\x1b[38;5;21m"), Srgb8::new(0, 0, 255));
        assert!(matches!(
            parse_color("ansi:256"),
            Err(ParseError::InvalidAnsi { .. })
        ));
        assert!(matches!(
            parse_color("\\e[38;5;300m"),
            Err(ParseError::InvalidAnsi { .. })
        ));
        assert!(matches!(
            parse_color("\\e[31m"),
            Err(ParseError::InvalidAnsi { .. })
        ));
    }

    #[test]
    fn names_and_suggestions() {
        assert_eq!(rgb("teal"), Srgb8::new(0, 128, 128));
        assert_eq!(rgb("Rebecca Purple"), Srgb8::new(102, 51, 153));
        assert_eq!(parse_color_detailed("bad").unwrap().kind, InputKind::Hex);
        match parse_color("rebecapurple") {
            Err(ParseError::UnknownName { suggestion, .. }) => {
                assert_eq!(suggestion, Some("rebeccapurple"));
            }
            other => panic!("unexpected {other:?}"),
        }
    }

    #[test]
    fn rejects_bad_input() {
        let cases = [
            "",
            "   ",
            "rgb(1, 2)",
            "rgb(256, 0, 0)",
            "rgb(1, 2, 3, 0.5)",
            "rgb(1 2 3 / 50%)",
            "rgb(1, 2, 3",
            "rgb(1, 2, 3))",
            "rgb((1, 2, 3)",
            "rgb(inf, 0, 0)",
            "rgb(nan, 0, 0)",
            "rgb(1e400, 0, 0)",
            "hsl(0, 150%, 50%)",
            "oklch(1.5 0 0)",
            "lab(50 0 0)",
            "color(rec2020 1 0 0)",
            "color()",
            "not a color at all",
            "#",
        ];
        for input in cases {
            assert!(parse_color(input).is_err(), "should reject {input:?}");
        }
        let long = "a".repeat(MAX_INPUT_LENGTH + 1);
        assert!(matches!(
            parse_color(&long),
            Err(ParseError::TooLong { .. })
        ));
    }

    #[test]
    fn error_messages_explain_the_fix() {
        let message = parse_color("#12345").unwrap_err().to_string();
        assert!(message.contains("3 or 6"), "{message}");
        let message = parse_color("rgb(300, 0, 0)").unwrap_err().to_string();
        assert!(message.contains("between 0 and 255"), "{message}");
    }
}
