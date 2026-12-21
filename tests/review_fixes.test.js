import test from "node:test";
import assert from "node:assert/strict";
import { placements, buildImg, backgroundPlacements } from "../src/photos/sync.js";
import { validateProject } from "../src/validate.js";
import { ruleDate, parseRule } from "../src/rules.js";
import { replacePublicHolidays } from "../src/holidays_api.js";
import { esc } from "../src/dom.js";

const base = () => ({ name: "K", year: 2027, holidays: [], closing_days: [], scenes: { seasons: {}, cover_bg: "#ffffff", cover_uses_scenes: true }, slots: {}, photos: {} });

test("a disabled cover photo is neither written nor listed", () => {
  const p = { slots: { cover: ["a"], "03": ["b", null, null, null] }, photos: { a: { crop: { disabled: true } }, b: {} } };
  assert.deepEqual(placements(p, ["cover", "03"]).map(x => x.id), ["b"]);
  assert.equal(buildImg(p).cover, undefined);
});

test("validateProject rejects markup in dates, bad colours and wrong types", () => {
  assert.doesNotThrow(() => validateProject(base()));
  const bad = fn => { const p = base(); fn(p); assert.throws(() => validateProject(p), /Sicherungsdatei/); };
  bad(p => { p.closing_days = [{ name: "x", from: '"><img src=x onerror=alert(1)>', to: "2027-01-02" }]; });
  bad(p => { p.closing_days = [{ name: "x", date: "2027-13-01" }]; });
  bad(p => { p.scenes.cover_bg = "red\"><b>"; });
  bad(p => { p.scenes.seasons = { winter: { sky: "#123456", clouds: "<b>" } }; });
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

test("backgroundPlacements lists the uploaded season backgrounds", () => {
  const p = { scenes: { seasons: { summer: { image: "bg_summer" }, winter: {}, spring: { image: "bg_spring" } } } };
  assert.deepEqual(backgroundPlacements(p), [{ id: "bg_summer", path: "_bg/summer.jpg" }, { id: "bg_spring", path: "_bg/spring.jpg" }]);
});

test("validateProject accepts a season background id and rejects anything else", () => {
  const p = base(); p.scenes.seasons = { summer: { image: "bg_summer" } };
  assert.doesNotThrow(() => validateProject(p));
  for (const bad of ["../x", "bg_autumn<b>", "photo1", 5]) { const q = base(); q.scenes.seasons = { summer: { image: bad } }; assert.throws(() => validateProject(q), /Sicherungsdatei/); }
});

test("validateProject accepts a background crop and rejects bad ones", () => {
  const p = base(); p.scenes.seasons = { summer: { image: "bg_summer", crop: { rotate: 90, zoom: 2, offset_x: -1, offset_y: 0.5 } } };
  assert.doesNotThrow(() => validateProject(p));
  for (const bad of [{ zoom: "<b>" }, { evil: 1 }, "x", { zoom: 99999 }]) { const q = base(); q.scenes.seasons = { summer: { crop: bad } }; assert.throws(() => validateProject(q), /Sicherungsdatei/); }
});

test("validateProject accepts colours and rejects bad ones", () => {
  const ok = { weekdays: ["#EE8A1E", "#F7D21E", "#7FB36B", "#3B7FC4", "#D1353A", "#8E8E8E", "#8E8E8E"], bubbles: { kita: "#D3D9E3", holiday: "#F5A98A", other: "#B3D0F0" } };
  const p = base(); p.colors = ok; assert.doesNotThrow(() => validateProject(p));
  for (const bad of [{ ...ok, weekdays: ok.weekdays.slice(1) }, { ...ok, bubbles: { ...ok.bubbles, kita: "red" } }, { ...ok, bubbles: { ...ok.bubbles, evil: "#000000" } }, "x"]) { const q = base(); q.colors = bad; assert.throws(() => validateProject(q), /Sicherungsdatei/); }
});
