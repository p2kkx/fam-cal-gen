// Maps the project (photos, slots, crops) onto what render_core.py expects: img.json content and files below img/.
import { getPhoto } from "../store.js";
import { area, autoLayout } from "./layout.js";

export const MONTH_DIRS = ["01_januar", "02_februar", "03_maerz", "04_april", "05_mai", "06_juni", "07_juli", "08_august", "09_september", "10_oktober", "11_november", "12_dezember"];
export const MAX_PHOTOS = 12;

/** Printed width (mm) of the photos of a page, for the resolution warning. */
export function photoWidthMm(project, page) {
  if (page === "cover") return area(project).w + 6;
  const n = Math.max(1, Math.min(MAX_PHOTOS, enabledCount(project, page)));
  return autoLayout(n, project.photo_frame === true, area(project))[0].pw;
}

const cropOf = photo => {
  const c = photo.crop || {};
  return { rotate: c.rotate || 0, zoom: c.zoom || 1, offset_x: c.offset_x || 0, offset_y: c.offset_y || 0, ...(c.disabled ? { disabled: true } : {}) };
};

/** [{page, path, id}] for the given pages ("cover" or "01".."12"), in slot order. */
export function placements(project, pages) {
  const out = [];
  for (const page of pages) {
    const ids = project.slots[page] || [];
    ids.forEach((id, i) => {
      if (!id || !project.photos[id]) return;
      if (page === "cover" && project.photos[id].crop?.disabled) return;  // left out: the background is shown instead
      out.push(page === "cover" ? { page, id, path: `cover/${id}.jpg` } : { page, id, path: `${MONTH_DIRS[Number(page) - 1]}/${String(i + 1).padStart(2, "0")}_${id}.jpg` });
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
  for (const p of placements(project, Object.keys(project.slots))) {
    const crop = cropOf(project.photos[p.id]);
    if (p.page === "cover") { if (!crop.disabled) img.cover = { image: p.path, ...crop }; }
    else img.images[p.path] = crop;
  }
  return img;
}

export async function photoFiles(project, pages) {
  return Promise.all([...placements(project, pages), ...backgroundPlacements(project, pages)].map(async p => ({ path: p.path, bytes: new Uint8Array(await (await getPhoto(p.id)).arrayBuffer()) })));
}

/** Number of enabled photos in a month (the calendar shows up to 12). */
export const enabledCount = (project, page) => (project.slots[page] || []).filter(id => id && project.photos[id] && !project.photos[id].crop?.disabled).length;
