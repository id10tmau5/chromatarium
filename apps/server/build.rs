// =============================================================================
// Name:             build.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Chooses the web app to embed: the built apps/web/dist when
//                   it exists, otherwise a one-page placeholder explaining
//                   how to build it (so `cargo test` and clippy work on a
//                   fresh checkout). Source maps are left out; index.html
//                   gets a marker telling the app it's served by this
//                   server (so other hosts never probe /api/session); text
//                   files get gzip copies. Rebuilds when the web build
//                   changes.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: src/assets.rs, ../web/dist/
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Build script: chooses the web app folder to embed.

use std::fs;
use std::io::Write;

use flate2::Compression;
use flate2::write::GzEncoder;

/// Marks pages served by the portable server (read by local-server.ts).
const SERVER_MARKER: &str = r#"<meta name="chromatarium-server" content="1" />"#;
/// Files worth compressing, by extension.
const COMPRESSIBLE: [&str; 8] = [
    "html",
    "js",
    "css",
    "json",
    "svg",
    "wasm",
    "webmanifest",
    "txt",
];
/// Files smaller than this aren't worth a compressed copy.
const MIN_COMPRESS_BYTES: u64 = 1024;
use std::path::{Path, PathBuf};

/// Entry point: only calls functions.
fn main() {
    let dir = web_dir();
    println!("cargo:rustc-env=CHROMATARIUM_WEB_DIR={}", dir.display());
    println!("cargo:rustc-check-cfg=cfg(web_embedded)");
}

/// The folder to embed, setting `web_embedded` when it's the real build.
fn web_dir() -> PathBuf {
    let manifest = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap_or_default());
    let out = PathBuf::from(std::env::var("OUT_DIR").unwrap_or_default());
    let dist = manifest.join("..").join("web").join("dist");
    // Cargo watches every file under a watched folder, so a new web build
    // re-embeds; watching index.html also covers the folder appearing.
    println!("cargo:rerun-if-changed={}", dist.display());
    println!(
        "cargo:rerun-if-changed={}",
        dist.join("index.html").display()
    );
    if dist.join("index.html").is_file() {
        let copy = out.join("web");
        let _ = fs::remove_dir_all(&copy);
        if copy_without_maps(&dist, &copy).is_ok()
            && mark_index(&copy).is_ok()
            && compress_all(&copy).is_ok()
        {
            println!("cargo:rustc-cfg=web_embedded");
            return copy;
        }
        println!("cargo:warning=couldn't copy apps/web/dist; embedding the placeholder page");
    }
    placeholder(&out)
}

/// Copies a folder tree, leaving out source maps (debugging aids that
/// would roughly triple the binary's size).
fn copy_without_maps(from: &Path, to: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        let kind = entry.file_type()?;
        if kind.is_dir() {
            copy_without_maps(&entry.path(), &target)?;
        } else if kind.is_file() && entry.path().extension().is_none_or(|e| e != "map") {
            fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

/// Adds the server marker to index.html, just after `<head>`.
fn mark_index(dir: &Path) -> std::io::Result<()> {
    let index = dir.join("index.html");
    let html = fs::read_to_string(&index)?;
    let Some(at) = html.find("<head>").map(|i| i + "<head>".len()) else {
        println!("cargo:warning=index.html has no <head>; the app won't detect the server");
        return Ok(());
    };
    fs::write(
        &index,
        format!("{}\n    {SERVER_MARKER}{}", &html[..at], &html[at..]),
    )
}

/// Writes NAME.gz beside every compressible file, when it is smaller.
fn compress_all(dir: &Path) -> std::io::Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let kind = entry.file_type()?;
        if kind.is_dir() {
            compress_all(&path)?;
            continue;
        }
        let wanted = path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| COMPRESSIBLE.contains(&e));
        if !kind.is_file() || !wanted || entry.metadata()?.len() < MIN_COMPRESS_BYTES {
            continue;
        }
        let original = fs::read(&path)?;
        let mut encoder = GzEncoder::new(Vec::new(), Compression::best());
        encoder.write_all(&original)?;
        let compressed = encoder.finish()?;
        if compressed.len() < original.len() {
            let mut name = path.file_name().unwrap_or_default().to_owned();
            name.push(".gz");
            fs::write(path.with_file_name(name), compressed)?;
        }
    }
    Ok(())
}

/// Writes the placeholder page into `OUT_DIR` and returns its folder.
fn placeholder(out: &Path) -> PathBuf {
    let out = out.join("web-placeholder");
    let _ = fs::create_dir_all(&out);
    let page = "<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><title>Chromatarium</title></head>\n<body><h1>Chromatarium</h1><p>This server was built without the web app. Run <code>pnpm build</code>, then build the server again.</p></body></html>\n";
    let _ = fs::write(out.join("index.html"), page);
    out
}
