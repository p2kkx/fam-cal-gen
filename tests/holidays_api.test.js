import test from "node:test";
import assert from "node:assert/strict";
import { normalize, fetchHolidays, STATES, replacePublicHolidays } from "../src/holidays_api.js";
import { parseRule, ruleDate } from "../src/rules.js";

const sample = [
  { startDate: "2027-01-06", endDate: "2027-01-06", type: "Public", name: [{ language: "EN", text: "Epiphany" }, { language: "DE", text: "Heilige Drei Könige" }], nationwide: false },
  { startDate: "2027-01-01", endDate: "2027-01-01", type: "Public", name: [{ language: "DE", text: "Neujahr" }], nationwide: true },
];

test("normalize sorts by date and prefers the German name", () => {
  assert.deepEqual(normalize(sample), [
    { name: "Neujahr", holiday: true, date: "2027-01-01" },
    { name: "Heilige Drei Könige", holiday: true, date: "2027-01-06" },
  ]);
});

test("fetchHolidays asks for the right state and year and rejects bad answers", async () => {
  let url;
  const ok = async u => { url = u; return { ok: true, json: async () => sample }; };
  const list = await fetchHolidays(2027, "DE-BW", ok);
  assert.equal(list.length, 2);
  assert.match(url, /countryIsoCode=DE/); assert.match(url, /subdivisionCode=DE-BW/);
  assert.match(url, /validFrom=2027-01-01/); assert.match(url, /validTo=2027-12-31/);
  await assert.rejects(fetchHolidays(2027, "DE-BW", async () => ({ ok: false, status: 500 })), /500/);
  await assert.rejects(fetchHolidays(2027, "XX", ok), /Bundesland/i);
  await assert.rejects(fetchHolidays(2027, "DE-BW", async () => ({ ok: true, json: async () => [] })), /keine Feiertage/i);
});

test("all 16 states are listed", () => { assert.equal(STATES.length, 16); assert.ok(STATES.some(s => s.code === "DE-BW" && s.name === "Baden-Württemberg")); });

test("replacePublicHolidays keeps notable days, replaces public ones and keeps unchecked flags out", () => {
  const old = [{ name: "Karfreitag", holiday: true, easter: -2 }, { name: "Rosenmontag", holiday: false, easter: -48 }];
  const out = replacePublicHolidays(old, [{ name: "Neujahr", holiday: true, date: "2027-01-01" }]);
  assert.deepEqual(out.map(h => h.name), ["Neujahr", "Rosenmontag"]);
});

test("a dated rule resolves to that date and is validated", () => {
  assert.equal(ruleDate(2027, { date: "2027-05-27" }).toISOString().slice(0, 10), "2027-05-27");
  assert.deepEqual(parseRule("date", "2027-05-27"), { date: "2027-05-27" });
  assert.throws(() => parseRule("date", "2027-02-30"), /Invalid|Ungültig/);
});
