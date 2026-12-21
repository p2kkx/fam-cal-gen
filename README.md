# cal-gen-web

Browser version of cal-gen: edit all calendar inputs and render the print PDF, no server needed.

## Runtime (spike verdict: GO)

- Pyodide 0.29.3 from jsDelivr, running in a Web Worker.
- Pillow comes with Pyodide (11.3). reportlab is not in the Pyodide distribution, so the pure-Python wheels
  `vendor/reportlab-4.3.1-py3-none-any.whl` (same version as the CLI) and `vendor/chardet-5.2.0-...whl` are
  installed with micropip.
- Measured in headless Chromium: ~4.9 s cold start (Pyodide + packages), ~0.7 s for a first one-page PDF
  with a bundled TTF font and an embedded JPEG.

## Tests

`python3 -m unittest discover tests`, `node --test tests/*.test.js`, and browser tests via
`node tests/browser.mjs <url>` (needs `chromium`; pages write `PASS`/`FAIL` into `#out`).
