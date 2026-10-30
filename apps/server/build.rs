// =============================================================================
// Name:             build.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Chooses the web app to embed: the built apps/web/dist when
//                   it exists, otherwise a one-page placeholder explaining
//                   how to build it (so `cargo test` and clippy work on a
//                   fresh checkout). Source maps are left out. Rebuilds
//                   when the web build changes.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: src/assets.rs, ../web/dist/
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Build script: chooses the web app folder to embed.

use std::fs;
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
        if copy_without_maps(&dist, &copy).is_ok() {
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

/// Writes the placeholder page into `OUT_DIR` and returns its folder.
fn placeholder(out: &Path) -> PathBuf {
    let out = out.join("web-placeholder");
    let _ = fs::create_dir_all(&out);
    let page = "<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><title>Chromatarium</title></head>\n<body><h1>Chromatarium</h1><p>This server was built without the web app. Run <code>pnpm build</code>, then build the server again.</p></body></html>\n";
    let _ = fs::write(out.join("index.html"), page);
    out
}
