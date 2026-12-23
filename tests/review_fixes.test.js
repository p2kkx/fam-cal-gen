import test from "node:test";
import assert from "node:assert/strict";
import { placements, buildImg, backgroundPlacements } from "../src/photos/sync.js";
import { growLayout } from "../src/photos/layout.js";
import { validateProject } from "../src/validate.js";
import { ruleDate, parseRule } from "../src/rules.js";
import { replacePublicHolidays } from "../src/holidays_api.js";
import { esc } from "../src/dom.js";

const bg = () => ({ pattern: "twigs", base: "#ffffff", color: "#000000", opacity: 0.5, scale: 1 });
const base = () => ({ name: "K", year: 2027, holidays: [], background: bg(), slots: {}, photos: {} });

test("growLayout extends a custom layout by one item instead of losing it when a photo is added", () => {
  const p = { orientation: "portrait", photo_frame: false, slots: { "03": ["a", "b"] }, photos: { a: {}, b: {} },
    layouts: { "03": [{ cx: 50, cy: 60, pw: 90, rot: 0, z: 0 }, { cx: 150, cy: 60, pw: 90, rot: 0, z: 1 }] } };
  const before = p.layouts["03"].map(b => ({ ...b }));
  p.slots["03"].push("c"); p.photos.c = {};
  growLayout(p, "03");
  assert.equal(p.layouts["03"].length, 3);
  assert.deepEqual(p.layouts["03"].slice(0, 2), before);  // the existing two keep their spot
  // adding more than one at once, or with no layout yet, is left to "Automatisch"
  const q = { orientation: "portrait", photo_frame: false, slots: { "03": ["a", "b", "c", "d"] }, photos: { a: {}, b: {}, c: {}, d: {} },
    layouts: { "03": [{ cx: 50, cy: 60, pw: 90, rot: 0, z: 0 }, { cx: 150, cy: 60, pw: 90, rot: 0, z: 1 }] } };
  growLayout(q, "03");
  assert.equal(q.layouts["03"].length, 2);
  const r = { orientation: "portrait", photo_frame: false, slots: { "03": ["a"] }, photos: { a: {} } };
  growLayout(r, "03");
  assert.equal(r.layouts, undefined);
});

test("a disabled cover photo is neither written nor listed", () => {
  const p = { slots: { cover: ["a"], "03": ["b", null, null, null] }, photos: { a: { crop: { disabled: true } }, b: {} } };
  assert.deepEqual(placements(p, ["cover", "03"]).map(x => x.id), ["b"]);
  assert.equal(buildImg(p).cover, undefined);
});

test("buildImg forwards flip_h/flip_v, but only when set", () => {
  const p = { slots: { "03": ["a", "b"] }, photos: { a: { crop: { flip_h: true } }, b: {} } };
  assert.equal(buildImg(p).images["03_maerz/01_a.jpg"].flip_h, true);
  assert.equal("flip_v" in buildImg(p).images["03_maerz/01_a.jpg"], false);
  assert.equal("flip_h" in buildImg(p).images["03_maerz/02_b.jpg"], false);
});

test("buildImg treats the cover like a month: several photos, numbered paths, disabled ones left out", () => {
  const p = { slots: { cover: ["a", "b", "c"] }, photos: { a: {}, b: { crop: { disabled: true } }, c: {} } };
  const img = buildImg(p).images;
  assert.ok(img["cover/01_a.jpg"]);
  assert.equal(img["cover/02_b.jpg"], undefined);  // disabled: left out, like a disabled month photo
  assert.ok(img["cover/03_c.jpg"]);
});

test("shownIds and photoAspect no longer special-case the cover page", async () => {
  const { shownIds, photoAspect } = await import("../src/photos/layout.js");
  const p = { slots: { cover: ["a", "b"] }, photos: { a: {}, b: {} } };
  assert.deepEqual(shownIds(p, "cover"), ["a", "b"]);
  assert.equal(photoAspect(p, "cover", "a"), 3 / 2);  // same fallback aspect as a month photo without a custom layout
});

test("validateProject rejects markup in dates, bad colours and wrong types", () => {
  assert.doesNotThrow(() => validateProject(base()));
  const bad = fn => { const p = base(); fn(p); assert.throws(() => validateProject(p), /Sicherungsdatei/); };
  bad(p => { delete p.background; });
  bad(p => { p.background.base = "red\"><b>"; });
  bad(p => { p.background.pattern = "<b>"; });
  bad(p => { p.background.opacity = 7; });
  bad(p => { p.month_backgrounds = { "13": bg() }; });
  bad(p => { p.orientation = "diagonal"; });
  bad(p => { p.font_sizes = { title: 200 }; });
  bad(p => { p.cal_height = 40; });
  bad(p => { p.cal_height = "80"; });
  bad(p => { p.holidays = [{ name: 5 }]; });
  bad(p => { p.print = { bleed_mm: "<b>" }; });
});

test("a yearly 29 February falls on 28 February in non-leap years", () => {
  assert.equal(ruleDate(2027, { fixed: "02-29" }).toISOString().slice(0, 10), "2027-02-28");
  assert.equal(ruleDate(2028, { fixed: "02-29" }).toISOString().slice(0, 10), "2028-02-29");
  assert.deepEqual(parseRule("fixed", "02-29"), { fixed: "02-29" });
});

