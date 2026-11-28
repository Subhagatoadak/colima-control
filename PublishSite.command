#!/bin/bash
# Builds the website + downloads (macOS DMG, Linux package) and publishes them to https://colima-control.github.io
# Uses your normal GitHub login (git over HTTPS via `gh auth`); no extra keys or secrets.
set -euo pipefail
cd "$(dirname "$0")"
SITE_REPO="${SITE_REPO:-https://github.com/colima-control/colima-control.github.io.git}"
uv run --no-project python -m unittest test_control.py
OUT="$(mktemp -d)/site"; trap 'rm -rf "$(dirname "$OUT")"' EXIT
node site/build.mjs "$OUT"
./BuildDMG.command && cp "Colima Control.dmg" "$OUT/downloads/Colima-Control-macOS.dmg"
./BuildLinux.command "$OUT/downloads/colima-control-linux.tar.gz"
(cd "$OUT/downloads" && shasum -a 256 * > SHA256SUMS.txt)
touch "$OUT/.nojekyll"
SRC="$(git rev-parse --short HEAD 2>/dev/null || echo local)"
cd "$OUT"
git init -q -b main
git add -A
git -c user.name="$(git -C "$OLDPWD" config user.name || echo 'Colima Control')" -c user.email="$(git -C "$OLDPWD" config user.email || echo 'noreply@github.com')" commit -q -m "Publish website (source ${SRC})"
git push -q --force "$SITE_REPO" main   # the site repo holds only the latest build, so history stays small
echo "Published: https://colima-control.github.io  (source ${SRC})"
