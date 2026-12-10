#!/usr/bin/env bash
# Constantine as a desktop app: the launcher behind the menu entry.
#
# It starts the local server for the built site only if one is not already
# running, opens the reader in its own app window (a chromium profile kept
# apart from the everyday browser), and stops the server when the window
# closes. Nothing is left running in the background.
#
# The window reads from the same storage every time, so highlights, notes
# and reading position stay put between launches.
set -euo pipefail
cd "$(dirname "$0")/.."

port=8177
url="http://127.0.0.1:${port}/"
data="${XDG_DATA_HOME:-$HOME/.local/share}/constantine/browser"

if [ ! -f dist/index.html ]; then
  echo "constantine: dist/ is not built — run: bun tools/build_web.ts" >&2
  exit 1
fi

browser=""
for candidate in chromium google-chrome-stable google-chrome brave; do
  if command -v "$candidate" >/dev/null 2>&1; then browser=$candidate; break; fi
done
if [ -z "$browser" ]; then
  echo "constantine: no chromium-family browser found" >&2
  exit 1
fi

own_server=0
if python3 -c "import socket; s = socket.socket(); s.bind(('127.0.0.1', $port))" 2>/dev/null; then
  # The port was free: it is ours to serve and ours to stop.
  python3 -m http.server "$port" --bind 127.0.0.1 --directory dist >/dev/null 2>&1 &
  server=$!
  own_server=1
fi

"$browser" \
  --class=Constantine \
  --user-data-dir="$data" \
  --no-first-run --no-default-browser-check \
  --ozone-platform-hint=auto \
  --app="$url" || rc=$?

if [ "${own_server:-0}" -eq 1 ]; then
  kill "${server:-0}" 2>/dev/null || true
fi
exit "${rc:-0}"
