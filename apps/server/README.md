<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      The portable Chromatarium server: what it does, its
                    options, how saving is protected, and how to build it.
  Requirements:     None
  Associated Files: Cargo.toml, build.rs, src/, tests/server.rs,
                    ../../deploy/docker/README.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# apps/server

`chromatarium-server`: the whole app in one file. Run it and your browser opens Chromatarium, served from this computer, working offline, with Settings able to save straight to `chromatarium.config.json`.

## Options

| Option | Default | What it does |
|---|---|---|
| `--host ADDR` | `127.0.0.1` | Address to listen on. The default accepts only this computer; `0.0.0.0` is for containers |
| `--port N` | `4747` | Port; without one, the first free port from 4747 to 4756, then any free port (the same port keeps the same browser origin, so remembered settings and the offline copy carry over) |
| `--config FILE` | see below | The settings file to serve and save |
| `--read-only` | off | Never write the settings file |
| `--allow-remote-saves` | off | Allow saving while listening on a network address (`--host 0.0.0.0`). Without it, saving is off there, because anything that can reach the port could change your settings. The Docker image turns it on |
| `--no-open` | off | Don't open the browser |
| `--allow-host NAME` | none | Another host name to answer to (repeatable) |

The settings file is the first of: `--config`, `$CHROMATARIUM_CONFIG` (shared with the CLI), or `chromatarium.config.json` next to the program, so a portable folder carries its own settings.

## How saving is protected

| Threat | Defence |
|---|---|
| Other devices on the network | Listens on `127.0.0.1` unless told otherwise; on a network address, saving stays off unless `--allow-remote-saves` |
| A website pointing its own name at `127.0.0.1` (DNS rebinding) | Every request must say `localhost`, `127.0.0.1` or `[::1]` (or an `--allow-host` name) in its `Host` header |
| Another website's page sending a save | Saves need the per-run token, which only this app's page can read (no CORS), plus a matching `Origin` (`http://` or, behind a TLS reverse proxy, `https://`) and `Sec-Fetch-Site: same-origin` when the browser sends them, and `Content-Type: application/json` (which plain forms can't send) |
| Guessing the token | 32 random bytes from the operating system, compared in constant time |
| Bad or huge settings | 64 KiB limit, then the same validation as the CLI and web app; nothing is written unless all of it passes |
| Half-written or redirected files | Written to a temporary file and renamed into place; symbolic links are refused |
| A client that sends slowly | Each request has its own thread (up to 32 at once, then 503), so one slow client never stalls the page |

Every response carries the Content Security Policy (with `frame-ancestors 'none'`), cross-origin isolation, `nosniff`, `no-referrer` and a restrictive `Permissions-Policy`.

## HTTP routes

| Route | What it returns |
|---|---|
| `GET /…` | The built-in web app (hashed files under `/assets/` cached for a year, the rest revalidated; text files gzip-compressed when the browser accepts it) |
| `GET /chromatarium.config.json` | The live settings file, or 404 when there isn't one |
| `GET /api/session` | `{ token, configPath, configExists, writable, readOnlyReason, maxBytes, version }`, never cached. `readOnlyReason` is `"read-only"`, `"network"` or `null` |
| `PUT /api/config` | Validates and saves; 400 with `issues` when invalid, 403 for a bad token or another site, 409 when saving is off, 413 when too large, 415 for the wrong type |

## Build

```bash
pnpm install --frozen-lockfile && pnpm build        # the web app (embedded at compile time)
cargo build --release -p chromatarium-server        # target/release/chromatarium-server
```

Without a web build, the server still compiles (for tests and lints) and serves a page explaining how to build the app. When embedding, `build.rs` leaves out source maps, adds gzip copies of text files, and marks `index.html` with `<meta name="chromatarium-server">` so the app knows to ask for a session (other hosts never get that request).

## First run of a downloaded copy

The release binaries aren't signed with an Apple or Microsoft certificate yet, so:

- **macOS** says the app "can't be opened" or is from an unidentified developer. Either right-click it → Open → Open, or run `xattr -d com.apple.quarantine chromatarium-server` in its folder once.
- **Windows** SmartScreen may say it protected your PC: choose More info → Run anyway.
- Check the download first if you like: `sha256sum -c SHA256SUMS --ignore-missing` (macOS: `shasum -a 256 -c SHA256SUMS --ignore-missing`) next to the archive.
