#!/bin/sh
# Runs every test: Python unit tests, JS unit tests, and the browser tests (needs chromium and network for Pyodide).
set -e
cd "$(dirname "$0")/.."
python3 -m unittest discover tests
node --test tests/*.test.js
python3 -m http.server 8765 >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER' EXIT
sleep 1
for t in smoke editors photos info backgrounds backup fixes preview layout mobile; do
  echo "== $t"
  node tests/browser.mjs "http://localhost:8765/tests/e2e/$t.html" 240
done
