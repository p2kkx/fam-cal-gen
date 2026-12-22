import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { autoLayout, area } from "../src/photos/layout.js";

const py = `
import json, render_core as r
print(json.dumps({f"{n}{m}{w}": [{"cx": b["x"] + b["w"] / 2, "cy": b["y"] + b["h"] / 2, "pw": b["pw"], "rot": b["rot"]} for b in r.photo_layout(n, m == "f", w, h)] for n in range(1, 13) for m in "fp" for w, h in ((297, 315), (420, 192))}))`;

test("the JS automatic layout equals render_core.photo_layout for 1..12 photos, framed and plain, both formats", () => {
  const ref = JSON.parse(execFileSync("python3", ["-c", py], { cwd: new URL("..", import.meta.url).pathname }));
  for (const orientation of ["portrait", "landscape"]) for (let n = 1; n <= 12; n++) for (const m of ["f", "p"]) {
    const a = area({ orientation }), got = autoLayout(n, m === "f", a), key = `${n}${m}${a.w}`, want = ref[key];
    assert.equal(got.length, want.length);
    got.forEach((g, i) => { for (const k of ["cx", "cy", "pw", "rot"]) assert.ok(Math.abs(g[k] - want[i][k]) < 1e-6, `${key} #${i} ${k}: ${g[k]} vs ${want[i][k]}`); });
  }
});
