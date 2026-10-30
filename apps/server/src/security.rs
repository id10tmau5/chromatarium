// =============================================================================
// Name:             security.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The checks that keep the server to this computer and its
//                   own page: the Host check (stops DNS-rebinding attacks,
//                   where another site points its name at 127.0.0.1), the
//                   Origin and Sec-Fetch-Site checks on writes (stops other
//                   sites' pages from posting here), and the per-run token,
//                   compared in constant time.
// Requirements:     Rust 1.85+ (edition 2024), getrandom 0.4
// Associated Files: server.rs, ../tests/server.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Host, Origin and token checks.

use std::fmt::Write as _;

/// The request header that carries the token.
pub const TOKEN_HEADER: &str = "X-Chromatarium-Token";

/// Host names that always mean "this computer".
const LOOPBACK_NAMES: [&str; 3] = ["localhost", "127.0.0.1", "[::1]"];

/// A fresh random token: 32 bytes from the OS, as 64 hex digits.
///
/// # Errors
///
/// Returns the OS error if no random source is available.
pub fn new_token() -> Result<String, String> {
    let mut bytes = [0_u8; 32];
    getrandom::fill(&mut bytes).map_err(|e| format!("no secure random source: {e}"))?;
    Ok(bytes.iter().fold(String::with_capacity(64), |mut hex, b| {
        let _ = write!(hex, "{b:02x}");
        hex
    }))
}

/// Compares two secrets without stopping at the first difference, so the
/// time taken doesn't reveal how much of a guess was right.
pub fn same_secret(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    a.len() == b.len() && a.iter().zip(b).fold(0_u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// The name part of a Host header (`localhost:4747` → `localhost`,
/// `[::1]:4747` → `[::1]`), lower-cased. None when it's malformed.
pub fn host_name(host: &str) -> Option<String> {
    let host = host.trim().to_ascii_lowercase();
    if host.is_empty() || host.contains(['/', '@', ' ', '\\']) {
        return None;
    }
    let name = if host.starts_with('[') {
        let end = host.find(']')?;
        let rest = &host[end + 1..];
        if !(rest.is_empty() || rest.starts_with(':') && rest[1..].parse::<u16>().is_ok()) {
            return None;
        }
        host[..=end].to_owned()
    } else {
        match host.split_once(':') {
            Some((name, port)) if port.parse::<u16>().is_ok() => name.to_owned(),
            Some(_) => return None,
            None => host,
        }
    };
    (!name.is_empty()).then_some(name)
}

/// True when the Host header names this computer or an allowed name.
pub fn host_allowed(host: Option<&str>, allowed: &[String]) -> bool {
    host.and_then(host_name).is_some_and(|name| {
        LOOPBACK_NAMES.contains(&name.as_str())
            || allowed.iter().any(|a| a.eq_ignore_ascii_case(&name))
    })
}

/// True when a write request comes from this server's own page: any Origin
/// must be exactly `http://` or `https://` (behind a TLS reverse proxy) plus
/// the Host header, and any `Sec-Fetch-Site` must be `same-origin`.
/// Browsers always send at least one of these on a cross-site write.
pub fn same_origin_write(
    host: Option<&str>,
    origin: Option<&str>,
    fetch_site: Option<&str>,
) -> bool {
    let origin_ok = match (origin, host) {
        (None, _) => true,
        (Some(origin), Some(host)) => origin
            .strip_prefix("http://")
            .or_else(|| origin.strip_prefix("https://"))
            .is_some_and(|rest| rest.eq_ignore_ascii_case(host)),
        (Some(_), None) => false,
    };
    let site_ok = fetch_site.is_none_or(|s| s.eq_ignore_ascii_case("same-origin"));
    origin_ok && site_ok
}

#[cfg(test)]
mod tests {
    use super::{host_allowed, host_name, new_token, same_origin_write, same_secret};
    use proptest::prelude::*;

    proptest! {
        /// Any Host header text: never panics, and an accepted name is
        /// lower-case with no characters that could change its meaning.
        #[test]
        fn host_name_is_safe_for_any_input(input in "\\PC{0,64}") {
            if let Some(name) = host_name(&input) {
                prop_assert!(!name.is_empty());
                prop_assert_eq!(name.clone(), name.to_ascii_lowercase());
                prop_assert!(!name.contains(['/', '@', ' ', '\\']));
            }
        }

        /// Only the three loopback names pass without --allow-host.
        #[test]
        fn only_loopback_passes_by_default(input in "[a-z0-9.:\\[\\]-]{0,40}") {
            let allowed = host_allowed(Some(&input), &[]);
            let name = host_name(&input);
            prop_assert_eq!(allowed, matches!(name.as_deref(), Some("localhost" | "127.0.0.1" | "[::1]")));
        }
    }

    #[test]
    fn tokens_are_random_hex() {
        let (a, b) = (new_token().unwrap(), new_token().unwrap());
        assert_eq!(a.len(), 64);
        assert!(a.bytes().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, b);
    }

    #[test]
    fn secret_comparison() {
        assert!(same_secret("abc", "abc"));
        assert!(!same_secret("abc", "abd"));
        assert!(!same_secret("abc", "abcd"));
        assert!(!same_secret("", "a"));
    }

    #[test]
    fn host_names() {
        assert_eq!(host_name("LocalHost:4747").as_deref(), Some("localhost"));
        assert_eq!(host_name("[::1]:80").as_deref(), Some("[::1]"));
        assert_eq!(host_name("[::1]").as_deref(), Some("[::1]"));
        assert_eq!(host_name("127.0.0.1").as_deref(), Some("127.0.0.1"));
        for bad in [
            "",
            ":80",
            "a:b",
            "x/y",
            "u@h",
            "[::1]x",
            "[::1]:99999",
            "[::1",
        ] {
            assert_eq!(host_name(bad), None, "{bad:?}");
        }
    }

    #[test]
    fn host_check_blocks_rebinding() {
        let none: Vec<String> = Vec::new();
        assert!(host_allowed(Some("localhost:4747"), &none));
        assert!(host_allowed(Some("127.0.0.1:1"), &none));
        assert!(!host_allowed(Some("evil.example:4747"), &none));
        assert!(!host_allowed(Some("127.0.0.1.evil.example"), &none));
        assert!(!host_allowed(None, &none));
        let allowed = vec!["chroma.lan".to_owned()];
        assert!(host_allowed(Some("Chroma.LAN:4747"), &allowed));
    }

    #[test]
    fn write_origin_checks() {
        let host = Some("localhost:4747");
        assert!(same_origin_write(host, None, None));
        assert!(same_origin_write(
            host,
            Some("http://localhost:4747"),
            Some("same-origin")
        ));
        assert!(!same_origin_write(host, Some("https://evil.example"), None));
        assert!(
            same_origin_write(Some("colors.lan"), Some("https://colors.lan"), None),
            "TLS reverse proxy"
        );
        assert!(!same_origin_write(host, Some("ftp://localhost:4747"), None));
        assert!(!same_origin_write(
            host,
            Some("http://localhost:9999"),
            None
        ));
        assert!(!same_origin_write(host, None, Some("cross-site")));
        assert!(!same_origin_write(host, Some("null"), None));
        assert!(!same_origin_write(None, Some("http://localhost"), None));
    }
}
