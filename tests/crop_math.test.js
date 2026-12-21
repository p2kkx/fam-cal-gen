import test from "node:test";
import assert from "node:assert/strict";
import { cropBox, rotatedSize, cropDpi } from "../src/photos/crop_math.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test("3:2 image in a 3:2 frame at zoom 1 is the full image", () => {
  const b = cropBox(3000, 2000, 1.5);
  near(b.left, 0); near(b.top, 0); near(b.right, 3000); near(b.bottom, 2000);
});
test("wider image: full height, centred; offset -1 / 1 moves to the edges", () => {
  const c = cropBox(4000, 2000, 1.5);
  near(c.right - c.left, 3000); near(c.left, 500);
  near(cropBox(4000, 2000, 1.5, 1, -1).left, 0);
  near(cropBox(4000, 2000, 1.5, 1, 1).right, 4000);
});
test("zoom 2 halves the visible area width", () => near(cropBox(3000, 2000, 1.5, 2).right - cropBox(3000, 2000, 1.5, 2).left, 1500));
test("rotating by 90 swaps width and height; 45 degrees grows both", () => {
  assert.deepEqual(rotatedSize(3000, 2000, 90).map(Math.round), [2000, 3000]);
  const [w, h] = rotatedSize(3000, 2000, 45);
  near(w, (3000 + 2000) * Math.SQRT1_2); near(h, w);
  const b = cropBox(3000, 2000, 1.5, 1, 0, 0, 90);  // portrait source in a landscape frame: full width of 2000
  near(b.right - b.left, 2000);
});
test("dpi of a crop printed 105 mm wide", () => near(cropDpi({ left: 0, right: 1050 }, 105), 254));
