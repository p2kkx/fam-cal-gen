// Project backup: export / import as a ZIP. project.json restores everything; the other JSON files are the
// formats of the command-line tool (calendar.json etc.) for people who want to reuse them there.
import { zipFiles, unzipBlob } from "./render.js";
import { getPhoto, putPhoto, putProject, clearAll, allPhotoIds } from "./store.js";
import { buildImg } from "./photos/sync.js";

const text = obj => new TextEncoder().encode(JSON.stringify(obj, null, 1) + "\n");
const bytesOf = async id => new Uint8Array(await (await getPhoto(id)).arrayBuffer());

export async function exportZip(project, includePhotos) {
  const files = [
    { path: "project.json", bytes: text(project) },
    { path: "calendar.json", bytes: text({ name: project.name, year: project.year }) },
    { path: "common_holiday.json", bytes: text({ holidays: project.holidays }) },
    { path: "kita_holiday.json", bytes: text({ closing_days: project.closing_days }) },
    { path: "img.json", bytes: text(buildImg(project)) },
    { path: "scenes.json", bytes: text(project.scenes) },
  ];
  if (includePhotos) for (const id of await allPhotoIds()) files.push({ path: `photos/${id}.jpg`, bytes: await bytesOf(id) });
  return zipFiles(files);
}

const isObj = v => v && typeof v === "object" && !Array.isArray(v);
function validate(p) {
  if (!isObj(p) || typeof p.name !== "string" || !Number.isInteger(p.year) || !Array.isArray(p.holidays) || !Array.isArray(p.closing_days)
    || !isObj(p.scenes) || !isObj(p.scenes.seasons) || !isObj(p.slots) || !isObj(p.photos)) throw new Error("Das ist keine gültige Sicherungsdatei dieses Programms.");
}

/** Replace the stored project by the one in the ZIP. Throws (and changes nothing) when the file is not valid. */
export async function importZip(file) {
  let files;
  try { files = await unzipBlob(file); } catch { throw new Error("Die Datei ist kein ZIP-Archiv."); }
  const entry = files.find(f => f.path === "project.json");
  if (!entry) throw new Error("Das ist keine gültige Sicherungsdatei dieses Programms (project.json fehlt).");
  const project = JSON.parse(new TextDecoder().decode(entry.bytes));
  validate(project);
  const photos = new Map(files.filter(f => f.path.startsWith("photos/")).map(f => [f.path.slice(7, -4), f.bytes]));
  for (const id of Object.keys(project.photos)) if (!photos.has(id)) {  // exported without photos: forget the missing ones
    delete project.photos[id];
    for (const slots of Object.values(project.slots)) slots.forEach((s, i) => { if (s === id) slots[i] = null; });
  }
  await clearAll();
  for (const [id, bytes] of photos) if (project.photos[id]) await putPhoto(id, new Blob([bytes], { type: "image/jpeg" }));
  await putProject(project);
}

export const wipe = clearAll;

export const backupSection = {
  id: "backup", title: "Sichern",
  render(box, { project }) {
    box.innerHTML = `<h2>Projekt sichern</h2>
      <p class="hint"><b>Wichtig:</b> Alles liegt nur in diesem Browser. Wenn du Browserdaten löschst oder den Rechner wechselst, ist es weg. Lade deshalb regelmäßig eine Sicherung herunter.</p>
      <p><button id="export-photos" class="primary">Sicherung mit Fotos herunterladen</button></p>
      <p><button id="export-plain">Sicherung ohne Fotos herunterladen</button></p>
      <h3>Wiederherstellen</h3>
      <p><label class="link">Sicherungsdatei öffnen …<input id="import-file" type="file" accept=".zip,application/zip" hidden></label></p>
      <p id="backup-status" class="hint"></p>`;
    const status = box.querySelector("#backup-status");
    const download = async withPhotos => {
      status.textContent = "Wird erstellt …";
      const blob = await exportZip(project, withPhotos);
      Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `kalender-${project.year}${withPhotos ? "" : "-ohne-fotos"}.zip` }).click();
      status.textContent = "✓ Sicherung heruntergeladen.";
    };
    box.querySelector("#export-photos").onclick = () => download(true);
    box.querySelector("#export-plain").onclick = () => download(false);
    box.querySelector("#import-file").onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      if (!confirm("Das aktuelle Projekt wird durch die Sicherung ersetzt. Fortfahren?")) return;
      try { await importZip(file); location.reload(); } catch (err) { status.textContent = "⚠ " + err.message; }
    };
  },
};
