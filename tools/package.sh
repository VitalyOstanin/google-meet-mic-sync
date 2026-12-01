#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
files=(manifest.json extension native_host.py register.sh README.md README.ru.md LICENSE)
if [[ -n "$(git status --porcelain -- "${files[@]}")" ]]; then
    echo "Commit the package files before building the ZIP." >&2
    exit 1
fi

version=$(git show HEAD:manifest.json | jq -er '.version')
out="dist/google-meet-mic-sync-$version.zip"
mkdir -p dist
git archive --format=zip --prefix=google-meet-mic-sync/ -o "$out" HEAD -- "${files[@]}"
printf '%s\n' "$out"
