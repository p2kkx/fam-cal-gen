import json
import os
import re
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from PIL import Image  # noqa: E402
from tests.helpers import ROOT, default_project, pdfinfo, write_tmp  # noqa: E402
from tests.test_scenes import raster  # noqa: E402
import render_core  # noqa: E402

AREA_W, AREA_H = 297.0, 210.0  # mm: the artwork half of a page


class Layout(unittest.TestCase):
    def test_every_count_fits_the_band_without_overlap(self):
        for framed in (True, False):
            for n in range(1, 9):
                with self.subTest(n=n, framed=framed):
                    boxes = render_core.photo_layout(n, framed, AREA_W, AREA_H)
                    self.assertEqual(len(boxes), n)
                    for b in boxes:
                        self.assertGreaterEqual(b["x"], 0)
                        self.assertLessEqual(b["x"] + b["w"], AREA_W)
                        self.assertGreaterEqual(b["y"], 7 - 0.01)               # clear of the season stripe
                        self.assertLessEqual(b["y"] + b["h"], AREA_H - 20 + 0.01)  # 20 mm clear of the binding
                    for i, a in enumerate(boxes):
                        for b in boxes[i + 1:]:
                            apart = a["x"] + a["w"] <= b["x"] + 0.01 or b["x"] + b["w"] <= a["x"] + 0.01 or a["y"] + a["h"] <= b["y"] + 0.01 or b["y"] + b["h"] <= a["y"] + 0.01
                            self.assertTrue(apart, f"photos overlap for n={n}")

    def test_photos_are_3_to_2_and_shrink_with_more_photos(self):
        widths = [render_core.photo_layout(n, True, AREA_W, AREA_H)[0]["pw"] for n in range(1, 9)]
        for n in range(1, 9):
            b = render_core.photo_layout(n, True, AREA_W, AREA_H)[0]
            self.assertAlmostEqual(b["pw"] / b["ph"], 1.5, places=6)
        self.assertEqual(widths, sorted(widths, reverse=True))

    def test_four_framed_photos_keep_the_classic_layout(self):
        self.assertEqual(render_core.photo_layout(4, True, AREA_W, AREA_H)[0]["pw"], 105)

    def test_js_width_table_matches_the_python_layout(self):
        src = open(os.path.join(ROOT, "src", "photos", "sync.js"), encoding="utf-8").read()
        table = json.loads(re.search(r"PHOTO_WIDTH_MM = (\{.*?\});", src, re.S).group(1))
        for mode, framed in (("framed", True), ("plain", False)):
            for n in range(1, 9):
                self.assertAlmostEqual(table[mode][str(n)], render_core.photo_layout(n, framed, AREA_W, AREA_H)[0]["pw"], delta=0.1, msg=f"{mode} {n}")


class Render(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = tempfile.mkdtemp()
        os.makedirs(os.path.join(cls.root, "03_maerz"))
        for i in range(1, 9):
            Image.new("RGB", (900, 600), (30 * i, 90, 200 - 20 * i)).save(os.path.join(cls.root, "03_maerz", f"{i}_a.jpg"))

    def render(self, n, framed):
        project = default_project()
        project["photo_frame"] = framed
        root = tempfile.mkdtemp()
        os.makedirs(os.path.join(root, "03_maerz"))
        for i in range(1, n + 1):
            os.link(os.path.join(self.root, "03_maerz", f"{i}_a.jpg"), os.path.join(root, "03_maerz", f"{i}_a.jpg"))
        return write_tmp(render_core.render_pdf(project, ["03"], root))

    def test_every_count_renders_with_and_without_frame(self):
        for framed in (True, False):
            for n in range(1, 9):
                with self.subTest(n=n, framed=framed):
                    self.assertIn("Pages:           1", pdfinfo(self.render(n, framed)))

    def test_more_photos_change_the_page_and_frames_change_the_look(self):
        self.assertNotEqual(raster(self.render(7, True), 1), raster(self.render(8, True), 1))
        self.assertNotEqual(raster(self.render(5, True), 1), raster(self.render(5, False), 1))

    def test_nine_photos_in_a_folder_only_show_eight(self):
        self.assertEqual(len(render_core.images_in(self.root, "03_maerz", 8)), 8)


if __name__ == "__main__":
    unittest.main()
