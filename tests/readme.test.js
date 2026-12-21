import test from "node:test";
import assert from "node:assert/strict";
import { buildReadme, appUrl } from "../src/readme.js";

test("README names the app URL and how to restore", () => {
  const t = buildReadme({ url: "https://example.github.io/kita-kalender-generator/", repo: "", withPhotos: true, year: 2027, name: "Kita Sonnenschein" });
  assert.match(t, /Kita Kalender Generator/);
  assert.match(t, /https:\/\/example\.github\.io\/kita-kalender-generator\//);
  assert.match(t, /Sicherung/);
  assert.match(t, /Sicherungsdatei öffnen/);
  assert.match(t, /mit Fotos/);
  assert.match(t, /Kita Sonnenschein/);
  assert.match(t, /2027/);
});

test("without a known URL the README says it follows; repo link only when set", () => {
  const t = buildReadme({ url: "", repo: "", withPhotos: false, year: 2027, name: "K" });
  assert.match(t, /folgt/i);
  assert.match(t, /ohne Fotos/);
  assert.doesNotMatch(t, /github\.com/);
  assert.match(buildReadme({ url: "", repo: "https://github.com/x/y", withPhotos: false, year: 2027, name: "K" }), /https:\/\/github\.com\/x\/y/);
});

test("appUrl: configured URL wins, local addresses are not useful, a hosted page is used", () => {
  assert.equal(appUrl("https://fixed.example/app/", { protocol: "http:", hostname: "localhost", origin: "http://localhost:8765", pathname: "/index.html" }), "https://fixed.example/app/");
  assert.equal(appUrl("", { protocol: "http:", hostname: "localhost", origin: "http://localhost:8765", pathname: "/" }), "");
  assert.equal(appUrl("", { protocol: "file:", hostname: "", origin: "null", pathname: "/x/index.html" }), "");
  assert.equal(appUrl("", { protocol: "https:", hostname: "p2kkx.github.io", origin: "https://p2kkx.github.io", pathname: "/kita-kalender-generator/index.html" }), "https://p2kkx.github.io/kita-kalender-generator/");
});
