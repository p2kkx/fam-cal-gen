// Runs Pyodide + render_core.py off the main thread.
// Messages in:  {id, project, pages, files?, clearImg?}  files: [{path, bytes}] written below /img before rendering
// Messages out: {type: "status", text} while loading, {type: "ready"}, {id, pdf: Uint8Array} or {id, error}
importScripts("https://cdn.jsdelivr.net/pyodide/v0.29.3/full/pyodide.js");
const root = new URL("../", self.location).href;
const post = (m, t) => postMessage(m, t || []);
let py;

const ready = (async () => {
  post({ type: "status", text: "Python wird geladen …" });
  py = await loadPyodide();
  await py.loadPackage(["pillow", "micropip"]);
  post({ type: "status", text: "reportlab wird installiert …" });
  await py.pyimport("micropip").install(["chardet-5.2.0-py3-none-any.whl", "reportlab-4.3.1-py3-none-any.whl"].map(n => root + "vendor/" + n));
  py.FS.mkdirTree("/app/fonts");
  const fetchBytes = async p => new Uint8Array(await (await fetch(root + p)).arrayBuffer());
  for (const p of ["render_core.py", "default_scenes.json", "fonts/DejaVuSans.ttf", "fonts/DejaVuSans-Bold.ttf"]) py.FS.writeFile("/app/" + p, await fetchBytes(p));
  py.runPython("import sys; sys.path.insert(0, '/app')\nimport render_core, json");
  post({ type: "ready" });
})().catch(e => post({ type: "status", text: "Start fehlgeschlagen: " + e }));

function writeFiles(files, clear) {
  if (clear) { try { py.runPython("import shutil; shutil.rmtree('/img', ignore_errors=True)"); } catch {} }
  for (const { path, bytes } of files || []) {
    const full = "/img/" + path;
    py.FS.mkdirTree(full.slice(0, full.lastIndexOf("/")));
    py.FS.writeFile(full, bytes);
  }
}

onmessage = async ({ data: { id, project, pages, files, clearImg } }) => {
  try {
    await ready;
    writeFiles(files, clearImg);
    py.globals.set("project_json", JSON.stringify(project));
    py.globals.set("pages", pages);
    const pdf = py.runPython("render_core.render_pdf(json.loads(project_json), list(pages), '/img')").toJs();
    post({ id, pdf }, [pdf.buffer]);
  } catch (e) { post({ id, error: String(e) }); }
};
