#!/bin/bash
# Builds "Colima Control.app" and packages it as a drag-to-Applications disk image.
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$(uname)" != Darwin ]]; then echo "Build on macOS with Xcode Command Line Tools."; exit 1; fi
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
APP_PATH="$STAGE/Colima Control.app" NO_OPEN=1 ./BuildNative.command
ln -s /Applications "$STAGE/Applications"
cp README.md "$STAGE/README.md"
rm -f "Colima Control.dmg"
hdiutil create -volname "Colima Control" -srcfolder "$STAGE" -fs HFS+ -format UDZO -ov "Colima Control.dmg" >/dev/null
echo "Built: $(pwd)/Colima Control.dmg"
