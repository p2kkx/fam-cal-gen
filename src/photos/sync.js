// Maps the project (photos, slots, crops) onto what render_core.py expects: img.json content and files below img/.
import { getPhoto } from "../store.js";
import { area, autoLayout } from "./layout.js";

export const MONTH_DIRS = ["01_januar", "02_februar", "03_maerz", "04_april", "05_mai", "06_juni", "07_juli", "08_august", "09_september", "10_oktober", "11_november", "12_dezember"];
export const MAX_PHOTOS = 12;

/** Printed width (mm) of the photos of a page, for the resolution warning. */
export function photoWidthMm(project, page) {
  const n = Math.max(1, Math.min(MAX_PHOTOS, enabledCount(project, page)));
  return autoLayout(n, project.photo_frame === true, area(project))[0].pw;
}

const cropOf = photo => {
  const c = photo.crop || {};
  return { rotate: c.rotate || 0, zoom: c.zoom || 1, offset_x: c.offset_x || 0, offset_y: c.offset_y || 0,
    ...(c.flip_h ? { flip_h: true } : {}), ...(c.flip_v ? { flip_v: true } : {}), ...(c.disabled ? { disabled: true } : {}) };
};

/** [{page, path, id}] for the given pages ("cover" or "01".."12"), in slot order. */
export function placements(project, pages) {
  const out = [];
  for (const page of pages) {
    const ids = project.slots[page] || [];
    ids.forEach((id, i) => {
      if (!id || !project.photos[id] || project.photos[id].crop?.disabled) return;  // disabled: left out
      const nn = String(i + 1).padStart(2, "0");  // the renderer sorts by name
      out.push(page === "cover" ? { page, id, path: `cover/${nn}_${id}.jpg` } : { page, id, path: `${MONTH_DIRS[Number(page) - 1]}/${nn}_${id}.jpg` });
    });
  }
  return out;
}

/** Uploaded backgrounds of the given pages: [{id, path}], id = key in the photo store, path below img/ for the renderer. */
export function backgroundPlacements(project, pages) {
  const ids = pages.map(p => (project.month_backgrounds?.[p] || project.background).image).filter(Boolean);
  return [...new Set(ids)].map(id => ({ id, path: `_bg/${id.slice(3)}.jpg` }));
}

/** img.json content for all placed photos. */
export function buildImg(project) {
  const img = { images: {} };
  for (const p of placements(project, Object.keys(project.slots))) img.images[p.path] = cropOf(project.photos[p.id]);
  return img;
}

/** Pictures the renderer needs for these pages; `bare`: only the backgrounds, the editor draws the photos. */
export async function photoFiles(project, pages, bare = false) {
  return Promise.all([...placements(project, bare ? [] : pages), ...backgroundPlacements(project, pages)].map(async p => ({ path: p.path, bytes: new Uint8Array(await (await getPhoto(p.id)).arrayBuffer()) })));
}

/** Number of enabled photos in a month (the calendar shows up to 12). */
export const enabledCount = (project, page) => (project.slots[page] || []).filter(id => id && project.photos[id] && !project.photos[id].crop?.disabled).length;
