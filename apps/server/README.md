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
| `--port N` | `4747` | Port; if 4747 is busy and no port was given, any free port is used |
| `--config FILE` | see below | The settings file to serve and save |
| `--read-only` | off | Never write the settings file |
| `--no-open` | off | Don't open the browser |
| `--allow-host NAME` | none | Another host name to answer to (repeatable) |

The settings file is the first of: `--config`, `$CHROMATARIUM_CONFIG` (shared with the CLI), or `chromatarium.config.json` next to the program, so a portable folder carries its own settings.

## How saving is protected

| Threat | Defence |
|---|---|
| Other devices on the network | Listens on `127.0.0.1` unless told otherwise |
| A website pointing its own name at `127.0.0.1` (DNS rebinding) | Every request must say `localhost`, `127.0.0.1` or `[::1]` (or an `--allow-host` name) in its `Host` header |
| Another website's page sending a save | Saves need the per-run token, which only this app's page can read (no CORS), plus a matching `Origin` and `Sec-Fetch-Site: same-origin` when the browser sends them, and `Content-Type: application/json` (which plain forms can't send) |
| Guessing the token | 32 random bytes from the operating system, compared in constant time |
| Bad or huge settings | 64 KiB limit, then the same validation as the CLI and web app; nothing is written unless all of it passes |
| Half-written or redirected files | Written to a temporary file and renamed into place; symbolic links are refused |

Every response carries the Content Security Policy (with `frame-ancestors 'none'`), cross-origin isolation, `nosniff`, `no-referrer` and a restrictive `Permissions-Policy`.

## HTTP routes

| Route | What it returns |
|---|---|
| `GET /…` | The built-in web app (hashed files under `/assets/` cached for a year, the rest revalidated) |
| `GET /chromatarium.config.json` | The live settings file, or 404 when there isn't one |
| `GET /api/session` | `{ token, configPath, writable, maxBytes, version }`, never cached |
| `PUT /api/config` | Validates and saves; 400 with `issues` when invalid, 403 for a bad token or another site, 409 when read-only, 413 when too large, 415 for the wrong type |

## Build

```bash
pnpm install --frozen-lockfile && pnpm build        # the web app (embedded at compile time)
cargo build --release -p chromatarium-server        # target/release/chromatarium-server
```

Without a web build, the server still compiles (for tests and lints) and serves a page explaining how to build the app. Source maps are left out of the binary.
