#!/usr/bin/env bash
# ==============================================================================
# Name:             check-dco.sh
# Author:           Rocky Cooper (id10tmau5)
# Version:          0.1.0
# Description:      Verifies the Developer Certificate of Origin sign-off on
#                   every non-merge commit in a range: each commit must have
#                   a "Signed-off-by:" line whose email matches the commit
#                   author's email. Commits whose author email equals
#                   $DCO_EXEMPT_EMAIL are skipped (CI sets it only on
#                   pull requests opened by Dependabot, whose bot can't
#                   sign off; anyone else's commits there are still checked).
# Requirements:     Bash 4+, Git
# Associated Files: ../CONTRIBUTING.md, ../.github/workflows/ci.yml,
#                   ../docs/DECISIONS.md (D-013)
# SPDX-License-Identifier: AGPL-3.0-or-later
# ==============================================================================
#
# Usage:
#   bash scripts/check-dco.sh <base-ref> <head-ref>
#   bash scripts/check-dco.sh origin/main HEAD
#
# Exit codes:
#   0  every commit in base..head is signed off correctly
#   1  at least one commit is missing a matching sign-off
#   2  usage error (wrong arguments, unknown refs, not a Git repository)
#
# Environment:
#   DCO_EXEMPT_EMAIL  optional author email whose commits are skipped

set -euo pipefail

# ---- Mutable state -----------------------------------------------------------
BASE_REF=""
HEAD_REF=""
CHECKED=0
FAILED=0
SKIPPED=0
# Author email exempt from the check (empty: none). See the header.
EXEMPT_EMAIL="${DCO_EXEMPT_EMAIL:-}"


# ---- Functions ---------------------------------------------------------------

# Prints usage information to stdout.
print_usage() {
    cat <<'USAGE'
Usage: check-dco.sh <base-ref> <head-ref>

Checks that every non-merge commit in <base-ref>..<head-ref> has a
"Signed-off-by:" line matching its author's email.

Example:
  bash scripts/check-dco.sh origin/main HEAD
USAGE
}

# Prints a usage error and exits with status 2.
usage_error() {
    echo "check-dco: error: $1" >&2
    echo "Run 'bash scripts/check-dco.sh --help' for usage." >&2
    exit 2
}

# Validates arguments and stores the two refs.
parse_args() {
    if (($# == 1)) && [[ "$1" == "-h" || "$1" == "--help" ]]; then
        print_usage
        exit 0
    fi
    (($# == 2)) || usage_error "expected exactly two arguments: <base-ref> <head-ref>"
    BASE_REF="$1"
    HEAD_REF="$2"
}

# Confirms Git is available, we are inside a repository, and both refs
# resolve to commits. Catching this up front gives a clear message instead of
# a cryptic git error halfway through.
validate_environment() {
    command -v git >/dev/null 2>&1 || usage_error "git is not installed or not on PATH"
    git rev-parse --is-inside-work-tree >/dev/null 2>&1 || usage_error "not inside a Git repository"
    local ref
    for ref in "$BASE_REF" "$HEAD_REF"; do
        # The "--" stops a ref that starts with "-" from being read as an option.
        git rev-parse --verify --quiet "${ref}^{commit}" -- >/dev/null \
            || usage_error "'${ref}' is not a known commit (did you fetch with full history?)"
    done
}

# Reusable helper: returns success if the commit message contains a
# Signed-off-by line for the given email (case-insensitive). The email is
# matched as a literal string, so characters like "+" and "." are safe.
has_matching_signoff() {
    local commit="$1" email="$2"
    git log -1 --format='%B' "$commit" \
        | grep -i '^Signed-off-by:' \
        | grep -qiF "<${email}>"
}

# Checks one commit and prints the result.
check_commit() {
    local commit="$1" email subject short
    email="$(git log -1 --format='%ae' "$commit")"
    subject="$(git log -1 --format='%s' "$commit")"
    short="$(git rev-parse --short "$commit")"
    if [[ -n "$EXEMPT_EMAIL" && "${email,,}" == "${EXEMPT_EMAIL,,}" ]]; then
        echo "skip  ${short} ${subject} (exempt author ${email})"
        SKIPPED=$((SKIPPED + 1))
        return 0
    fi
    CHECKED=$((CHECKED + 1))
    if has_matching_signoff "$commit" "$email"; then
        echo "ok    ${short} ${subject}"
    else
        echo "FAIL  ${short} ${subject}"
        echo "      missing 'Signed-off-by: ... <${email}>' (fix with: git commit --amend -s --no-edit)"
        FAILED=$((FAILED + 1))
    fi
}

# Walks every non-merge commit in the range, oldest first.
run_checks() {
    # Full if-block on purpose: a false `cond && cmd` as the last statement
    # of the loop would make this function return 1 and end the script
    # under `set -e`.
    local commit
    while IFS= read -r commit; do
        if [[ -n "$commit" ]]; then
            check_commit "$commit"
        fi
    done < <(git rev-list --no-merges --reverse "${BASE_REF}..${HEAD_REF}")
}

# Prints the summary and exits with the right status code.
print_summary_and_exit() {
    echo "check-dco: ${CHECKED} commit(s) checked, ${SKIPPED} exempt, ${FAILED} missing sign-off"
    ((FAILED == 0)) || exit 1
    exit 0
}

# Entry point: calls functions only.
main() {
    parse_args "$@"
    validate_environment
    run_checks
    print_summary_and_exit
}

main "$@"
