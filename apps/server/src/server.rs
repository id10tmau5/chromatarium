// =============================================================================
// Name:             server.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The HTTP server: binds (127.0.0.1:4747 by default, any
//                   free port if that's busy), answers on a few worker
//                   threads, and routes each request:
//                     GET/HEAD /…                        the built-in web app
//                     GET/HEAD /chromatarium.config.json the real settings file
//                     GET      /api/session              token + file info
//                     PUT      /api/config               validate, then save
//                   Every request must name this computer in its Host header;
//                   saves also need the per-run token and a same-origin page.
// Requirements:     Rust 1.85+ (edition 2024), tiny_http 0.12
// Associated Files: assets.rs, headers.rs, security.rs, config_file.rs,
//                   cli.rs, ../tests/server.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Binding, routing and the worker threads.

use std::io::Read;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::Arc;
use std::thread;

use chromatarium_config::MAX_CONFIG_BYTES;
use serde_json::json;
use tiny_http::{Header, Method, Request, Response, Server};

use crate::assets;
use crate::cli::{DEFAULT_PORT, Options};
use crate::config_file::{ConfigFile, SaveError};
use crate::headers::SECURITY_HEADERS;
use crate::security::{TOKEN_HEADER, host_allowed, new_token, same_origin_write, same_secret};

/// Worker threads. A local app sees one user; four keeps a slow request
/// from holding up the page's other files.
const WORKERS: usize = 4;
/// The settings file's URL path (the web app loads it next to index.html).
const CONFIG_URL: &str = "/chromatarium.config.json";
/// Never cache: answers that change while the app runs.
const NO_STORE: &str = "no-store";

/// What every request handler can see.
#[derive(Debug)]
struct State {
    token: String,
    config: ConfigFile,
    allowed_hosts: Vec<String>,
}

/// A response before it's sent.
struct Reply {
    status: u16,
    content_type: &'static str,
    cache_control: &'static str,
    body: Vec<u8>,
    allow: Option<&'static str>,
}

impl Reply {
    /// A JSON reply.
    fn json(status: u16, value: &serde_json::Value) -> Self {
        Self {
            status,
            content_type: "application/json; charset=utf-8",
            cache_control: NO_STORE,
            body: value.to_string().into_bytes(),
            allow: None,
        }
    }

    /// A JSON error: `{ "error": message, "issues": [...] }`.
    fn error(status: u16, message: &str, issues: &[String]) -> Self {
        Self::json(status, &json!({ "error": message, "issues": issues }))
    }

    /// 405, naming the methods that do work.
    fn method_not_allowed(allow: &'static str) -> Self {
        Self {
            allow: Some(allow),
            ..Self::error(405, "that method isn't supported here", &[])
        }
    }
}

/// A bound server, ready to run.
pub struct App {
    server: Arc<Server>,
    state: Arc<State>,
    addr: SocketAddr,
}

impl App {
    /// Binds the address in `options` and prepares the token.
    ///
    /// # Errors
    ///
    /// Returns a message when the address is invalid, the port can't be
    /// used, or there's no secure random source.
    pub fn new(options: &Options, config: ConfigFile) -> Result<Self, String> {
        let ip = parse_host(&options.host)?;
        let server = bind(ip, options.port)?;
        let addr = server
            .server_addr()
            .to_ip()
            .ok_or_else(|| "the server didn't report its address".to_owned())?;
        let state = State {
            token: new_token()?,
            config,
            allowed_hosts: options
                .allow_hosts
                .iter()
                .map(|h| h.to_ascii_lowercase())
                .collect(),
        };
        Ok(Self {
            server: Arc::new(server),
            state: Arc::new(state),
            addr,
        })
    }

    /// The address it's listening on.
    pub fn addr(&self) -> SocketAddr {
        self.addr
    }

    /// This run's token (tests use it; the page gets it from /api/session).
    pub fn token(&self) -> &str {
        &self.state.token
    }

    /// True when only this computer can connect.
    pub fn local_only(&self) -> bool {
        self.addr.ip().is_loopback()
    }

    /// The address to open in a browser.
    pub fn url(&self) -> String {
        match self.addr.ip() {
            ip if ip.is_unspecified() => format!("http://localhost:{}/", self.addr.port()),
            IpAddr::V6(ip) => format!("http://[{ip}]:{}/", self.addr.port()),
            IpAddr::V4(ip) => format!("http://{ip}:{}/", self.addr.port()),
        }
    }

    /// Answers requests until [`App::stop`] is called (or the process ends).
    pub fn serve(&self) {
        let workers: Vec<_> = (0..WORKERS)
            .map(|_| {
                let server = Arc::clone(&self.server);
                let state = Arc::clone(&self.state);
                thread::spawn(move || {
                    for request in server.incoming_requests() {
                        respond(&state, request);
                    }
                })
            })
            .collect();
        for worker in workers {
            let _ = worker.join();
        }
    }

