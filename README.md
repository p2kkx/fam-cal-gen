# Family Calendar Generator (fam-cal-gen)

A family wall calendar (DIN A3, portrait or landscape, Wire-O, print-ready PDF with bleed) that is edited completely
in the browser. No server, no accounts. Photos and data never leave the device. The user interface is German.

**Use it online:** <https://p2kkx.github.io/fam-cal-gen/> (desktop and smartphone)
**Source code:** <https://github.com/p2kkx/fam-cal-gen>

## Features

- Cover titled "Unser Familienkalender" (editable) plus year, and twelve month pages.
- Up to twelve photos per month with crop, ready-made templates, automatic arrangement and a photo editor on top of the page
  (move, scale, rotate, portrait, layers), optionally with a white frame.
- Backgrounds: your own picture, or one of ten patterns (twigs, dots, stripes, zigzag, triangles, honeycomb, waves,
  fans, diamonds, terrazzo) with base colour, pattern colour, opacity and size. One background for the whole year,
  or an own one per page.
- Selectable fonts for titles and for the calendar.
- Calendar with ISO week numbers. Public holidays per German state (from openholidaysapi.org) and your own days such as
  birthdays are listed below the month; public holidays are printed bold.
- Autosave in the browser (IndexedDB); ZIP backup with or without photos, restorable completely or without the photos.
- The PDF is rendered by `render_core.py` (reportlab + Pillow) running in Pyodide inside a Web Worker.

## Run locally

```
python3 -m http.server 8765      # then open http://localhost:8765/
```

The first start downloads Pyodide (~10 MB) from cdn.jsdelivr.net.

## Deploy

Push to `main`; `.github/workflows/pages.yml` publishes the site to GitHub Pages
(Settings → Pages → Source: GitHub Actions).

## Layout

| Path | Purpose |
|------|---------|
| `index.html`, `src/` | UI (ES modules), worker (`src/worker.js`), IndexedDB store, editors |
| `render_core.py` | Calendar and pattern renderer: `render_pdf(project, pages, img_root)` |
| `defaults/` | Default name and holidays |
| `assets/patterns/` | Pattern thumbnails, rendered with `draw_background` |
| `assets/cat/` | Cat sprites (from Ishiyumi, MIT) |
| `vendor/` | reportlab 4.3.1 and chardet wheels (not in Pyodide), pdf.js |
| `fonts/` | DejaVu, Quicksand, Patrick Hand, Pacifico, Great Vibes, Amatic SC (license files included), embedded in the PDF |

## Tests

`tests/run_all.sh` runs everything: Python (`unittest`, needs `pdftoppm`/`pdfinfo` from poppler), JS (`node --test`) and
the browser tests (needs `chromium` and network).

## License

[GPL-3.0](LICENSE). Bundled third-party files keep their own licenses (see `fonts/`).
