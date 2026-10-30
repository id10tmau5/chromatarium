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
//                   saves also need the per-run token and a same-origin page,
//                   and are off on a network address unless
//                   --allow-remote-saves. Each request runs on its own thread
//                   (up to MAX_ACTIVE), so one slow client can't stall the
//                   rest; text files go out gzip-compressed when accepted.
// Requirements:     Rust 1.85+ (edition 2024), tiny_http 0.12
// Associated Files: assets.rs, headers.rs, security.rs, config_file.rs,
//                   cli.rs, ../tests/server.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Binding, routing and the worker threads.

use std::borrow::Cow;
use std::io::{Cursor, Read};
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;

use chromatarium_config::MAX_CONFIG_BYTES;
use serde_json::json;
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};

use crate::assets;
use crate::cli::{DEFAULT_PORT, Options, PORT_TRIES};
use crate::config_file::{ConfigFile, SaveError};
use crate::headers::SECURITY_HEADERS;
use crate::security::{TOKEN_HEADER, host_allowed, new_token, same_origin_write, same_secret};

/// Requests handled at once. Each gets its own thread, so a client that
/// sends its body slowly holds up only itself; past this many, new requests
/// get 503 until one finishes.
const MAX_ACTIVE: usize = 32;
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
    /// True when saving is off because the server listens on the network
    /// without --allow-remote-saves.
    remote_blocked: bool,
    /// Requests being handled right now.
    active: AtomicUsize,
}

impl State {
    /// Why saving is off, or None when it's allowed.
    fn read_only_reason(&self) -> Option<&'static str> {
        if !self.config.writable() {
            Some("read-only")
        } else if self.remote_blocked {
            Some("network")
        } else {
            None
        }
    }
}

/// A response before it's sent.
struct Reply {
    status: u16,
    content_type: &'static str,
    cache_control: &'static str,
    /// Built-in files are borrowed, never copied.
    body: Cow<'static, [u8]>,
    allow: Option<&'static str>,
    /// `gzip` when the body is compressed.
    encoding: Option<&'static str>,
    /// True when the answer depends on Accept-Encoding.
    vary_encoding: bool,
}

