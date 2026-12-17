#!/bin/bash
# Packages the browser dashboard for Colima on Linux (experimental): colima-control-linux.tar.gz
set -euo pipefail
cd "$(dirname "$0")"
OUT="${1:-colima-control-linux.tar.gz}"
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
D="$STAGE/colima-control"; mkdir -p "$D"
cp control.py advanced.py memguard.py ai.py remote.py events.py workflows.py disk.py storage.py diskmove.py diskguard.py kube.py floci.py \
   app.js learn.js app.css index.html favicon.svg apple-touch-icon.png README.md "$D/"
cat > "$D/colima-control" <<'SH'
#!/bin/sh
# Start the Colima Control dashboard (opens your browser). Ctrl+C stops the dashboard; Docker keeps running.
cd "$(dirname "$0")" || exit 1
command -v colima >/dev/null || { echo "Install Colima first: https://github.com/abiosoft/colima#installation"; exit 1; }
exec python3 control.py
SH
chmod +x "$D/colima-control"
tar -czf "$OUT" -C "$STAGE" colima-control
echo "Built: $OUT"
