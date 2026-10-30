// =============================================================================
// Name:             server.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      End-to-end tests for chromatarium-server: starts a real
//                   server on a free port and talks raw HTTP to it, checking
//                   headers, the Host check, the session token, saving the
//                   settings file, every way a save can be refused, saving
//                   on a network address, compression, and that a slow
//                   client can't stall the others.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: ../src/server.rs, ../src/security.rs, ../src/config_file.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Integration tests for the portable server.

#![allow(clippy::unwrap_used, reason = "test helpers should fail loudly")]

use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::sync::Arc;
use std::thread;

use chromatarium_server::cli::Options;
use chromatarium_server::config_file::ConfigFile;
use chromatarium_server::server::App;
use clap::Parser;

/// One refused-save case: what it is, its headers, the expected status.
type Case<'a> = (&'a str, Vec<(&'a str, &'a str)>, u16);

/// A valid settings file.
const VALID: &str = "{\"schemaVersion\": 1, \"ui\": {\"theme\": \"dark\"}}\n";

/// A running test server and its scratch folder.
struct Running {
    app: Arc<App>,
    dir: PathBuf,
}

impl Running {
    /// Starts a server on a free port with its own scratch folder.
    fn start(name: &str, extra: &[&str]) -> Self {
        let dir =
            std::env::temp_dir().join(format!("chroma-server-it-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let mut args = vec!["x", "--port", "0", "--no-open"];
        if !extra.contains(&"--host") {
            args.extend_from_slice(&["--host", "127.0.0.1"]);
        }
        args.extend_from_slice(extra);
        let options = Options::parse_from(args);
        let config = ConfigFile::new(dir.join("chromatarium.config.json"), options.read_only);
        let app = Arc::new(App::new(&options, config).unwrap());
        let serving = Arc::clone(&app);
        thread::spawn(move || serving.serve());
        Self { app, dir }
    }

    /// The config file's path.
    fn file(&self) -> PathBuf {
        self.dir.join("chromatarium.config.json")
    }

    /// The Host header value for this server.
    fn host(&self) -> String {
        format!("localhost:{}", self.app.addr().port())
    }

    /// Sends a request; returns (status, raw headers, body).
    fn send(
        &self,
        method: &str,
        path: &str,
        headers: &[(&str, &str)],
        body: &str,
    ) -> (u16, String, String) {
        request(self.app.addr(), method, path, headers, body)
    }

    /// A PUT /api/config with the right token, host and type.
    fn save(&self, body: &str) -> (u16, String, String) {
        let host = self.host();
        let token = self.app.token().to_owned();
        self.send(
            "PUT",
            "/api/config",
            &[
                ("Host", &host),
                ("X-Chromatarium-Token", &token),
                ("Content-Type", "application/json"),
                ("Origin", &format!("http://{host}")),
                ("Sec-Fetch-Site", "same-origin"),
            ],
            body,
        )
    }
}

impl Drop for Running {
    fn drop(&mut self) {
        self.app.stop();
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

/// The address to connect to: a server listening on every interface
/// (0.0.0.0) is reached through 127.0.0.1, because Windows refuses to
/// connect to 0.0.0.0 itself.
fn reachable(addr: SocketAddr) -> SocketAddr {
    if addr.ip().is_unspecified() {
        SocketAddr::new(std::net::Ipv4Addr::LOCALHOST.into(), addr.port())
    } else {
        addr
    }
}

/// One raw HTTP/1.1 request.
fn request(
    addr: SocketAddr,
    method: &str,
    path: &str,
    headers: &[(&str, &str)],
    body: &str,
) -> (u16, String, String) {
    let mut stream = TcpStream::connect(reachable(addr)).unwrap();
    let mut text = format!(
        "{method} {path} HTTP/1.1\r\nConnection: close\r\nContent-Length: {}\r\n",
        body.len()
    );
    for (name, value) in headers {
        text.push_str(name);
        text.push_str(": ");
        text.push_str(value);
        text.push_str("\r\n");
    }
    text.push_str("\r\n");
    text.push_str(body);
    stream.write_all(text.as_bytes()).unwrap();
    let mut raw = Vec::new();
    stream.read_to_end(&mut raw).unwrap();
    let raw = String::from_utf8_lossy(&raw).into_owned();
    let (head, body) = raw.split_once("\r\n\r\n").unwrap_or((&raw, ""));
    let status = head
        .split(' ')
        .nth(1)
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);
    (status, head.to_ascii_lowercase(), body.to_owned())
}

#[test]
fn serves_the_app_with_security_headers() {
    let server = Running::start("app", &[]);
    let (status, head, body) = server.send("GET", "/", &[("Host", &server.host())], "");
    assert_eq!(status, 200);
    assert!(body.contains("<html"));
    for needle in [
        "content-security-policy: default-src 'self'",
        "frame-ancestors 'none'",
        "cross-origin-opener-policy: same-origin",
        "cross-origin-embedder-policy: require-corp",
        "x-content-type-options: nosniff",
        "cache-control: no-cache",
        "content-type: text/html",
    ] {
        assert!(head.contains(needle), "missing {needle}\n{head}");
    }
    assert_eq!(
        server
            .send("GET", "/missing.js", &[("Host", &server.host())], "")
            .0,
        404
    );
    let (status, head, _) = server.send("POST", "/", &[("Host", &server.host())], "");
    assert_eq!(status, 405);
    assert!(head.contains("allow: get, head"));
}

#[test]
fn refuses_other_host_names() {
    let server = Running::start("host", &[]);
    let port = server.app.addr().port();
    assert_eq!(
        server
            .send("GET", "/", &[("Host", &format!("evil.example:{port}"))], "")
            .0,
        403
    );
    assert_eq!(
        server
            .send(
                "GET",
                "/api/session",
                &[("Host", "127.0.0.1.evil.example")],
                ""
            )
            .0,
        403
    );
    assert_eq!(
        server
            .send("GET", "/", &[("Host", &format!("127.0.0.1:{port}"))], "")
            .0,
        200
    );
    assert_eq!(server.send("GET", "/", &[("Host", "[::1]")], "").0, 200);
    let allowed = Running::start("allowhost", &["--allow-host", "chroma.lan"]);
    assert_eq!(
        allowed
            .send("GET", "/", &[("Host", "chroma.lan:4747")], "")
            .0,
        200
    );
}

#[test]
fn session_then_save_then_read_back() {
    let server = Running::start("save", &[]);
    let host = server.host();
    let (status, head, body) = server.send("GET", "/api/session", &[("Host", &host)], "");
    assert_eq!(status, 200);
    assert!(head.contains("cache-control: no-store"));
    let session: serde_json::Value = serde_json::from_str(&body).unwrap();
    assert_eq!(session["token"], server.app.token());
    assert_eq!(session["writable"], true);

    assert_eq!(
        server
            .send("GET", "/chromatarium.config.json", &[("Host", &host)], "")
            .0,
        404,
        "no file yet"
    );
    let (status, _, body) = server.save(VALID);
    assert_eq!(status, 200, "{body}");
    assert_eq!(std::fs::read_to_string(server.file()).unwrap(), VALID);
    let (status, head, body) =
        server.send("GET", "/chromatarium.config.json", &[("Host", &host)], "");
    assert_eq!((status, body.as_str()), (200, VALID));
    assert!(head.contains("cache-control: no-store"));
}

#[test]
fn refuses_unsafe_saves() {
    let server = Running::start("refuse", &[]);
    let host = server.host();
    let token = server.app.token().to_owned();
    let json = ("Content-Type", "application/json");
    let cases: [Case; 5] = [
        ("no token", vec![("Host", &host), json], 403),
        (
            "wrong token",
            vec![("Host", &host), json, ("X-Chromatarium-Token", "0000")],
            403,
        ),
        (
            "other site's page",
            vec![
                ("Host", &host),
                json,
                ("X-Chromatarium-Token", &token),
                ("Origin", "https://evil.example"),
            ],
            403,
        ),
        (
            "cross-site fetch",
            vec![
                ("Host", &host),
                json,
                ("X-Chromatarium-Token", &token),
                ("Sec-Fetch-Site", "cross-site"),
            ],
            403,
        ),
        (
            "form post type",
            vec![
                ("Host", &host),
                ("Content-Type", "text/plain"),
                ("X-Chromatarium-Token", &token),
            ],
            415,
        ),
    ];
    for (what, headers, expected) in cases {
        assert_eq!(
            server.send("PUT", "/api/config", &headers, VALID).0,
            expected,
            "{what}"
        );
    }
    assert!(!server.file().exists(), "nothing was written");

    let (status, _, body) = server.save("{\"schemaVersion\": 1, \"ui\": {\"theme\": \"plaid\"}}");
    assert_eq!(status, 400);
    let error: serde_json::Value = serde_json::from_str(&body).unwrap();
    assert!(!error["issues"].as_array().unwrap().is_empty());
    let huge = format!(
        "{{\"schemaVersion\": 1, \"x\": \"{}\"}}",
        "a".repeat(70 * 1024)
    );
    assert_eq!(server.save(&huge).0, 413);
    assert_eq!(
        server.send("GET", "/api/config", &[("Host", &host)], "").0,
        405
    );
    assert!(!server.file().exists(), "still nothing was written");
}

#[test]
fn read_only_refuses_saves() {
    let server = Running::start("ro", &["--read-only"]);
    let (_, _, body) = server.send("GET", "/api/session", &[("Host", &server.host())], "");
    assert!(body.contains("\"writable\":false"));
    assert_eq!(server.save(VALID).0, 409);
    assert!(!server.file().exists());
}

#[test]
fn session_reports_whether_the_file_exists() {
    let server = Running::start("exists", &[]);
    let host = server.host();
    let (_, _, body) = server.send("GET", "/api/session", &[("Host", &host)], "");
    assert!(body.contains("\"configExists\":false"), "{body}");
    assert!(body.contains("\"readOnlyReason\":null"), "{body}");
    assert_eq!(server.save(VALID).0, 200);
    let (_, _, body) = server.send("GET", "/api/session", &[("Host", &host)], "");
    assert!(body.contains("\"configExists\":true"), "{body}");
}

#[test]
fn network_address_turns_saving_off_unless_allowed() {
    let server = Running::start("remote", &["--host", "0.0.0.0"]);
    let (_, _, body) = server.send("GET", "/api/session", &[("Host", &server.host())], "");
    assert!(
        body.contains("\"writable\":false") && body.contains("\"readOnlyReason\":\"network\""),
        "{body}"
    );
    assert_eq!(server.save(VALID).0, 409);
    assert!(!server.file().exists());

    let allowed = Running::start("remote-ok", &["--host", "0.0.0.0", "--allow-remote-saves"]);
    let (_, _, body) = allowed.send("GET", "/api/session", &[("Host", &allowed.host())], "");
    assert!(body.contains("\"writable\":true"), "{body}");
    assert_eq!(allowed.save(VALID).0, 200);
}

#[test]
fn compressed_files_when_accepted() {
    let server = Running::start("gzip", &[]);
    let host = server.host();
    let (status, head, _) = server.send(
        "GET",
        "/",
        &[("Host", &host), ("Accept-Encoding", "gzip")],
        "",
    );
    assert_eq!(status, 200);
    if chromatarium_server::assets::EMBEDDED {
        // The real index.html is large enough to have a compressed copy.
        assert!(
            head.contains("content-encoding: gzip") && head.contains("vary: accept-encoding"),
            "{head}"
        );
        assert_eq!(
            server
                .send("GET", "/index.html.gz", &[("Host", &host)], "")
                .0,
            404
        );
    }
    let (_, head, body) = server.send("GET", "/", &[("Host", &host)], "");
    assert!(!head.contains("content-encoding"), "no gzip unless asked");
    assert!(body.contains("<html"));
}

#[test]
fn a_slow_client_does_not_stall_others() {
    let server = Running::start("slow", &[]);
    let host = server.host();
    // Promise a body and never send it: this request's thread waits.
    let mut slow = TcpStream::connect(reachable(server.app.addr())).unwrap();
    let token = server.app.token().to_owned();
    let head = format!(
        "PUT /api/config HTTP/1.1\r\nHost: {host}\r\nX-Chromatarium-Token: {token}\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n"
    );
    slow.write_all(head.as_bytes()).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(100));
    let started = std::time::Instant::now();
    assert_eq!(server.send("GET", "/", &[("Host", &host)], "").0, 200);
    assert!(started.elapsed() < std::time::Duration::from_secs(2));
    drop(slow);
}
