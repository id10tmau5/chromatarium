// =============================================================================
// Name:             version.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Build version identity and a strict three-part version
//                   parser (also used to compare tutorial "last seen"
//                   versions in settings, D-018).
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: lib.rs, ../../chromatarium-config/src/validate.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Version identity.

/// Name of this crate, taken from `Cargo.toml` at compile time.
pub const CRATE_NAME: &str = env!("CARGO_PKG_NAME");

/// Version of this crate, taken from `Cargo.toml` at compile time.
///
/// Every Chromatarium crate shares one workspace version, so this is also the
/// version of the suite as a whole.
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// Returns the crate version as a string slice (for example `"0.0.1"`).
///
/// This wrapper exists so callers across the WASM boundary have a function to
/// call instead of reading a constant, which WebAssembly bindings cannot
/// export directly.
#[must_use]
pub fn version() -> &'static str {
    VERSION
}

/// Splits [`VERSION`] into its `(major, minor, patch)` numbers.
///
/// Returns `None` if the version is not three dot-separated integers. That
/// can only happen if `Cargo.toml` is edited to a pre-release or malformed
/// version, so callers can treat `None` as a build configuration error.
#[must_use]
pub fn version_parts() -> Option<(u32, u32, u32)> {
    parse_three_part_version(VERSION)
}

/// Parses a strict three-part version string like `"1.2.3"`.
///
/// Leading `+`, leading zeros beyond a single `0`, whitespace, and extra
/// parts are all rejected so two different strings can never mean the same
/// version.
#[must_use]
pub fn parse_three_part_version(input: &str) -> Option<(u32, u32, u32)> {
    let mut parts = input.split('.');
    let major = parse_version_number(parts.next()?)?;
    let minor = parse_version_number(parts.next()?)?;
    let patch = parse_version_number(parts.next()?)?;
    // Anything after the third number (like ".4" or "-beta") is invalid.
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch))
}

/// Parses one numeric version component with strict validation.
fn parse_version_number(part: &str) -> Option<u32> {
    let is_digits = !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit());
    // "0" is fine; "01" is ambiguous, so reject leading zeros.
    let has_leading_zero = part.len() > 1 && part.starts_with('0');
    if !is_digits || has_leading_zero {
        return None;
    }
    // Overflow (more than u32::MAX) also returns None here.
    part.parse().ok()
}

#[cfg(test)]
mod tests {
    use super::{CRATE_NAME, VERSION, parse_three_part_version, version, version_parts};

    #[test]
    fn crate_identity_is_populated() {
        assert_eq!(CRATE_NAME, "chromatarium-core");
        assert!(!VERSION.is_empty());
        assert_eq!(version(), VERSION);
    }

    #[test]
    fn workspace_version_is_three_part() {
        assert!(
            version_parts().is_some(),
            "Cargo.toml version must be MAJOR.MINOR.PATCH"
        );
    }

    #[test]
    fn parses_valid_versions() {
        assert_eq!(parse_three_part_version("0.0.1"), Some((0, 0, 1)));
        assert_eq!(parse_three_part_version("10.20.30"), Some((10, 20, 30)));
    }

    #[test]
    fn rejects_invalid_versions() {
        for bad in [
            "",
            "1",
            "1.2",
            "1.2.3.4",
            "1.2.x",
            "01.2.3",
            "1.2.3-beta",
            " 1.2.3",
            "+1.2.3",
            "1..3",
            "99999999999.0.0",
        ] {
            assert_eq!(parse_three_part_version(bad), None, "should reject {bad:?}");
        }
    }
}
