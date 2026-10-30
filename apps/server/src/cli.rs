// =============================================================================
// Name:             cli.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      Command-line options for chromatarium-server, and where
//                   the config file is: --config, then $CHROMATARIUM_CONFIG,
//                   then chromatarium.config.json next to the program (so a
//                   portable folder carries its own settings).
// Requirements:     Rust 1.85+ (edition 2024), clap 4
// Associated Files: main.rs, server.rs, ../../../crates/chromatarium-cli/src/commands/config.rs
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

//! Command-line options and the config file's location.

use std::path::PathBuf;

use clap::Parser;

/// The port tried first.
pub const DEFAULT_PORT: u16 = 4747;
/// Ports tried in turn from 4747 (4747–4756) before any free port.
pub const PORT_TRIES: u16 = 10;
/// The config file's name.
pub const CONFIG_FILE_NAME: &str = "chromatarium.config.json";
/// The environment variable that names the config file (shared with the CLI).
pub const CONFIG_ENV: &str = "CHROMATARIUM_CONFIG";

/// Chromatarium, served from this computer.
#[derive(Clone, Debug, Parser)]
#[command(name = "chromatarium-server", version, about, long_about = None)]
pub struct Options {
    /// Address to listen on. The default only accepts this computer.
    /// Use 0.0.0.0 only inside a container or on a network you trust.
    #[arg(long, default_value = "127.0.0.1")]
    pub host: String,

    /// Port to listen on (default: 4747, or the next free one up to 4756,
    /// then any free port).
    #[arg(long)]
    pub port: Option<u16>,

    /// The settings file to serve and save to.
    #[arg(long, value_name = "FILE")]
    pub config: Option<PathBuf>,

    /// Never write the settings file (Settings can still download a copy).
    #[arg(long)]
    pub read_only: bool,

    /// Allow saving the settings file when listening on a network address.
    /// Off by default, because anything that can reach the port could then
    /// change your settings. The Docker image turns it on (the container's
    /// own address is never this computer's).
    #[arg(long)]
    pub allow_remote_saves: bool,

    /// Don't open the browser.
    #[arg(long)]
    pub no_open: bool,

    /// Another host name the app may be reached by (repeatable), such as a
    /// name in your hosts file. localhost and the loopback addresses always work.
    #[arg(long = "allow-host", value_name = "NAME")]
    pub allow_hosts: Vec<String>,
}

/// Parses the command line (exits with help or an error message on bad input).
pub fn parse() -> Options {
    Options::parse()
}

/// Where the config file is, given the options, the environment variable and
/// the program's own location.
pub fn config_path(options: &Options, env_value: Option<PathBuf>, exe: Option<PathBuf>) -> PathBuf {
    if let Some(path) = &options.config {
        return path.clone();
    }
    if let Some(path) = env_value.filter(|p| !p.as_os_str().is_empty()) {
        return path;
    }
    exe.and_then(|e| e.parent().map(|dir| dir.join(CONFIG_FILE_NAME)))
        .unwrap_or_else(|| PathBuf::from(CONFIG_FILE_NAME))
}

/// The config path for this run, from the real environment.
pub fn resolve_config_path(options: &Options) -> PathBuf {
    let env_value = std::env::var_os(CONFIG_ENV).map(PathBuf::from);
    let exe = std::env::current_exe().ok();
    config_path(options, env_value, exe)
}

#[cfg(test)]
mod tests {
    use super::{Options, config_path};
    use clap::Parser;
    use std::path::PathBuf;

    #[test]
    fn config_path_order() {
        let plain = Options::parse_from(["x"]);
        let exe = Some(PathBuf::from("/opt/chroma/chromatarium-server"));
        assert_eq!(
            config_path(&plain, None, exe.clone()),
            PathBuf::from("/opt/chroma/chromatarium.config.json")
        );
        assert_eq!(
            config_path(&plain, Some("/e.json".into()), exe.clone()),
            PathBuf::from("/e.json")
        );
        assert_eq!(
            config_path(&plain, Some(PathBuf::new()), None),
            PathBuf::from("chromatarium.config.json")
        );
        let flagged = Options::parse_from(["x", "--config", "/f.json"]);
        assert_eq!(
            config_path(&flagged, Some("/e.json".into()), exe),
            PathBuf::from("/f.json")
        );
    }

    #[test]
    fn defaults_are_local_only() {
        let o = Options::parse_from(["x"]);
        assert_eq!(o.host, "127.0.0.1");
        assert!(
            o.port.is_none()
                && !o.read_only
                && !o.no_open
                && !o.allow_remote_saves
                && o.allow_hosts.is_empty()
        );
    }
}