    /// Makes [`App::serve`] return.
    pub fn stop(&self) {
        for _ in 0..WORKERS {
            self.server.unblock();
        }
    }
}

/// The listen address from --host ("localhost" means 127.0.0.1).
fn parse_host(host: &str) -> Result<IpAddr, String> {
    if host.eq_ignore_ascii_case("localhost") {
        return Ok(IpAddr::V4(Ipv4Addr::LOCALHOST));
    }
    host.trim_matches(['[', ']']).parse().map_err(|_| {
        format!("--host must be an IP address such as 127.0.0.1 or 0.0.0.0, not \"{host}\"")
    })
}

/// Binds the port asked for, or 4747, or (if 4747 is busy) any free port.
fn bind(ip: IpAddr, port: Option<u16>) -> Result<Server, String> {
    let wanted = SocketAddr::new(ip, port.unwrap_or(DEFAULT_PORT));
    match Server::http(wanted) {
        Ok(server) => Ok(server),
        Err(_) if port.is_none() => Server::http(SocketAddr::new(ip, 0))
            .map_err(|e| format!("couldn't listen on {ip}: {e}")),
        Err(e) => Err(format!(
            "couldn't listen on {wanted}: {e} (is something else using that port?)"
        )),
    }
}

/// Handles one request and sends the reply (a vanished client is ignored).
fn respond(state: &State, mut request: Request) {
    let reply = route(state, &mut request);
    let mut response = Response::from_data(reply.body)
        .with_status_code(reply.status)
        .with_header(header("Content-Type", reply.content_type))
        .with_header(header("Cache-Control", reply.cache_control));
    if let Some(allow) = reply.allow {
        response.add_header(header("Allow", allow));
    }
    for (name, value) in SECURITY_HEADERS {
        response.add_header(header(name, value));
    }
    let _ = request.respond(response);
}

/// Builds a header from known-good ASCII text.
fn header(name: &str, value: &str) -> Header {
    Header::from_bytes(name.as_bytes(), value.as_bytes())
        .unwrap_or_else(|()| unreachable!("header text is ASCII"))
}

/// A request header's value, if present.
fn request_header<'r>(request: &'r Request, name: &str) -> Option<&'r str> {
    request
        .headers()
        .iter()
        .find(|h| h.field.as_str().as_str().eq_ignore_ascii_case(name))
        .map(|h| h.value.as_str())
}

/// Decides the reply for a request.
fn route(state: &State, request: &mut Request) -> Reply {
    if !host_allowed(request_header(request, "Host"), &state.allowed_hosts) {
        return Reply::error(
            403,
            "this server only answers to localhost (start it with --allow-host to add a name)",
            &[],
        );
    }
    let path = request
        .url()
        .split(['?', '#'])
        .next()
        .unwrap_or("/")
        .to_owned();
    let read = matches!(request.method(), Method::Get | Method::Head);
    match path.as_str() {
        "/api/session" if read => session(state),
        "/api/session" => Reply::method_not_allowed("GET, HEAD"),
        "/api/config" if *request.method() == Method::Put => save(state, request),
        "/api/config" => Reply::method_not_allowed("PUT"),
        CONFIG_URL if read => config(state),
        _ if read => asset(&path),
        _ => Reply::method_not_allowed("GET, HEAD"),
    }
}

/// GET /api/session: what the page needs to save settings.
fn session(state: &State) -> Reply {
    Reply::json(
        200,
        &json!({
            "token": state.token,
            "configPath": state.config.path().display().to_string(),
            "writable": state.config.writable(),
            "maxBytes": MAX_CONFIG_BYTES,
            "version": env!("CARGO_PKG_VERSION"),
        }),
    )
}

/// GET /chromatarium.config.json: the real file, or 404 when there isn't one.
fn config(state: &State) -> Reply {
    match state.config.read() {
        Ok(Some(text)) => Reply {
            body: text.into_bytes(),
            ..Reply::json(200, &serde_json::Value::Null)
        },
        Ok(None) => Reply::error(404, "there's no settings file yet", &[]),
        Err(e) => Reply::error(500, &format!("the settings file can't be read: {e}"), &[]),
    }
}

