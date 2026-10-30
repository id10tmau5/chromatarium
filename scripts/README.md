<!--
  ==============================================================================
  Name:             README.md
  Author:           Rocky Cooper (id10tmau5)
  Version:          0.0.1
  Description:      Explains what lives in scripts/ (repository maintenance scripts).
  Requirements:     None
  Associated Files: check-headers.sh, check-dco.sh, ../README.md
  SPDX-License-Identifier: AGPL-3.0-or-later
  ==============================================================================
-->

# scripts/

Repository maintenance scripts. CI runs each of these; you can run them locally too.

| Script | What it does | Usage |
|---|---|---|
| `check-headers.sh` | Verifies every file's standard header, that `Name` matches the file, and that the license matches the folder | `bash scripts/check-headers.sh [--verbose]` |
| `check-dco.sh` | Verifies every commit in a range has a `Signed-off-by` line matching its author | `bash scripts/check-dco.sh <base-ref> <head-ref>` |
| `security-report.mjs` | Tracks CodeQL and OSV-Scanner findings without GitHub's Security tab: summaries, annotations, a PR comment, one issue per finding, reviewed acceptances, pass/fail (D-033). Tests in `test/` | `node scripts/security-report.mjs --help` |
| `check-bundle-size.mjs` | Fails if startup JavaScript is over 250 KB, the largest on-demand chunk over 300 KB, or the WebAssembly engine over 150 KB (gzipped) in a web build | `node scripts/check-bundle-size.mjs [dist-folder]` |
| `deploy-host.mjs` | Publishes a finished site to Netlify (one zip upload) or Vercel (file uploads, then a production deployment) through their APIs, with no dependencies; tokens come from the environment. Tests in `test/` | `node scripts/deploy-host.mjs <netlify\|vercel> <folder> [--dry-run]` |

| Script | OS | Script type | Shell |
|---|---|---|---|
| `check-headers.sh` | Linux, macOS, Windows (WSL2 or Git Bash) | Bash | Bash 4+ |
| `check-dco.sh` | Linux, macOS, Windows (WSL2 or Git Bash) | Bash | Bash 4+ |
| `security-report.mjs` | Linux, macOS, Windows | Node.js module | Node.js 22+ |
| `check-bundle-size.mjs` | Linux, macOS, Windows | Node.js module | Node.js 22+ |
| `deploy-host.mjs` | Linux, macOS (Windows: Vercel only, Netlify needs `zip`) | Node.js module | Node.js 22+ |

All exit `0` on success and `1` when a check or deploy fails; those that take options exit `2` for usage errors.
