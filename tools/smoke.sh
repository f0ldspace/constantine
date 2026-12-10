#!/usr/bin/env bash
# Smoke-test the built site: serve dist/ and fetch the key addresses.
# Usage: tools/smoke.sh [port]        (default 8177)
set -euo pipefail
cd "$(dirname "$0")/.."
port="${1:-8177}"

if ! python3 -c "import socket; s = socket.socket(); s.bind(('127.0.0.1', $port))" 2>/dev/null; then
  echo "smoke: port $port is already taken — pass another: tools/smoke.sh 8300" >&2
  exit 1
fi

if [ ! -f dist/index.html ]; then
  echo "smoke: dist/ is not built — run: bun tools/build_web.ts" >&2
  exit 1
fi

python3 -m http.server "$port" -d dist >/dev/null 2>&1 &
server=$!
trap 'kill $server 2>/dev/null || true' EXIT
sleep 1
for path in "" data/catalog.json sw.js data/kjv/meta.json data/kjv/gen.json lib/model.js; do
  curl -fsS -o /dev/null -w "%{http_code}  /${path}\n" "http://127.0.0.1:${port}/${path}"
done
echo "smoke ok — the site is at http://127.0.0.1:${port}/ (server stopped)"
