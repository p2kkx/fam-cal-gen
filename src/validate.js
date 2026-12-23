// Validation of a project coming from a backup file: values end up in HTML and in the renderer, so every field is checked.
const fail = () => { throw new Error("Das ist keine gültige Sicherungsdatei dieses Programms."); };
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const str = (v, max = 300) => typeof v === "string" && v.length <= max;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const num = (v, lo, hi) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const colour = v => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
const iso = v => {
  const m = typeof v === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};
const check = ok => { if (!ok) fail(); };

function holiday(h) {
  check(isObj(h) && str(h.name) && (h.holiday === undefined || typeof h.holiday === "boolean") && (h.off === undefined || typeof h.off === "boolean"));
  const keys = ["fixed", "easter", "nth_weekday", "advent", "date"].filter(k => k in h);
  check(keys.length === 1);
  const [k] = keys, v = h[k];
  if (k === "fixed") check(typeof v === "string" && /^\d{2}-\d{2}$/.test(v));
  if (k === "easter") check(int(v, -400, 400));
  if (k === "nth_weekday") check(Array.isArray(v) && v.length === 3 && int(v[0], 1, 12) && int(v[1], 0, 6) && int(v[2], 1, 5));
  if (k === "advent") check(int(v, 1, 4));
  if (k === "date") check(iso(v));
}

const PATTERNS = ["none", "twigs", "dots", "stripes", "zigzag", "triangles", "honeycomb", "waves", "fans", "diamonds", "terrazzo"];
const FONT_KEYS = ["sans", "serif", "quicksand", "patrick", "pacifico", "greatvibes", "amatic"];
const PAGE = /^(cover|0[1-9]|1[0-2])$/;

function crop(c) {
  check(isObj(c));
  for (const [k, v] of Object.entries(c)) {
    if (k === "note") check(str(v, 1000));
    else if (["disabled", "flip_h", "flip_v"].includes(k)) check(typeof v === "boolean");
    else if (["rotate", "zoom", "offset_x", "offset_y"].includes(k)) check(num(v, -360, 360));
    else fail();
  }
}

function background(b) {
  check(isObj(b) && PATTERNS.includes(b.pattern) && colour(b.base) && colour(b.color) && num(b.opacity, 0, 1) && num(b.scale, 0.25, 4));
  if (b.image !== undefined) check(typeof b.image === "string" && b.image.startsWith("bg_") && (b.image === "bg_all" || PAGE.test(b.image.slice(3))));
  if (b.crop !== undefined) crop(b.crop);
  if (b.frame_color !== undefined) check(colour(b.frame_color));
}

export function validateProject(p) {
  check(isObj(p) && str(p.name) && int(p.year, 1900, 2200) && Array.isArray(p.holidays));
  p.holidays.forEach(holiday);
  background(p.background);
  if (p.month_backgrounds !== undefined) {
    check(isObj(p.month_backgrounds));
    for (const [page, bg] of Object.entries(p.month_backgrounds)) { check(PAGE.test(page)); background(bg); }
  }
  if (p.font_sizes !== undefined) check(isObj(p.font_sizes) && Object.entries(p.font_sizes).every(([k, v]) => ["title", "text"].includes(k) && int(v, 70, 130)));
  if (p.fonts !== undefined) check(isObj(p.fonts) && Object.entries(p.fonts).every(([k, v]) => ["title", "text"].includes(k) && FONT_KEYS.includes(v)));
  if (p.orientation !== undefined) check(p.orientation === "portrait" || p.orientation === "landscape");
  if (p.cal_height !== undefined) check(int(p.cal_height, 65, 105));
  check(isObj(p.slots) && Object.values(p.slots).every(a => Array.isArray(a) && a.length <= 12 && a.every(x => x === null || str(x, 40))));
  check(isObj(p.photos));
  for (const ph of Object.values(p.photos)) {
    check(isObj(ph) && str(ph.name) && str(ph.month, 8) && (ph.width === undefined || int(ph.width, 1, 100000)) && (ph.height === undefined || int(ph.height, 1, 100000)));
    if (ph.crop !== undefined) crop(ph.crop);
  }
  if (p.colors !== undefined) check(isObj(p.colors) && colour(p.colors.accent) && (p.colors.weekday === undefined || colour(p.colors.weekday)));
  if (p.print !== undefined) { check(isObj(p.print)); for (const [k, v] of Object.entries(p.print)) check(["bleed_mm", "binding_mm", "jpeg_quality", "min_dpi"].includes(k) && num(v, 0, 1000)); }
  if (p.photo_frame !== undefined) check(typeof p.photo_frame === "boolean");
  if (p.photo_frame_color !== undefined) check(colour(p.photo_frame_color));
  if (p.layouts !== undefined) {
    check(isObj(p.layouts));
    for (const [page, a] of Object.entries(p.layouts)) {
      check(PAGE.test(page) && Array.isArray(a) && a.length >= 1 && a.length <= 12);
      for (const b of a) check(isObj(b) && num(b.cx, -100, 520) && num(b.cy, -100, 420) && num(b.pw, 10, 400) && (b.ph === undefined || num(b.ph, 5, 500)) && num(b.rot, -45, 45) && (b.portrait === undefined || typeof b.portrait === "boolean") && (b.z === undefined || int(b.z, 0, 11)));
    }
  }
  if (p.state !== undefined) check(typeof p.state === "string" && /^DE-[A-Z]{2}$/.test(p.state));
  if (p.holiday_source !== undefined) check(isObj(p.holiday_source) && int(p.holiday_source.year, 1900, 2200) && /^DE-[A-Z]{2}$/.test(p.holiday_source.state));
}
