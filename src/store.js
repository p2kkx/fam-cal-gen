// IndexedDB persistence: one project per browser (key "project") and the photo blobs (store "photos").
export const DEFAULT_COLORS = { accent: "#C0703A", weekday: "#2B2119" };  // same as render_core.py
export const DEFAULT_BACKGROUND = { pattern: "twigs", base: "#F1E2C6", color: "#D2A35C", opacity: 0.5, scale: 1 };
const DB = "fam-cal-gen";
const open = () => new Promise((resolve, reject) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("photos"); };
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
const tx = async (store, mode, fn) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => { db.close(); resolve(req?.result); };
    t.onerror = () => reject(t.error);
    t.onabort = () => { db.close(); reject(t.error || new Error("Speichern im Browser fehlgeschlagen (Speicher voll?)")); };
  });
};

const json = async p => (await fetch(new URL("../" + p, import.meta.url))).json();

export async function defaultProject() {
  const [cal, common] = await Promise.all(["defaults/calendar.json", "defaults/common_holiday.json"].map(json));
  return { name: cal.name, year: new Date().getFullYear() + 1, state: "DE-BW", orientation: "portrait", print: { bleed_mm: 3, binding_mm: 20, jpeg_quality: 88, min_dpi: 150 }, colors: { accent: DEFAULT_COLORS.accent }, holidays: common.holidays, background: { ...DEFAULT_BACKGROUND }, month_backgrounds: {}, photo_frame: false, img: { images: {} }, slots: {}, photos: {} };
}

export async function loadProject() {
  const saved = await tx("kv", "readonly", s => s.get("project"));
  if (!saved) return defaultProject();
  if (!Number.isInteger(saved.year)) saved.year = new Date().getFullYear() + 1;  // older versions stored "next"
  return saved;
}
export const putProject = project => tx("kv", "readwrite", s => s.put(project, "project"));
let bgVersion = 0;  // changes when an uploaded background changes, so cached previews of its pages are dropped
export const backgroundVersion = () => bgVersion;
export const putPhoto = (id, blob) => { if (id.startsWith("bg_")) bgVersion++; return tx("photos", "readwrite", s => s.put(blob, id)); };
export const getPhoto = id => tx("photos", "readonly", s => s.get(id));
export const deletePhoto = id => { if (id.startsWith("bg_")) bgVersion++; return tx("photos", "readwrite", s => s.delete(id)); };
export const allPhotoIds = () => tx("photos", "readonly", s => s.getAllKeys());
/** Replace the stored project and photos (Map id -> Blob). The new data is written before anything old is removed. */
export async function replaceAll(project, photos) {
  for (const [id, blob] of photos) await putPhoto(id, blob);
  await putProject(project);
  for (const id of await allPhotoIds()) if (!photos.has(id)) await deletePhoto(id);
}
export const clearAll = async () => { await tx("kv", "readwrite", s => s.clear()); await tx("photos", "readwrite", s => s.clear()); };

let timer, pending;
export function saveProject(project) {  // debounced 300 ms; flushed when the tab is hidden or closed
  pending = project;
  clearTimeout(timer);
  timer = setTimeout(flushProject, 300);
}
export function flushProject() {
  clearTimeout(timer);
  if (pending) { const p = pending; pending = null; return putProject(p).catch(e => onSaveError.handler(e)); }
}
export const onSaveError = { handler: () => {} };
export function flushOnLeave() {  // call once at startup
  addEventListener("pagehide", flushProject);
  addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushProject(); });
}
