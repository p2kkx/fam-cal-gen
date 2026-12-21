importScripts("https://cdn.jsdelivr.net/pyodide/v0.29.3/full/pyodide.js");
(async () => {
  const t0 = performance.now();
  const py = await loadPyodide();
  await py.loadPackage(["pillow", "micropip"]);
  const micropip = py.pyimport("micropip");
  const base = new URL("../vendor/", self.location).href;
  await micropip.install([base + "chardet-5.2.0-py3-none-any.whl", base + "reportlab-4.3.1-py3-none-any.whl"]);
  const font = new Uint8Array(await (await fetch("../fonts/DejaVuSans.ttf")).arrayBuffer());
  py.FS.writeFile("/DejaVuSans.ttf", font);
  const t1 = performance.now();
  const pdf = py.runPython(`
import io
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
pdfmetrics.registerFont(TTFont("Body", "/DejaVuSans.ttf"))
buf = io.BytesIO()
c = canvas.Canvas(buf, pagesize=(300, 200))
c.setFont("Body", 20); c.drawString(20, 150, "Spike ÄÖÜ ß ✓")
im = Image.new("RGB", (60, 40), (200, 80, 40)); b = io.BytesIO(); im.save(b, "JPEG")
b.seek(0); c.drawImage(ImageReader(b), 20, 40, 120, 80)
c.save(); buf.getvalue()
`).toJs();
  postMessage({ ok: true, bytes: pdf.length, loadMs: Math.round(t1 - t0), renderMs: Math.round(performance.now() - t1), head: String.fromCharCode(...pdf.slice(0, 5)) });
})().catch(e => postMessage({ ok: false, error: String(e) }));
