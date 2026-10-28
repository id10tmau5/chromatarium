// =============================================================================
// Name:             error.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Error types for the core. Every message says what was
//                   wrong and how to fix it, so the CLI and web app can show
//                   them to people as-is.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: parse.rs, color.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Errors returned by the core.

use std::fmt;

/// Errors from building a [`crate::Color`] out of raw numbers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ColorError {
    /// A component was NaN or infinite.
    NonFinite,
}

impl fmt::Display for ColorError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NonFinite => write!(
                f,
                "color components must be ordinary numbers, not NaN or infinity"
            ),
        }
    }
}

impl std::error::Error for ColorError {}

/// Errors from parsing text into a color (see [`crate::parse_color`]).
#[derive(Clone, Debug, PartialEq)]
pub enum ParseError {
    /// The input was empty or only whitespace.
    Empty,
    /// The input was longer than the parser accepts.
    TooLong {
        /// Length of the input in characters.
        length: usize,
        /// The maximum allowed.
        max: usize,
    },
    /// A hex code with the wrong number of digits.
    HexLength {
        /// How many digits were given.
        digits: usize,
    },
    /// A hex code containing a character that isn't 0–9 or A–F.
    HexDigit {
        /// The offending character.
        found: char,
    },
    /// An alpha (transparency) value was given; not supported yet.
    AlphaNotSupported,
    /// `something(...)` where `something` isn't a supported function.
    UnknownFunction {
        /// The function name as typed.
        name: String,
    },
    /// A function call missing its closing `)` or with text after it.
    MalformedFunction {
        /// The function name.
        name: String,
    },
    /// A function given the wrong number of values.
    ComponentCount {
        /// The function name.
        function: String,
        /// How many values it needs.
        expected: usize,
        /// How many were given.
        found: usize,
    },
    /// A value that isn't a valid number (or percentage/angle where allowed).
    InvalidNumber {
        /// The function name.
        function: String,
        /// Which value (for example "red" or "lightness").
        component: &'static str,
        /// The text that failed to parse.
        found: String,
    },
    /// A number outside the allowed range.
    OutOfRange {
        /// The function name.
        function: String,
        /// Which value.
        component: &'static str,
        /// The value given.
        value: f64,
        /// Smallest allowed value.
        min: f64,
        /// Largest allowed value.
        max: f64,
    },
    /// An ANSI index or escape sequence that isn't valid.
    InvalidAnsi {
        /// The text that failed.
        found: String,
    },
    /// A word that isn't a known color name.
    UnknownName {
        /// The name as typed.
        name: String,
        /// The closest known name, if one is close enough to suggest.
        suggestion: Option<&'static str>,
    },
    /// The numbers were valid but produced an impossible color.
    Color(ColorError),
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Empty => write!(
                f,
                "no color given; try a hex code like #3A7F8C, rgb(58, 127, 140), or a name like teal"
            ),
            Self::TooLong { length, max } => {
                write!(
                    f,
                    "input is {length} characters long; colors must be {max} characters or fewer"
                )
            }
            Self::HexLength { digits } => write!(
                f,
                "a hex code has 3 or 6 digits, but this one has {digits}; for example #3A7 or #33AA77"
            ),
            Self::HexDigit { found } => write!(
                f,
                "'{found}' is not a hex digit; hex codes use only 0-9 and A-F, like #3A7F8C"
            ),
            Self::AlphaNotSupported => write!(
                f,
                "transparency (alpha) is not supported yet; remove the 4th value or the '/ alpha' part"
            ),
            Self::UnknownFunction { name } => write!(
                f,
                "'{name}()' is not a supported color function; use rgb(), hsl(), oklch(), oklab() or color(display-p3 ...)"
            ),
            Self::MalformedFunction { name } => {
                write!(
                    f,
                    "'{name}(' needs a closing ')' and nothing after it, like {name}(...)"
                )
            }
            Self::ComponentCount {
                function,
                expected,
                found,
            } => {
                write!(f, "{function}() needs {expected} values but got {found}")
            }
            Self::InvalidNumber {
                function,
                component,
                found,
            } => {
                write!(
                    f,
                    "{function}(): '{found}' is not a valid {component} value"
                )
            }
            Self::OutOfRange {
                function,
                component,
                value,
                min,
                max,
            } => write!(
                f,
                "{function}(): {component} must be between {min} and {max}, but got {value}"
            ),
            Self::InvalidAnsi { found } => write!(
                f,
                "'{found}' is not a valid ANSI color; use ansi:0 to ansi:255 or an escape like \\e[38;5;196m"
            ),
            Self::UnknownName {
                name,
                suggestion: Some(s),
            } => {
                write!(f, "'{name}' is not a known color name; did you mean '{s}'?")
            }
            Self::UnknownName {
                name,
                suggestion: None,
            } => write!(
                f,
                "'{name}' is not a color Chromatarium recognizes; try a hex code like #3A7F8C, rgb(58, 127, 140), or a CSS name like teal"
            ),
            Self::Color(error) => write!(f, "{error}"),
        }
    }
}

impl std::error::Error for ParseError {}

impl From<ColorError> for ParseError {
    fn from(error: ColorError) -> Self {
        Self::Color(error)
    }
}