test("replacePublicHolidays keeps custom entries and off choices, demotes Easter/Whitsun Sunday", () => {
  const old = [
    { name: "Neujahr", holiday: true, fixed: "01-01", off: true },
    { name: "Ostersonntag", holiday: true, easter: 0 },
    { name: "Pfingstsonntag", holiday: true, easter: 49 },
    { name: "Geburtstag", holiday: true, fixed: "03-03", custom: true },
    { name: "Rosenmontag", holiday: false, easter: -48 },
  ];
  const out = replacePublicHolidays(old, [{ name: "Neujahr", holiday: true, date: "2027-01-01" }, { name: "Karfreitag", holiday: true, date: "2027-03-26" }]);
  assert.deepEqual(out.find(h => h.name === "Neujahr"), { name: "Neujahr", holiday: true, date: "2027-01-01", off: true });
  assert.equal(out.find(h => h.name === "Ostersonntag").holiday, false);
  assert.equal(out.find(h => h.name === "Pfingstsonntag").holiday, false);
  assert.ok(out.some(h => h.name === "Geburtstag" && h.custom));
  assert.equal(out.filter(h => h.name === "Neujahr").length, 1);
});

test("esc escapes markup characters", () => assert.equal(esc('<a href="x">&'), "&lt;a href=&quot;x&quot;&gt;&amp;"));

test("backgroundPlacements lists the uploaded backgrounds of the rendered pages once", () => {
  const p = { background: { image: "bg_all" }, month_backgrounds: { "02": { image: "bg_02" }, "03": {} } };
  assert.deepEqual(backgroundPlacements(p, ["01", "02", "03", "04"]), [{ id: "bg_all", path: "_bg/all.jpg" }, { id: "bg_02", path: "_bg/02.jpg" }]);
});

test("validateProject accepts background ids and crops and rejects anything else", () => {
  const p = base(); p.background = { ...bg(), image: "bg_all", crop: { rotate: 90, zoom: 2, offset_x: -1, offset_y: 0.5 } }; p.month_backgrounds = { cover: { ...bg(), image: "bg_cover" } };
  assert.doesNotThrow(() => validateProject(p));
  for (const bad of ["../x", "bg_13", "bg_all<b>", "photo1", 5]) { const q = base(); q.background.image = bad; assert.throws(() => validateProject(q), /Sicherungsdatei/); }
  for (const bad of [{ zoom: "<b>" }, { evil: 1 }, "x", { zoom: 99999 }]) { const q = base(); q.background.crop = bad; assert.throws(() => validateProject(q), /Sicherungsdatei/); }
});

test("validateProject accepts the Sunday colour and rejects bad ones", () => {
  const p = base(); p.colors = { accent: "#C0703A", weekday: "#112233" }; assert.doesNotThrow(() => validateProject(p));
  for (const bad of [{ accent: "red" }, { accent: "#C0703A", weekday: "red" }, "x"]) { const q = base(); q.colors = bad; assert.throws(() => validateProject(q), /Sicherungsdatei/); }
});

test("up to 12 slots per month are mapped to files 01_..12_", () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"];
  const p = { slots: { "03": ids }, photos: Object.fromEntries(ids.map(i => [i, {}])) };
  assert.deepEqual(placements(p, ["03"]).map(x => x.path), ids.map((id, i) => `03_maerz/${String(i + 1).padStart(2, "0")}_${id}.jpg`));
});

test("validateProject: 12 slots and photo_frame are fine, 13 slots or a non-boolean frame are not", () => {
  const ok = base(); ok.slots = { "03": Array(12).fill(null) }; ok.photo_frame = false;
  assert.doesNotThrow(() => validateProject(ok));
  const nine = base(); nine.slots = { "03": Array(13).fill(null) }; assert.throws(() => validateProject(nine), /Sicherungsdatei/);
  const bad = base(); bad.photo_frame = "yes"; assert.throws(() => validateProject(bad), /Sicherungsdatei/);
  const colored = base(); colored.background = { ...bg(), frame_color: "#112233" }; assert.doesNotThrow(() => validateProject(colored));
  const badColor = base(); badColor.background = { ...bg(), frame_color: "red" }; assert.throws(() => validateProject(badColor), /Sicherungsdatei/);
});

test("photoWidthMm follows the number of photos, the frame switch and the format", async () => {
  const { photoWidthMm } = await import("../src/photos/sync.js");
  const mk = (n, extra = {}) => ({ slots: { "03": Array.from({ length: n }, (_, i) => `p${i}`) }, photos: Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, {}])), ...extra });
  assert.equal(photoWidthMm(mk(1), "03"), 273);
  assert.ok(photoWidthMm(mk(8), "03") < photoWidthMm(mk(4), "03"));
  assert.ok(photoWidthMm(mk(4, { photo_frame: true }), "03") < photoWidthMm(mk(4), "03"));
  const cover = { slots: { cover: ["a"] }, photos: { a: {} } };
  assert.equal(photoWidthMm(cover, "cover"), photoWidthMm(mk(1), "03"));  // the cover is arranged like a month
});

test("validateProject: hand-placed layouts", () => {
  const ok = base(); ok.layouts = { "03": [{ cx: 80, cy: 100, pw: 90, rot: 3 }] };
  assert.doesNotThrow(() => validateProject(ok));
  for (const bad of [{ "13": [{ cx: 1, cy: 1, pw: 90, rot: 0 }] }, { "03": [] }, { "03": [{ cx: 1, cy: 1, pw: 5, rot: 0 }] }, { "03": [{ cx: "a", cy: 1, pw: 90, rot: 0 }] }, { "03": [{ cx: 1, cy: 1, pw: 90, rot: 90 }] }]) {
    const p = base(); p.layouts = bad; assert.throws(() => validateProject(p), /Sicherungsdatei/);
  }
});

test("a hand-made cover arrangement survives a backup", () => {
  const p = base(); p.layouts = { cover: [{ cx: 1, cy: 1, pw: 100, rot: 0 }] };
  assert.doesNotThrow(() => validateProject(p));
});
