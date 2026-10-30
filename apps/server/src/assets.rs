// =============================================================================
// Name:             assets.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The web app built into the binary: looks up files by URL
//                   path, with their content type and caching rules. Hashed
//                   files under /assets/ are cached for a year; everything
//                   else is revalidated so updates show up at once. Text
//                   files have gzip copies (made by build.rs) beside them.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: ../build.rs, server.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The web app built into the binary.

use include_dir::{Dir, include_dir};

/// The embedded web app (the real build, or a placeholder; see build.rs).
static WEB: Dir<'static> = include_dir!("$CHROMATARIUM_WEB_DIR");

/// True when the real web app is built in.
pub const EMBEDDED: bool = cfg!(web_embedded);

/// One file of the web app.
#[derive(Clone, Copy, Debug)]
pub struct Asset {
    /// The file's contents.
    pub bytes: &'static [u8],
    /// Its Content-Type header.
    pub content_type: &'static str,
    /// Its Cache-Control header.
    pub cache_control: &'static str,
    /// A gzip-compressed copy, when one was built in.
    pub gzip: Option<&'static [u8]>,
}

/// Content type for a file name, by extension.
pub fn content_type(path: &str) -> &'static str {
    match path
        .rsplit('.')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" => "application/json; charset=utf-8",
        "webmanifest" => "application/manifest+json; charset=utf-8",
        "wasm" => "application/wasm",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

/// Caching rule for a URL path: hashed build output is immutable.
pub fn cache_control(path: &str) -> &'static str {
    if path.starts_with("assets/") {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    }
}

/// The file for a URL path (`/` is index.html), or None. Paths are matched
/// exactly against the embedded files, so `..` and similar can't escape.
pub fn lookup(url_path: &str) -> Option<Asset> {
    let path = url_path.trim_start_matches('/');
    let path = if path.is_empty() { "index.html" } else { path };
    // The .gz copies are an internal detail, not files of their own.
    if std::path::Path::new(path)
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("gz"))
    {
        return None;
    }
    WEB.get_file(path).map(|file| Asset {
        bytes: file.contents(),
        content_type: content_type(path),
        cache_control: cache_control(path),
        gzip: WEB
            .get_file(format!("{path}.gz"))
            .map(include_dir::File::contents),
    })
}

#[cfg(test)]
mod tests {
    use super::{cache_control, content_type, lookup};

    #[test]
    fn serves_index_and_refuses_escapes() {
        let index = lookup("/").expect("index.html is always embedded");
        assert!(index.content_type.starts_with("text/html"));
        assert_eq!(index.cache_control, "no-cache");
        assert!(lookup("/../Cargo.toml").is_none());
        assert!(lookup("/nope.txt").is_none());
        assert!(
            lookup("/index.html.gz").is_none(),
            "gzip copies aren't served directly"
        );
    }

    #[test]
    fn types_and_caching() {
        assert_eq!(content_type("assets/a.WASM"), "application/wasm");
        assert_eq!(content_type("x.unknown"), "application/octet-stream");
        assert_eq!(
            cache_control("assets/index-abc.js"),
            "public, max-age=31536000, immutable"
        );
        assert_eq!(cache_control("sw.js"), "no-cache");
    }
}
