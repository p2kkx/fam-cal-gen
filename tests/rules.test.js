import test from "node:test";
import assert from "node:assert/strict";
import { ruleDate, parseRule, ruleKind, ruleText } from "../src/rules.js";

const iso = d => d.toISOString().slice(0, 10);

test("fixed date", () => assert.equal(iso(ruleDate(2027, { fixed: "12-24" })), "2027-12-24"));
test("easter offsets (Easter 2027 = Mar 28)", () => {
  assert.equal(iso(ruleDate(2027, { easter: 0 })), "2027-03-28");
  assert.equal(iso(ruleDate(2027, { easter: -2 })), "2027-03-26");
  assert.equal(iso(ruleDate(2028, { easter: -52 })), "2028-02-24");
});
test("nth weekday: 2nd Sunday in May 2027", () => assert.equal(iso(ruleDate(2027, { nth_weekday: [5, 6, 2] })), "2027-05-09"));
test("advent 1 and 4 in 2027", () => {
  assert.equal(iso(ruleDate(2027, { advent: 1 })), "2027-11-28");
  assert.equal(iso(ruleDate(2027, { advent: 4 })), "2027-12-19");
});
test("parseRule accepts valid input and rejects invalid", () => {
  assert.deepEqual(parseRule("fixed", "5-1"), { fixed: "05-01" });
  assert.deepEqual(parseRule("easter", "-2"), { easter: -2 });
  assert.deepEqual(parseRule("nth_weekday", "5, 6, 2"), { nth_weekday: [5, 6, 2] });
  assert.deepEqual(parseRule("advent", "3"), { advent: 3 });
  for (const [k, v] of [["fixed", "02-30"], ["fixed", "x"], ["easter", ""], ["nth_weekday", "13,0,1"], ["advent", "5"]]) assert.throws(() => parseRule(k, v), /Ungültig/);
});
test("ruleKind and ruleText round-trip", () => {
  const r = { nth_weekday: [5, 6, 2] };
  assert.equal(ruleKind(r), "nth_weekday");
  assert.deepEqual(parseRule("nth_weekday", ruleText(r)), r);
});
