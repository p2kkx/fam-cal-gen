import { downloadPdf } from "./app.js";
// Project backup: export / import as a ZIP. project.json restores everything. The other JSON files are
// human-readable copies (calendar.json, scenes.json …); the CLI cannot read the dated holidays or the photo paths.
// README.txt explains how to restore and names the app address.
import { zipFiles, unzipBlob } from "./render.js";
import { getPhoto, replaceAll, clearAll, allPhotoIds } from "./store.js";
import { validateProject } from "./validate.js";
import { buildReadme, appUrl, APP_URL } from "./readme.js";
import { REPO_URL } from "./info.js";
import { buildImg } from "./photos/sync.js";

const text = obj => new TextEncoder().encode(JSON.stringify(obj, null, 1) + "\n");
const bytesOf = async id => new Uint8Array(await (await getPhoto(id)).arrayBuffer());

export async function exportZip(project, includePhotos) {
  const files = [
    { path: "README.txt", bytes: new TextEncoder().encode(buildReadme({ url: appUrl(APP_URL, location), repo: REPO_URL, withPhotos: includePhotos, year: project.year, name: project.name })) },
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

/** Replace the stored project by the one in the ZIP. Throws (and changes nothing) when the file is not valid. */
export async function importZip(file) {
  let files;
  try { files = await unzipBlob(file); } catch { throw new Error("Die Datei ist kein ZIP-Archiv."); }
  const entry = files.find(f => f.path === "project.json");
  if (!entry) throw new Error("Das ist keine gültige Sicherungsdatei dieses Programms (project.json fehlt).");
  const project = JSON.parse(new TextDecoder().decode(entry.bytes));
  validateProject(project);
  const bgIds = new Set(Object.values(project.scenes.seasons).map(s => s.image).filter(Boolean));
  const photos = new Map(files.filter(f => f.path.startsWith("photos/")).map(f => [f.path.slice(7, -4), f.bytes]));
  for (const s of Object.values(project.scenes.seasons)) if (s.image && !photos.has(s.image)) delete s.image;  // exported without photos
  for (const id of Object.keys(project.photos)) if (!photos.has(id)) {  // exported without photos: forget the missing ones
    delete project.photos[id];
    for (const slots of Object.values(project.slots)) slots.forEach((s, i) => { if (s === id) slots[i] = null; });
  }
  const blobs = new Map([...photos].filter(([id]) => project.photos[id] || bgIds.has(id)).map(([id, bytes]) => [id, new Blob([bytes], { type: "image/jpeg" })]));
  await replaceAll(project, blobs);
}

export const wipe = clearAll;

export const backupSection = {
  id: "backup", title: "Speichern",
  render(box, { project }) {
    box.innerHTML = `<h2>PDF für den Druck</h2>
      <p><button id="download" class="primary">PDF herunterladen</button></p>
      <p class="hint">Erzeugt den ganzen Kalender (Titelseite und 12 Monate) in voller Qualität. Das kann einen Moment dauern.</p>
      <h2>Projekt sichern</h2>
      <p class="hint"><b>Wichtig:</b> Alles liegt nur in diesem Browser. Wenn du Browserdaten löschst, den Rechner wechselst oder der Browser lange nicht benutzt wurde (Safari löscht dann Webseiten-Daten), ist es weg. Lade deshalb regelmäßig eine Sicherung herunter.</p>
      <p><button id="export-photos" class="primary">Sicherung mit Fotos herunterladen</button></p>
      <p><button id="export-plain">Sicherung ohne Fotos herunterladen</button></p>
      <h3>Wiederherstellen</h3>
      <p><button id="import-btn">Sicherungsdatei öffnen …</button><input id="import-file" type="file" accept=".zip,application/zip" hidden></p>
      <p id="backup-status" class="hint"></p>`;
    box.querySelector("#download").onclick = e => downloadPdf(e.target);
    const status = box.querySelector("#backup-status");
    const download = async withPhotos => {
      status.textContent = "Wird erstellt …";
      try {
        const blob = await exportZip(project, withPhotos);
        Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `kalender-${project.year}${withPhotos ? "" : "-ohne-fotos"}.zip` }).click();
        status.textContent = "✓ Sicherung heruntergeladen.";
      } catch (e) { status.textContent = "⚠ Sicherung fehlgeschlagen: " + e.message; }
    };
    box.querySelector("#export-photos").onclick = () => download(true);
    box.querySelector("#export-plain").onclick = () => download(false);
    box.querySelector("#import-btn").onclick = () => box.querySelector("#import-file").click();
    box.querySelector("#import-file").onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      if (!confirm("Das aktuelle Projekt wird durch die Sicherung ersetzt. Fortfahren?")) return;
      try { await importZip(file); location.reload(); } catch (err) { status.textContent = "⚠ " + err.message; }
    };
  },
};
