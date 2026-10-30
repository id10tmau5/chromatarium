<!--
  ==============================================================================
  Name:             SECURITY.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Security policy: supported versions, how to report a
                    vulnerability privately, what happens next, and the
                    security practices the project follows.
  Requirements:     GitHub private vulnerability reporting enabled on the repo
  Associated Files: CONTRIBUTING.md, deny.toml, .github/workflows/ci.yml,
                    .github/workflows/security.yml
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# Security Policy

## Supported versions

Chromatarium is pre-1.0. Only the latest release receives security fixes.

| Version | Supported |
|---|:-:|
| Latest 0.x release | ✓ |
| Older releases | ✗ |

## Reporting a vulnerability

**Please do not open a public issue, discussion or pull request for a vulnerability.**

Report it privately through GitHub:

1. Go to the repository's **Security** tab.
2. Choose **Report a vulnerability**.
3. Describe the problem, how to reproduce it, and what an attacker could do with it.

Direct link: <https://github.com/id10tmau5/chromatarium/security/advisories/new>

### What to expect

This is a volunteer project, so these are good-faith targets rather than guarantees:

| Step | Target |
|---|---|
| Acknowledge your report | Within 7 days |
| Initial assessment and severity | Within 14 days |
| Fix or mitigation for confirmed issues | As fast as severity warrants |

You will be credited in the advisory and `CHANGELOG.md` unless you ask not to be.

## Scope

In scope: everything in this repository, including the web app, the `chromatarium` CLI, the portable local server, the Docker image and the deployment configs.

Out of scope: vulnerabilities in third-party hosting platforms themselves (report those to the platform), and social-engineering attacks.

## Security practices

These are enforced in code review and CI.

**Code**

- `unsafe` Rust is forbidden workspace-wide.
- No panics on user input; every parser returns an error that explains the problem.
- All external input is validated: color text (256-character limit, strict grammar), settings files (64 KiB limit, typed parsing, unknown keys rejected, `__proto__`/`constructor`/`prototype` keys rejected), command-line arguments, standard input (1 MiB and 1,000-color limits), URL parameters, and uploaded files (size, type and content checks).
- Parsers are property-tested on every build and fuzzed weekly with cargo-fuzz.
- The CLI never overwrites a file without `--force`, refuses to write through symbolic links or onto folders, and writes atomically (temporary file, then rename).
- No raw `innerHTML` or equivalent; user-supplied text is always inserted as text.
- Strict CSP (Content Security Policy) on every built page: only the app's own files may load, and `wasm-unsafe-eval` is the single extra permission, needed to compile WebAssembly (it does not allow `eval`). Runtimes that can send headers repeat the policy as a header.
- Shared links accept only a 3- or 6-digit hex color; anything else is ignored. Settings from files, imports and browser storage are size-limited and re-validated by the engine before use.
- The web app stores nothing in the browser unless "Remember settings" is on, and then only the settings that differ from the defaults.
- The local server listens on `127.0.0.1` only by default, answers only to loopback host names, and requires a per-run token from a same-origin page for any endpoint that writes files (or, later, relays to LAN devices). On a network address, saving is off unless started with `--allow-remote-saves`, which the Docker image sets; publish its port on `127.0.0.1` to keep it private.

**Supply chain**

- `cargo-deny` and `cargo-audit` check every Rust dependency for known vulnerabilities, license problems and untrusted sources.
- `pnpm audit` and OSV-Scanner cover JavaScript dependencies; CodeQL scans the code and the workflows.
- pnpm refuses package versions published less than 3 days ago and blocks dependency install scripts unless explicitly allowed.
- Exact versions are pinned; Dependabot proposes updates, and CI must pass before any update merges.
- Toolchains are pinned (`rust-toolchain.toml`, `.nvmrc`, `packageManager`).
- Third-party GitHub Actions are pinned to a full commit hash (with the version in a comment), so a moved or hijacked tag can't change what runs; Dependabot updates the pins. GitHub's own `actions/*` and `github/codeql-action` are referenced by major version.

**Code scanning**

- CodeQL (`security-extended` queries) and OSV-Scanner run on every push, pull request and weekly.
- When the repository can't use GitHub's Security tab, results are tracked as GitHub issues labeled `security`, one per finding, opened and closed automatically (D-033). Pull requests get a summary comment and inline annotations, and fail if they add a finding at medium severity or above.
- A finding can be accepted only through a reviewed pull request: an entry in `.github/security-accepted.json` (or `osv-scanner.toml` for dependencies) with a reason, a name and an expiry date. After that date it counts again.

**CI**

- Workflows run with a read-only `GITHUB_TOKEN` by default; jobs request extra permissions individually.
- Untrusted values (branch names, pull request data) reach shell steps only through environment variables, never through inline expression expansion.
- Deploy tokens live only in repository secrets, and deploy jobs run only when the matching secret exists.
