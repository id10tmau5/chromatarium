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
| `check-bundle-size.mjs` | Fails if startup JavaScript is over 250 KB or the WebAssembly engine over 150 KB (gzipped) in a web build | `node scripts/check-bundle-size.mjs [dist-folder]` |

| Script | OS | Script type | Shell |
|---|---|---|---|
| `check-headers.sh` | Linux, macOS, Windows (WSL2 or Git Bash) | Bash | Bash 4+ |
| `check-dco.sh` | Linux, macOS, Windows (WSL2 or Git Bash) | Bash | Bash 4+ |

Both exit `0` on success, `1` when a check fails, and `2` for usage errors.
