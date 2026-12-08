<!--
  ==============================================================================
  Name:             CONTRIBUTING.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.1.0
  Description:      How to set up, write, test, sign off and submit changes to
                    Chromatarium.
  Requirements:     None
  Associated Files: CODE_OF_CONDUCT.md, SECURITY.md, docs/STYLE-GUIDE.md,
                    docs/ARCHITECTURE.md, .github/PULL_REQUEST_TEMPLATE.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# Contributing to Chromatarium

Thanks for helping. This guide covers everything a pull request needs to get merged. If something here is unclear, open a discussion or a draft pull request and ask.

## Contents

1. [Ground rules](#ground-rules)
2. [Setting up](#setting-up)
3. [Making a change](#making-a-change)
4. [File headers and comments](#file-headers-and-comments)
5. [Tests and checks](#tests-and-checks)
6. [Commits and sign-off (DCO)](#commits-and-sign-off-dco)
7. [The license boundary](#the-license-boundary)
8. [Pull request checklist](#pull-request-checklist)

## Ground rules

- Be kind. The [Code of Conduct](CODE_OF_CONDUCT.md) applies everywhere.
- Report vulnerabilities privately, never in a public issue. See [SECURITY.md](SECURITY.md).
- Open an issue before starting large changes so the approach can be agreed first.
- Read [docs/STYLE-GUIDE.md](docs/STYLE-GUIDE.md). It is the rulebook for code, comments, errors, validation and accessibility.

## Setting up

```bash
git clone https://github.com/id10tmau5/chromatarium.git
cd chromatarium
cargo test --workspace        # installs the pinned toolchain on first run
```

For the web app you also need Node.js 22.12+, pnpm 10.16+ and, to build the real engine, the `wasm-bindgen` command at the exact version in `Cargo.lock`:

```bash
corepack enable                                   # provides the pnpm version pinned in package.json
pnpm install --frozen-lockfile
cargo install wasm-bindgen-cli --version 0.2.130 --locked
# Optional locally, required in CI: Binaryen's wasm-opt shrinks the engine
# (https://github.com/WebAssembly/binaryen/releases; put its bin folder on PATH)
pnpm build:wasm                                   # compiles the engine into packages/core-wasm/pkg
pnpm --filter @chromatarium/web dev               # http://localhost:5173
```

No Rust toolchain handy? `pnpm --filter @chromatarium/web dev:stub` runs the app on the test-only stub engine (approximate colors, with a banner saying so). It is good enough for interface work, but check color behavior on the real engine before opening a pull request.

## Making a change

1. Create a branch from `main` named `type/short-description`, for example `feat/homing-name-input` or `fix/hex-parse-whitespace`.
2. Keep each pull request focused on one change.
3. Update docs in the same pull request: the README if behavior visible to users changed, `CHANGELOG.md` under **[Unreleased]** for anything notable, and `docs/ARCHITECTURE.md` or `docs/DECISIONS.md` for structural changes.

## File headers and comments

**Every file gets the standard header.** The exact templates for each file type are in [docs/STYLE-GUIDE.md](docs/STYLE-GUIDE.md#file-headers). The fields are:

| Field | Rule |
|---|---|
| `Name` | Exactly the file's name |
| `Author` | `Rocky Cooper (id10tmau5)` for files from the maintainer; contributors add themselves on a `Contributors:` line |
| `Version` | Three-part version of the release in which the file last changed |
| `Description` | What the file is for |
| `Requirements` | What it needs to run or build |
| `Associated Files` | Files that work together with this one |
| `SPDX-License-Identifier` | `MIT OR Apache-2.0` inside `crates/chromatarium-core/`, `AGPL-3.0-or-later` everywhere else |

`scripts/check-headers.sh` enforces all of this in CI.

**Comment generously.** This codebase is meant to be tweaked by hand later. Explain *why* code exists, what each function is for, and anything surprising. Every function gets a short comment, and every public item gets a doc comment.

## Tests and checks

Run these before pushing; CI runs the same commands.

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
bash scripts/check-headers.sh

# Web app
pnpm lint && pnpm typecheck && pnpm test
pnpm build && pnpm check:bundle
pnpm --filter @chromatarium/web exec playwright install chromium   # first time only
E2E_BROWSERS=chromium pnpm e2e
```

CI runs the browser tests in Chromium, Firefox and WebKit against the real engine, with an axe accessibility scan of every screen in every layout and color scheme.

New behavior needs tests. Bug fixes need a test that fails without the fix. Anything that parses user input also needs tests for invalid input, and a property test or fuzz target if it accepts free-form text.

Slower checks, run before changing parsers or formats (CI runs them weekly):

```bash
cargo test --release -p chromatarium-core --test properties -- --ignored   # all 16.7M colors
cd crates/chromatarium-core && cargo +nightly fuzz run parse_color -- -max_total_time=60
```

**Changing a setting?** Edit `crates/chromatarium-config/src/settings.rs`, then regenerate the two files in `config/` (commands in `config/README.md`). Tests fail until you do. The settings form in the web app is generated from the schema; add a label to `packages/i18n/src/en.ts` only if the generated one reads badly.

**Changing what the WebAssembly engine returns?** Regenerate the shared fixtures with `cargo run -p chromatarium-wasm --example capture_fixtures`, and update the matching types in `packages/core-wasm/src/types.ts`. A Rust test fails until the fixtures match.

## Security findings

The Security workflow comments on your pull request if it finds something. Fix it if you can; the comment links each finding to the exact line and the rule's guidance.

If a finding is a false positive or an accepted risk, accept it in the same pull request so it gets reviewed:

- **Code findings (CodeQL):** add an entry to `.github/security-accepted.json`:

  ```json
  {
    "fingerprint": "f48b1adf6db80d7b",
    "reason": "Input is a compile-time constant, never user data.",
    "acceptedBy": "your-github-name",
    "expires": "2027-04-30"
  }
  ```

  The fingerprint is the 16-character value in the report and the tracking issue. Keep the expiry within a year; after it passes, the finding counts again.
- **Dependency vulnerabilities (OSV):** fixing usually means updating the dependency. If an update isn't possible yet, add an `[[IgnoredVulns]]` entry to `osv-scanner.toml` with the vulnerability ID, an `ignoreUntil` date, and a reason that includes your name.

## Commits and sign-off (DCO)

Chromatarium uses the [Developer Certificate of Origin](https://developercertificate.org/) instead of a contributor license agreement. Signing off certifies that you wrote the change or otherwise have the right to submit it under the project's licenses.

Add the sign-off with `-s`:

```bash
git commit -s -m "fix(core): reject hex codes with embedded whitespace"
```

That appends a line like:

```text
Signed-off-by: Your Name <you@example.com>
```

The name and email must match the commit author. CI checks every commit in the pull request. The one exception is Dependabot: on pull requests it opens, its own commits are skipped, because a bot can't certify the DCO. The maintainer reviews those updates before merging, and any other commit pushed to such a branch is still checked. To fix a missing sign-off on your last commit, run `git commit --amend -s --no-edit` and force-push; for several commits, run `git rebase --signoff main`.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore`, with an optional scope such as `core`, `cli`, `web` or `docs`.

## The license boundary

The repository has two license zones (see [docs/DECISIONS.md](docs/DECISIONS.md), D-003):

| Zone | License | May use code from |
|---|---|---|
| `crates/chromatarium-core/` | MIT OR Apache-2.0 | Only permissively licensed code |
| Everything else | AGPL-3.0-or-later | The core, and permissively licensed code |

Code flows **one way**: from the core into the apps, never back. Never copy code from an AGPL file into the core. If an app feature needs logic that belongs in the core, write it fresh in the core.

## Pull request checklist

The pull request template repeats this list:

- [ ] Every new or changed file has the standard header with the correct license
- [ ] Code is commented, and every function says what it does
- [ ] Inputs are validated, and errors say what went wrong and how to fix it
- [ ] Tests cover the change, including invalid input
- [ ] Accessibility: keyboard, screen reader and reduced motion still work
- [ ] Docs and `CHANGELOG.md` are updated
- [ ] Every commit is signed off
