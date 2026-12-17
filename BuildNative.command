#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$(uname)" != Darwin ]]; then echo "Build on macOS with Xcode Command Line Tools."; exit 1; fi
APP="${APP_PATH:-Colima Control.app}"  # BuildDMG builds into a temp folder so a running copy is never overwritten
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
rm -rf "$APP/Contents/Resources/__pycache__"
cp control.py advanced.py memguard.py ai.py remote.py events.py workflows.py disk.py storage.py diskmove.py diskguard.py kube.py floci.py app.js learn.js app.css index.html favicon.svg apple-touch-icon.png AppIcon.icns "$APP/Contents/Resources/"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleExecutable</key><string>ColimaControl</string><key>CFBundleIconFile</key><string>AppIcon</string><key>CFBundleIdentifier</key><string>local.colimacontrol.desktop</string><key>CFBundleName</key><string>Colima Control</string><key>CFBundleVersion</key><string>1.0</string><key>CFBundlePackageType</key><string>APPL</string><key>LSMinimumSystemVersion</key><string>13.0</string></dict></plist>
PLIST
xcrun swiftc -O native/main.swift -framework AppKit -framework WebKit -o "$APP/Contents/MacOS/ColimaControl"
codesign --force --sign - "$APP"
[[ "${NO_OPEN:-}" == 1 ]] || open "$APP"
