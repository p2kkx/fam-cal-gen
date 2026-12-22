// Automatic photo arrangement: JS mirror of render_core.photo_layout (tests/layout_parity.test.js keeps them equal).
// Photos are {cx, cy, pw, rot}: centre of the frame in mm from the bottom left of the artwork area, photo width, tilt in degrees.
/** Height (mm) of the calendar part at the bottom of a page. */
export const calHeight = p => p.cal_height ?? 105;
/** Artwork area (mm) of a page: everything above the calendar part. */
export const area = p => (p.orientation === "landscape" ? { w: 420, h: 297 - calHeight(p) } : { w: 297, h: 420 - calHeight(p) });
export const backgroundAspect = p => (area(p).w + 6) / (area(p).h + 3);  // backgrounds run into the bleed
export const FRAME = { framed: { side: 4, top: 5.5, bot: 10 }, plain: { side: 0, top: 0, bot: 0 } };
const GAP = 6;
const TILT = [2.0, -2.5, -1.5, 2.5, 1.5, -2.0, 2.0, -1.5, 1.5, -2.5, 2.5, -2.0];

export function autoLayout(n, framed, { w, h }) {
  const bandX = 12, bandW = w - 24, bandY = 12, bandH = h - 32;
  let best;
  for (let rows = 1; rows <= n; rows++) {
    const cols = Math.ceil(n / rows), k = cols <= 3 ? 1 : 0.7;
    const f = framed ? { side: 4 * k, top: 5.5 * k, bot: 10 * k } : FRAME.plain;
    const pw = Math.min((bandW - (cols - 1) * GAP) / cols - 2 * f.side, ((bandH - (rows - 1) * GAP) / rows - f.top - f.bot) * 1.5);
    if (!best || pw > best.pw) best = { pw, rows, ...f };
  }
  const { pw, rows, side, top, bot } = best, fw = pw + 2 * side, fh = pw / 1.5 + top + bot;
  const yTop = bandY + bandH - (bandH - (rows * fh + (rows - 1) * GAP)) / 2;
  const out = [];
  for (let r = 0; r < rows; r++) {
    const count = Math.floor(n / rows) + (r < n % rows ? 1 : 0), x0 = bandX + (bandW - (count * fw + (count - 1) * GAP)) / 2;
    for (let j = 0; j < count; j++) out.push({ cx: x0 + j * (fw + GAP) + fw / 2, cy: yTop - fh - r * (fh + GAP) + fh / 2, pw, rot: framed ? TILT[out.length] : 0 });
  }
  return out;
}

/** Photo height (mm) of a layout item: its own (template cell), else 3:2 or 2:3. */
export const photoHeight = (pw, portrait, ph) => ph ?? (portrait ? pw * 1.5 : pw / 1.5);

/** Frame size (mm) of one photo. */
export function frameSize(pw, framed, portrait = false, ph) {
  const f = framed ? FRAME.framed : FRAME.plain;
  return { w: pw + 2 * f.side, h: photoHeight(pw, portrait, ph) + f.top + f.bot, ...f };
}

/** Photo ids shown on a page ("cover" or a month), in print order (empty slots are skipped, like the renderer does). */
export const shownIds = (p, page) => (p.slots[page] || []).filter(id => id && p.photos[id] && !p.photos[id].crop?.disabled).slice(0, 12);

/** The hand-placed layout item of a photo, or null while the month is arranged automatically. */
export function layoutItem(p, page, id) {
  const ids = shownIds(p, page), lay = p.layouts?.[page];
  return lay && lay.length === ids.length ? lay[ids.indexOf(id)] || null : null;
}

/** Crop aspect (width / height) of a photo on its page. */
export function photoAspect(p, page, id) {
  const item = layoutItem(p, page, id);
  return item ? item.pw / photoHeight(item.pw, item.portrait, item.ph) : 3 / 2;
}

/** After placing a photo, extend a stored custom layout by one item instead of losing it to "Automatisch",
 * when exactly one more photo is now shown than the layout covers. The rest keep their spot; the new photo
 * lands wherever the automatic arrangement puts the last one (free to drag from there, like any added item). */
export function growLayout(p, page) {
  const lay = p.layouts?.[page], n = shownIds(p, page).length;
  if (lay && lay.length === n - 1) p.layouts[page] = [...lay, autoLayout(n, p.photo_frame === true, area(p))[n - 1]];
}

/** Photo frame colour of a page: part of its background, like in render_core.draw_photos. */
export const frameColor = (p, page) => (p.month_backgrounds?.[page] || p.background).frame_color || "#ffffff";