impl Reply {
    /// A JSON reply.
    fn json(status: u16, value: &serde_json::Value) -> Self {
        Self {
            status,
            content_type: "application/json; charset=utf-8",
            cache_control: NO_STORE,
            body: Cow::Owned(value.to_string().into_bytes()),
            allow: None,
            encoding: None,
            vary_encoding: false,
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

/// Lowers the active-request count when a request finishes (even by panic).
struct ActiveGuard(Arc<State>);

impl Drop for ActiveGuard {
    fn drop(&mut self) {
        self.0.active.fetch_sub(1, Ordering::SeqCst);
    }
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
            remote_blocked: !addr.ip().is_loopback() && !options.allow_remote_saves,
            active: AtomicUsize::new(0),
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

    /// True when the page may save the settings file.
    pub fn saves_allowed(&self) -> bool {
        self.state.read_only_reason().is_none()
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
        for request in self.server.incoming_requests() {
            dispatch(&self.state, request);
        }
    }

    /// Makes [`App::serve`] return.
    pub fn stop(&self) {
        self.server.unblock();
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

/// Binds the port asked for. Without one, tries 4747 and the next few
/// (the same port keeps the same browser origin, so remembered settings and
/// the offline copy carry over between runs), then any free port.
fn bind(ip: IpAddr, port: Option<u16>) -> Result<Server, String> {
    if let Some(port) = port {
        let wanted = SocketAddr::new(ip, port);
        return Server::http(wanted).map_err(|e| {
            format!("couldn't listen on {wanted}: {e} (is something else using that port?)")
        });
    }
    (DEFAULT_PORT..DEFAULT_PORT.saturating_add(PORT_TRIES))
        .find_map(|p| Server::http(SocketAddr::new(ip, p)).ok())
        .map_or_else(
            || {
                Server::http(SocketAddr::new(ip, 0))
                    .map_err(|e| format!("couldn't listen on {ip}: {e}"))
            },
            Ok,
        )
}

/// Hands a request to its own thread, or answers 503 when too many are
/// already running.
fn dispatch(state: &Arc<State>, request: Request) {
    if state.active.fetch_add(1, Ordering::SeqCst) >= MAX_ACTIVE {
        state.active.fetch_sub(1, Ordering::SeqCst);
        send(
            request,
            Reply::error(503, "the server is busy; try again", &[]),
        );
        return;
    }
    let guard = ActiveGuard(Arc::clone(state));
    thread::spawn(move || {
        let mut request = request;
        let reply = route(&guard.0, &mut request);
        send(request, reply);
    });
}

/// Sends a reply with the security headers (a vanished client is ignored).
fn send(request: Request, reply: Reply) {
    let length = reply.body.len();
    let mut response = Response::new(
        StatusCode(reply.status),
        Vec::new(),
        Cursor::new(reply.body),
        Some(length),
        None,
    )
    .with_header(header("Content-Type", reply.content_type))
    .with_header(header("Cache-Control", reply.cache_control));
    if let Some(allow) = reply.allow {
        response.add_header(header("Allow", allow));
    }
    if let Some(encoding) = reply.encoding {
        response.add_header(header("Content-Encoding", encoding));
    }
    if reply.vary_encoding {
        response.add_header(header("Vary", "Accept-Encoding"));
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
        _ if read => asset(&path, request_header(request, "Accept-Encoding")),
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
            "configExists": state.config.path().is_file(),
            "writable": state.read_only_reason().is_none(),
            "readOnlyReason": state.read_only_reason(),
            "maxBytes": MAX_CONFIG_BYTES,
            "version": env!("CARGO_PKG_VERSION"),
        }),
    )
}

/// GET /chromatarium.config.json: the real file, or 404 when there isn't one.
fn config(state: &State) -> Reply {
    match state.config.read() {
        Ok(Some(text)) => Reply {
            body: Cow::Owned(text.into_bytes()),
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
    if state.remote_blocked {
        return Reply::error(
            409,
            "saving is off because this server listens on the network; start it with --allow-remote-saves to allow it",
            &[],
        );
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

/// A file of the built-in web app (compressed when the client accepts
/// gzip and a compressed copy was built in), or 404.
fn asset(path: &str, accept_encoding: Option<&str>) -> Reply {
    let Some(file) = assets::lookup(path) else {
        return Reply::error(404, "not found", &[]);
    };
    let gzip = file.gzip.filter(|_| accepts_gzip(accept_encoding));
    Reply {
        status: 200,
        content_type: file.content_type,
        cache_control: file.cache_control,
        body: Cow::Borrowed(gzip.unwrap_or(file.bytes)),
        allow: None,
        encoding: gzip.map(|_| "gzip"),
        vary_encoding: file.gzip.is_some(),
    }
}

/// True when an Accept-Encoding header allows gzip (and doesn't refuse it
/// with `q=0`).
fn accepts_gzip(header: Option<&str>) -> bool {
    header.is_some_and(|value| {
        value.split(',').any(|part| {
            let mut pieces = part.split(';').map(str::trim);
            let name = pieces.next().unwrap_or_default();
            let refused = pieces.any(|p| {
                p.strip_prefix("q=")
                    .is_some_and(|q| q.parse::<f32>().is_ok_and(|q| q <= 0.0))
            });
            (name.eq_ignore_ascii_case("gzip") || name == "*") && !refused
        })
    })
}

/// Runs the server for the command-line options until the process ends.
///
/// # Errors
///
/// Returns a message when the server can't start.
pub fn run(options: &Options) -> Result<(), String> {
    let config = ConfigFile::new(crate::cli::resolve_config_path(options), options.read_only);
    let app = App::new(options, config.clone())?;
    announce(&app, &config, options);
    if !options.no_open && app.local_only() {
        open_browser(&app.url());
    }
    app.serve();
    Ok(())
}

/// Prints where the app is and which settings file it uses.
fn announce(app: &App, config: &ConfigFile, options: &Options) {
    println!("Chromatarium is running at {}", app.url());
    let mode = if app.saves_allowed() {
        ""
    } else if options.read_only {
        " (read-only)"
    } else {
        " (saving off on a network address; see --allow-remote-saves)"
    };
    println!("Settings file: {}{mode}", config.path().display());
    if !assets::EMBEDDED {
        println!(
            "Note: built without the web app; run `pnpm build` and rebuild for the real thing."
        );
    }
    if !app.local_only() {
        println!(
            "Warning: listening on {}; other devices that can reach it can use it{}.",
            app.addr(),
            if app.saves_allowed() {
                ", and save settings"
            } else {
                ""
            }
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
    use super::{accepts_gzip, parse_host};

    #[test]
    fn gzip_negotiation() {
        assert!(accepts_gzip(Some("gzip, deflate, br")));
        assert!(accepts_gzip(Some("br;q=1.0, GZIP;q=0.5")));
        assert!(accepts_gzip(Some("*")));
        assert!(!accepts_gzip(Some("gzip;q=0")));
        assert!(!accepts_gzip(Some("br, identity")));
        assert!(!accepts_gzip(None));
    }

    #[test]
    fn host_option() {
        assert_eq!(parse_host("localhost").unwrap().to_string(), "127.0.0.1");
        assert_eq!(parse_host("[::1]").unwrap().to_string(), "::1");
        assert_eq!(parse_host("0.0.0.0").unwrap().to_string(), "0.0.0.0");
        assert!(parse_host("example.com").is_err());
    }
}
