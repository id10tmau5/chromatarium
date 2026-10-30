// =============================================================================
// Name:             lib.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      The portable Chromatarium server as a library, so the
//                   integration tests can start a real server. The binary
//                   (main.rs) only parses options and calls `server::run`.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: main.rs, assets.rs, cli.rs, config_file.rs, headers.rs,
//                   security.rs, server.rs, ../tests/server.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! The portable Chromatarium app: a local web server with the app built in.
//!
//! - [`assets`]: the embedded web app
//! - [`cli`]: command-line options and the config file's location
//! - [`config_file`]: reading and safely saving the settings file
//! - [`headers`]: security headers sent with every response
//! - [`security`]: Host, Origin and token checks
//! - [`server`]: binding, routing and the worker threads

pub mod assets;
pub mod cli;
pub mod config_file;
pub mod headers;
pub mod security;
pub mod server;