/// PUT /api/config: checks, validates and saves the settings file.
fn save(state: &State, request: &mut Request) -> Reply {
    let host = request_header(request, "Host");
    if !same_origin_write(
        host,
        request_header(request, "Origin"),
        request_header(request, "Sec-Fetch-Site"),
    ) {
        return Reply::error(403, "saves are only accepted from this app's own page", &[]);
    }
    if !request_header(request, TOKEN_HEADER).is_some_and(|t| same_secret(t, &state.token)) {
        return Reply::error(403, "missing or wrong session token; reload the page", &[]);
    }
    if !request_header(request, "Content-Type")
        .is_some_and(|t| t.to_ascii_lowercase().starts_with("application/json"))
    {
        return Reply::error(415, "send the settings as application/json", &[]);
    }
    let text = match read_body(request) {
        Ok(text) => text,
        Err(reply) => return reply,
    };
    match state.config.save(&text) {
        Ok(()) => Reply::json(
            200,
            &json!({ "saved": true, "configPath": state.config.path().display().to_string() }),
        ),
        Err(SaveError::ReadOnly) => {
            Reply::error(409, "this server was started with --read-only", &[])
        }
        Err(SaveError::Invalid(issues)) => {
            Reply::error(400, "those settings aren't valid", &issues)
        }
        Err(SaveError::File(e)) => {
            Reply::error(500, &format!("couldn't write the settings file: {e}"), &[])
        }
    }
}

/// Reads a request body of at most `MAX_CONFIG_BYTES` as UTF-8.
fn read_body(request: &mut Request) -> Result<String, Reply> {
    let too_large = || {
        Reply::error(
            413,
            &format!("settings are limited to {MAX_CONFIG_BYTES} bytes"),
            &[],
        )
    };
    if request.body_length().is_some_and(|n| n > MAX_CONFIG_BYTES) {
        return Err(too_large());
    }
    let mut bytes = Vec::new();
    let limit = u64::try_from(MAX_CONFIG_BYTES).unwrap_or(u64::MAX) + 1;
    request
        .as_reader()
        .take(limit)
        .read_to_end(&mut bytes)
        .map_err(|e| Reply::error(400, &format!("couldn't read the request: {e}"), &[]))?;
    if bytes.len() > MAX_CONFIG_BYTES {
        return Err(too_large());
    }
    String::from_utf8(bytes).map_err(|_| Reply::error(400, "settings must be UTF-8 text", &[]))
}

/// A file of the built-in web app, or 404.
fn asset(path: &str) -> Reply {
    match assets::lookup(path) {
        Some(file) => Reply {
            status: 200,
            content_type: file.content_type,
            cache_control: file.cache_control,
            body: file.bytes.to_vec(),
            allow: None,
        },
        None => Reply::error(404, "not found", &[]),
    }
}

/// Runs the server for the command-line options until the process ends.
///
/// # Errors
///
/// Returns a message when the server can't start.
pub fn run(options: &Options) -> Result<(), String> {
    let config = ConfigFile::new(crate::cli::resolve_config_path(options), options.read_only);
    let app = App::new(options, config.clone())?;
    announce(&app, &config);
    if !options.no_open && app.local_only() {
        open_browser(&app.url());
    }
    app.serve();
    Ok(())
}

/// Prints where the app is and which settings file it uses.
fn announce(app: &App, config: &ConfigFile) {
    println!("Chromatarium is running at {}", app.url());
    let mode = if config.writable() {
        ""
    } else {
        " (read-only)"
    };
    println!("Settings file: {}{mode}", config.path().display());
    if !assets::EMBEDDED {
        println!(
            "Note: built without the web app; run `pnpm build` and rebuild for the real thing."
        );
    }
    if !app.local_only() {
        println!(
            "Warning: listening on {}; other devices that can reach it can use it.",
            app.addr()
        );
    }
    println!("Press Ctrl+C to stop.");
}

/// Opens the app in the default browser with the system's own opener; a
/// failure only prints a hint. The URL is always one this program built
/// (http://127.0.0.1:PORT/), never user input.
fn open_browser(url: &str) {
    let (program, args): (&str, &[&str]) = if cfg!(windows) {
        ("rundll32", &["url.dll,FileProtocolHandler"])
    } else if cfg!(target_os = "macos") {
        ("open", &[])
    } else {
        ("xdg-open", &[])
    };
    let opened = std::process::Command::new(program)
        .args(args)
        .arg(url)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn();
    if opened.is_err() {
        println!("Couldn't open a browser; open {url} yourself.");
    }
}

#[cfg(test)]
mod tests {
    use super::parse_host;

    #[test]
    fn host_option() {
        assert_eq!(parse_host("localhost").unwrap().to_string(), "127.0.0.1");
        assert_eq!(parse_host("[::1]").unwrap().to_string(), "::1");
        assert_eq!(parse_host("0.0.0.0").unwrap().to_string(), "0.0.0.0");
        assert!(parse_host("example.com").is_err());
    }
}
