<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      How to run Chromatarium in Docker: running the published image, keeping settings, and building the image yourself.
  Requirements:     None
  Associated Files: Dockerfile, ../../.dockerignore, ../../.github/workflows/release.yml
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# deploy/docker

A ~7 MB image: an empty base (`scratch`) with the static portable server (web app built in) and the default settings file. It runs as an unprivileged user (65532) and keeps settings in the `/config` volume.

## Run it

```bash
docker run -d --name chromatarium \
  -p 127.0.0.1:4747:4747 \
  -v chromatarium-config:/config \
  ghcr.io/id10tmau5/chromatarium:latest
```

Open http://localhost:4747/. Settings → **Save to settings file** writes `/config/chromatarium.config.json`, which lives in the `chromatarium-config` volume and survives upgrades.

- `-p 127.0.0.1:4747:4747` keeps the app on this computer. Drop the `127.0.0.1:` only on a network you trust.
- The server only answers to `localhost`, `127.0.0.1` and `[::1]` (this blocks DNS-rebinding attacks). To reach it by another name, add that name after the image: `… chromatarium:latest --allow-host colors.lan`.
- The image passes `--allow-remote-saves`, because a container's address is never this computer's (without it, saving is off whenever the server listens on a network address). Publishing on `127.0.0.1` is what keeps saving private. Add `--read-only` after the image to turn saving off.
- Behind a reverse proxy with HTTPS, pass the public name with `--allow-host`; saves from `https://` pages are accepted.
- To use a host folder instead of a named volume, it must be writable by user 65532: `sudo chown 65532:65532 ./config`.

## Build it yourself

The image copies prebuilt static binaries, so it builds in seconds and needs no emulation for other platforms:

```bash
pnpm install --frozen-lockfile && pnpm build                 # the web app, embedded next
rustup target add x86_64-unknown-linux-musl
cargo build --release --locked -p chromatarium-server --target x86_64-unknown-linux-musl
mkdir -p build/docker/linux-amd64
cp target/x86_64-unknown-linux-musl/release/chromatarium-server build/docker/linux-amd64/
docker build -f deploy/docker/Dockerfile -t chromatarium .
```

For ARM64, build `aarch64-unknown-linux-musl` into `build/docker/linux-arm64/` (the release workflow does both).
