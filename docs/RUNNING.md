<!--
  ==============================================================================
  Name:             RUNNING.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.1.0
  Description:      Step-by-step instructions for running Chromatarium in
                    every supported environment: Windows, macOS, Linux,
                    Docker, Cloudflare Pages, Netlify, Vercel, GitHub Pages
                    and from source. One set for while the repository is
                    private (downloads need a GitHub login) and one for once
                    it is public.
  Requirements:     None
  Associated Files: ../README.md, ../apps/server/README.md, ../deploy/README.md,
                    ../deploy/docker/README.md, ../.github/workflows/release.yml,
                    ../.github/workflows/deploy.yml
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# Running Chromatarium

Every command below downloads the **latest release** into its own versioned folder under `~/Apps`, so an upgrade never overwrites the settings file of the version before (copy `chromatarium.config.json` across when you move up). Pick the part that matches the repository's visibility:

- [While the repository is private](#while-the-repository-is-private): downloads and the Docker image need your GitHub login.
- [Once the repository is public](#once-the-repository-is-public): anyone can download and pull, with no login.

What doesn't change between the two:

- **The portable app** opens your browser at http://127.0.0.1:4747/ and keeps settings in `chromatarium.config.json` beside the program (Settings → **Save to settings file**). Options: `--port`, `--config FILE`, `--read-only`, `--no-open`, `--allow-host NAME`; `--help` lists them all ([apps/server/README.md](../apps/server/README.md)).
- **Offline and install:** after one visit, the app works without a network in the portable app, in Docker (opened at `localhost`) and on every HTTPS host. Install it with the install icon in Chrome or Edge's address bar, or Safari → Share → Add to Dock / Home Screen.
- **The binaries aren't code-signed yet**, so Windows and macOS warn on first run; the steps below show how to get past that.

---

## While the repository is private

You need the [GitHub CLI](https://cli.github.com/) (`gh`) signed in to an account that can see the repository (`gh auth login`).

### Windows

In Git Bash or an MSYS2 UCRT64 shell:

```bash
v=$(gh release view -R id10tmau5/chromatarium --json tagName -q .tagName | sed 's/^v//')
name="chromatarium-server-${v}-x86_64-pc-windows-msvc"
mkdir -p ~/Apps && cd ~/Apps
gh release download "v${v}" -R id10tmau5/chromatarium -p "${name}.zip" -p SHA256SUMS --clobber
sha256sum -c SHA256SUMS --ignore-missing
unzip -o "${name}.zip" && cd "${name}" && ./chromatarium-server.exe
```

The first time, Windows SmartScreen says it protected your PC: choose **More info → Run anyway**. After that, double-clicking `chromatarium-server.exe` works too. Press Ctrl+C (or close the window) to stop.

### macOS (Apple silicon or Intel)

```bash
v=$(gh release view -R id10tmau5/chromatarium --json tagName -q .tagName | sed 's/^v//')
arch=$([ "$(uname -m)" = arm64 ] && echo aarch64 || echo x86_64)
name="chromatarium-server-${v}-${arch}-apple-darwin"
mkdir -p ~/Apps && cd ~/Apps
gh release download "v${v}" -R id10tmau5/chromatarium -p "${name}.tar.gz" -p SHA256SUMS --clobber
shasum -a 256 -c SHA256SUMS --ignore-missing
tar -xzf "${name}.tar.gz" && cd "${name}"
xattr -d com.apple.quarantine chromatarium-server   # unsigned: lets Gatekeeper run it
./chromatarium-server
```

### Linux (x86_64 or ARM64, any distribution)

```bash
v=$(gh release view -R id10tmau5/chromatarium --json tagName -q .tagName | sed 's/^v//')
arch=$(uname -m | sed 's/arm64/aarch64/')
name="chromatarium-server-${v}-${arch}-unknown-linux-musl"
mkdir -p ~/Apps && cd ~/Apps
gh release download "v${v}" -R id10tmau5/chromatarium -p "${name}.tar.gz" -p SHA256SUMS --clobber
sha256sum -c SHA256SUMS --ignore-missing
tar -xzf "${name}.tar.gz" && cd "${name}" && ./chromatarium-server
```

The binary is fully static: nothing to install. On a headless server, add `--no-open` and reach it through an SSH tunnel: `ssh -L 4747:127.0.0.1:4747 your-server-name`.

### Docker (any system with Docker)

Pulling from GitHub Container Registry (GHCR) needs a login. Create a **classic** personal access token with only the `read:packages` scope (GitHub → Settings → Developer settings → Personal access tokens), then:

```bash
read -rsp "GitHub token (read:packages): " GHCR_TOKEN && echo
echo "$GHCR_TOKEN" | docker login ghcr.io -u id10tmau5 --password-stdin && unset GHCR_TOKEN
docker run -d --name chromatarium --restart unless-stopped \
  -p 127.0.0.1:4747:4747 -v chromatarium-config:/config \
  ghcr.io/id10tmau5/chromatarium:latest
```

Open http://localhost:4747/. Settings live in the `chromatarium-config` volume and survive upgrades:

```bash
docker pull ghcr.io/id10tmau5/chromatarium:latest   # upgrade
docker rm -f chromatarium                            # then run the docker run command again
```

`-p 127.0.0.1:4747:4747` keeps it on this computer. Behind a reverse proxy, add `--allow-host` and the name you reach it by after the image name. More in [deploy/docker/README.md](../deploy/docker/README.md).

### Cloudflare Pages, Netlify and Vercel

Hosted copies deploy from GitHub Actions, so they work the same whatever the repository's visibility. Each host turns on when its secrets exist; `gh secret set` asks you to paste each value.

**Cloudflare Pages**

1. Cloudflare dashboard → Workers & Pages → Create → Pages → **Direct Upload**, named `chromatarium`.
2. Create an API token with the **Cloudflare Pages: Edit** permission, and copy your Account ID.
3. Run:
   ```bash
   gh secret set CLOUDFLARE_API_TOKEN -R id10tmau5/chromatarium
   gh secret set CLOUDFLARE_ACCOUNT_ID -R id10tmau5/chromatarium
   gh workflow run deploy.yml -R id10tmau5/chromatarium
   ```
4. It's live at `chromatarium.pages.dev`, and every green `main` redeploys. (A different project name: `gh variable set CLOUDFLARE_PAGES_PROJECT -R id10tmau5/chromatarium`.)

**Netlify**

1. Netlify → Add new site → **Deploy manually**; copy the **Site ID** (Site configuration → General).
2. Create a personal access token (User settings → Applications).
3. Run:
   ```bash
   gh secret set NETLIFY_SITE_ID -R id10tmau5/chromatarium
   gh secret set NETLIFY_AUTH_TOKEN -R id10tmau5/chromatarium
   gh workflow run deploy.yml -R id10tmau5/chromatarium
   ```

**Vercel**

1. Create a project with framework preset **Other** and no build command.
2. Create a token (Account settings → Tokens); the Org ID and Project ID are on the project's settings page.
3. Run:
   ```bash
   gh secret set VERCEL_TOKEN -R id10tmau5/chromatarium
   gh secret set VERCEL_ORG_ID -R id10tmau5/chromatarium
   gh secret set VERCEL_PROJECT_ID -R id10tmau5/chromatarium
   gh workflow run deploy.yml -R id10tmau5/chromatarium
   ```

Check a deploy with `gh run list -R id10tmau5/chromatarium -w Deploy`; a failed upload's log says what the host refused.

### GitHub Pages

Not available while the repository is private on a free plan (Pages on private repositories needs GitHub Pro). See [Once the repository is public](#github-pages-1).

### From source (development)

```bash
gh repo clone id10tmau5/chromatarium && cd chromatarium
corepack enable && pnpm install --frozen-lockfile
pnpm build                                      # engine to WebAssembly, then the web app
pnpm --filter @chromatarium/web dev             # live-reload dev server: http://localhost:5173
cargo run --release -p chromatarium-server      # the portable app, with this build built in
cargo run --release -p chromatarium-cli -- convert "#3A7F8C"   # the command-line tool
```

Prerequisites (Rust, Node.js, pnpm, wasm-bindgen, Binaryen) are in the [README](../README.md#building-from-source).

---

## Once the repository is public

Two settings to change when the repository goes public:

1. **Docker image:** a package keeps its own visibility. GitHub → your profile → Packages → `chromatarium` → Package settings → Change visibility → **Public**.
2. **GitHub Pages:** Settings → Pages → Source: **GitHub Actions** (then see [GitHub Pages](#github-pages-1) below).

No GitHub account or CLI is needed after that. Each download command first asks GitHub which release is latest.

### Windows

In PowerShell:

```powershell
$v = (Invoke-RestMethod https://api.github.com/repos/id10tmau5/chromatarium/releases/latest).tag_name.TrimStart('v')
$name = "chromatarium-server-$v-x86_64-pc-windows-msvc"
$base = "https://github.com/id10tmau5/chromatarium/releases/download/v$v"
New-Item -ItemType Directory -Force "$HOME\Apps" | Set-Location
Invoke-WebRequest "$base/$name.zip" -OutFile "$name.zip"
Invoke-WebRequest "$base/SHA256SUMS" -OutFile SHA256SUMS
$expected = (Select-String -Path SHA256SUMS -Pattern "$name.zip").Line.Split(' ')[0]
if ((Get-FileHash "$name.zip" -Algorithm SHA256).Hash -ne $expected) { throw "Checksum mismatch: don't run this download" }
Expand-Archive "$name.zip" -DestinationPath . -Force
& ".\$name\chromatarium-server.exe"
```

Or download the `windows-msvc.zip` from the [releases page](https://github.com/id10tmau5/chromatarium/releases/latest) in a browser and unzip it. Either way, SmartScreen warns the first time: **More info → Run anyway**.

### macOS (Apple silicon or Intel)

```bash
v=$(curl -fsSLI -o /dev/null -w '%{url_effective}' https://github.com/id10tmau5/chromatarium/releases/latest | sed 's#.*/v##')
arch=$([ "$(uname -m)" = arm64 ] && echo aarch64 || echo x86_64)
name="chromatarium-server-${v}-${arch}-apple-darwin"
mkdir -p ~/Apps && cd ~/Apps
curl -fsSLO "https://github.com/id10tmau5/chromatarium/releases/download/v${v}/${name}.tar.gz"
curl -fsSLO "https://github.com/id10tmau5/chromatarium/releases/download/v${v}/SHA256SUMS"
shasum -a 256 -c SHA256SUMS --ignore-missing
tar -xzf "${name}.tar.gz" && cd "${name}"
xattr -d com.apple.quarantine chromatarium-server 2>/dev/null   # curl doesn't quarantine; a browser download does
./chromatarium-server
```

### Linux (x86_64 or ARM64, any distribution)

```bash
v=$(curl -fsSLI -o /dev/null -w '%{url_effective}' https://github.com/id10tmau5/chromatarium/releases/latest | sed 's#.*/v##')
arch=$(uname -m | sed 's/arm64/aarch64/')
name="chromatarium-server-${v}-${arch}-unknown-linux-musl"
mkdir -p ~/Apps && cd ~/Apps
curl -fsSLO "https://github.com/id10tmau5/chromatarium/releases/download/v${v}/${name}.tar.gz"
curl -fsSLO "https://github.com/id10tmau5/chromatarium/releases/download/v${v}/SHA256SUMS"
sha256sum -c SHA256SUMS --ignore-missing
tar -xzf "${name}.tar.gz" && cd "${name}" && ./chromatarium-server
```

### Docker (any system with Docker)

No login:

```bash
docker run -d --name chromatarium --restart unless-stopped \
  -p 127.0.0.1:4747:4747 -v chromatarium-config:/config \
  ghcr.io/id10tmau5/chromatarium:latest
```

Open http://localhost:4747/. Upgrading works as in the private section (`docker pull`, `docker rm -f`, run again).

### Cloudflare Pages, Netlify and Vercel

The same as [while private](#cloudflare-pages-netlify-and-vercel): set the secrets, then every green `main` deploys.

### GitHub Pages

1. Settings → Pages → Source: **GitHub Actions** (once).
2. Run `gh workflow run deploy.yml -R id10tmau5/chromatarium`, or wait for the next green `main`.
3. It's live at https://id10tmau5.github.io/chromatarium/. Pages can't send custom headers, so the page's own security policy covers it, without `frame-ancestors` or cross-origin isolation ([deploy/github-pages/README.md](../deploy/github-pages/README.md)).

### From source (development)

The same as [while private](#from-source-development), with a plain clone:

```bash
git clone https://github.com/id10tmau5/chromatarium.git && cd chromatarium
```
