// IndexedDB persistence: one project per browser (key "project") and the photo blobs (store "photos").
const DB = "cal-gen-web";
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
  });
};

const json = async p => (await fetch(new URL("../" + p, import.meta.url))).json();

export async function defaultProject() {
  const [cal, common, kita, scenes] = await Promise.all(["defaults/calendar.json", "defaults/common_holiday.json", "defaults/kita_holiday.json", "default_scenes.json"].map(json));
  return { name: cal.name, year: new Date().getFullYear() + 1, state: "DE-BW", print: { bleed_mm: 3, binding_mm: 20, jpeg_quality: 88, min_dpi: 150 }, holidays: common.holidays, closing_days: kita.closing_days, img: { images: {} }, scenes, slots: {}, photos: {} };
}

export async function loadProject() {
  const saved = await tx("kv", "readonly", s => s.get("project"));
  if (!saved) return defaultProject();
  if (!Number.isInteger(saved.year)) saved.year = new Date().getFullYear() + 1;  // older versions stored "next"
  return saved;
}
export const putProject = project => tx("kv", "readwrite", s => s.put(project, "project"));
export const putPhoto = (id, blob) => tx("photos", "readwrite", s => s.put(blob, id));
export const getPhoto = id => tx("photos", "readonly", s => s.get(id));
export const deletePhoto = id => tx("photos", "readwrite", s => s.delete(id));
export const allPhotoIds = () => tx("photos", "readonly", s => s.getAllKeys());
export const clearAll = async () => { await tx("kv", "readwrite", s => s.clear()); await tx("photos", "readwrite", s => s.clear()); };

let timer;
export function saveProject(project) {  // debounced 300 ms
  clearTimeout(timer);
  timer = setTimeout(() => putProject(project), 300);
}
