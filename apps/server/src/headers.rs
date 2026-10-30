// =============================================================================
// Name:             headers.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Security headers on every response: the same Content
//                   Security Policy as the built pages plus what a <meta>
//                   tag can't set (frame-ancestors), cross-origin isolation
//                   (COOP/COEP), and the usual hardening headers. Shared
//                   values with deploy/headers/_headers (Cloudflare, Netlify) and
//                   deploy/vercel/vercel.json (a test keeps them in step).
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: server.rs, ../../web/vite.config.ts,
//                   ../../../deploy/headers/_headers, ../../../deploy/vercel/vercel.json
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Security headers sent with every response.

/// The Content Security Policy (D-031), with frame-ancestors added.
pub const CSP: &str = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/// Headers sent with every response, as (name, value).
pub const SECURITY_HEADERS: &[(&str, &str)] = &[
    ("Content-Security-Policy", CSP),
    ("Cross-Origin-Opener-Policy", "same-origin"),
    ("Cross-Origin-Embedder-Policy", "require-corp"),
    ("Cross-Origin-Resource-Policy", "same-origin"),
    ("X-Content-Type-Options", "nosniff"),
    ("X-Frame-Options", "DENY"),
    ("Referrer-Policy", "no-referrer"),
    (
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    ),
];

#[cfg(test)]
mod tests {
    use super::{CSP, SECURITY_HEADERS};

    /// Reads a file from the repository root.
    fn repo_file(path: &str) -> String {
        std::fs::read_to_string(
            std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../..")
                .join(path),
        )
        .unwrap_or_default()
    }

    #[test]
    fn hosted_configs_send_the_same_headers() {
        let cloudflare = repo_file("deploy/headers/_headers");
        let vercel = repo_file("deploy/vercel/vercel.json");
        for (name, value) in SECURITY_HEADERS {
            assert!(
                cloudflare.contains(&format!("{name}: {value}")),
                "_headers (Cloudflare, Netlify) is missing or differs on {name}"
            );
            assert!(
                vercel.contains(&format!("\"key\": \"{name}\""))
                    && vercel.contains(&format!("\"value\": \"{value}\"")),
                "Vercel is missing or differs on {name}"
            );
        }
    }

    #[test]
    fn the_page_policy_is_the_same_minus_frame_ancestors() {
        // vite.config.ts builds the <meta> policy from the same parts.
        let vite = repo_file("apps/web/vite.config.ts");
        for part in CSP
            .split("; ")
            .filter(|p| !p.starts_with("frame-ancestors"))
        {
            assert!(
                vite.contains(&format!("\"{part}\"")),
                "vite.config.ts CSP is missing `{part}`"
            );
        }
    }
}
