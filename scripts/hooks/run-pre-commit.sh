#!/bin/sh
# Shared pre-commit entry (Rust fmt/clippy today; ESLint in apps can plug in here — #222).
set -e
root=$(git rev-parse --show-toplevel)
cd "$root"
exec node scripts/hooks/run-pre-commit.mjs