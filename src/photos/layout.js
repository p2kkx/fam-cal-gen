// Automatic photo arrangement: JS mirror of render_core.photo_layout (tests/layout_parity.test.js keeps them equal).
// Photos are {cx, cy, pw, rot}: centre of the frame in mm from the bottom left of the artwork half (297 x 210), photo width, tilt in degrees.
export const AREA = { w: 297, h: 210 };
export const FRAME = { framed: { side: 4, top: 5.5, bot: 10 }, plain: { side: 0, top: 0, bot: 0 } };
const GAP = 6;
const ROWS = { 1: [1], 2: [2], 3: [2, 1], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [4, 3], 8: [4, 4] };
const TILT = [2.0, -2.5, -1.5, 2.5, 1.5, -2.0, 2.0, -1.5];
const CLASSIC = [[0.27, 0.68, 2.0], [0.73, 0.69, -2.5], [0.27, 0.255, -1.5], [0.73, 0.245, 2.5]];

export function autoLayout(n, framed) {
  if (framed && n === 4) return CLASSIC.map(([fx, fy, rot]) => ({ cx: AREA.w * fx, cy: AREA.h * fy, pw: 105, rot }));
  const rows = ROWS[n], cols = Math.max(...rows), k = cols <= 3 ? 1 : 0.7;
  const { side, top, bot } = framed ? { side: 4 * k, top: 5.5 * k, bot: 10 * k } : FRAME.plain;
  const bandX = 12, bandW = AREA.w - 24, bandY = 7, bandH = AREA.h - 27;
  const pw = Math.min((bandW - (cols - 1) * GAP) / cols - 2 * side, (((bandH - (rows.length - 1) * GAP) / rows.length - top - bot)) * 1.5, 190);
  const fw = pw + 2 * side, fh = pw / 1.5 + top + bot;
  const yTop = bandY + bandH - (bandH - (rows.length * fh + (rows.length - 1) * GAP)) / 2;
  const out = [];
  rows.forEach((count, r) => {
    const x0 = bandX + (bandW - (count * fw + (count - 1) * GAP)) / 2;
    for (let j = 0; j < count; j++) out.push({ cx: x0 + j * (fw + GAP) + fw / 2, cy: yTop - fh - r * (fh + GAP) + fh / 2, pw, rot: framed ? TILT[out.length] : 0 });
  });
  return out;
}

/** Frame size (mm) of one photo of width pw (portrait: 2:3 instead of 3:2). */
export function frameSize(pw, framed, portrait = false) {
  const f = framed ? FRAME.framed : FRAME.plain;
  return { w: pw + 2 * f.side, h: (portrait ? pw * 1.5 : pw / 1.5) + f.top + f.bot, ...f };
}

/** Photo ids shown on a month page, in print order (empty slots are skipped, like the renderer does). */
export const shownIds = (p, page) => (page === "cover" ? [] : (p.slots[page] || []).filter(id => id && p.photos[id] && !p.photos[id].crop?.disabled).slice(0, 8));

/** The hand-placed layout item of a photo, or null while the month is arranged automatically. */
export function layoutItem(p, page, id) {
  const ids = shownIds(p, page), lay = p.layouts?.[page];
  return lay && lay.length === ids.length ? lay[ids.indexOf(id)] || null : null;
}

/** Crop aspect (width / height) of a photo on its page. */
export const photoAspect = (p, page, id) => (page === "cover" ? 303 / 213 : layoutItem(p, page, id)?.portrait ? 2 / 3 : 3 / 2);
