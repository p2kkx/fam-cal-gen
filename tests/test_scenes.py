import copy
import json
import os
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tests.helpers import IMG_ROOT, ROOT, default_project, write_tmp  # noqa: E402
import render_core  # noqa: E402

ALL = ["cover"] + [f"{m:02d}" for m in range(1, 13)]


def scenes():
    with open(os.path.join(ROOT, "default_scenes.json"), encoding="utf-8") as f:
        return json.load(f)


def raster(pdf_path, page):
    out = tempfile.mktemp()
    subprocess.run(["pdftoppm", "-r", "30", "-f", str(page), "-l", str(page), pdf_path, out], check=True)
    d = os.path.dirname(out)
    name = [n for n in os.listdir(d) if n.startswith(os.path.basename(out))][0]
    with open(os.path.join(d, name), "rb") as f:
        data = f.read()
    os.remove(os.path.join(d, name))
    return data


def render(project, pages):
    return write_tmp(render_core.render_pdf(project, pages, IMG_ROOT))


class Scenes(unittest.TestCase):
    def test_default_scenes_reproduce_reference(self):
        project = default_project()
        project["scenes"] = scenes()
        pdf = render(project, ALL)
        ref = os.path.join(ROOT, "tests", "reference_2027.pdf")
        for page in range(1, 14):
            self.assertEqual(raster(pdf, page), raster(ref, page), f"page {page} differs")

    def test_reference_covers_scene_pages_without_photos(self):
        # the month page scene is only visible when photos are missing: compare that case against itself
        project = default_project()
        project["scenes"] = scenes()
        a = render(project, ["cover", "07"])
        project["scenes"]["seasons"]["summer"]["sky"] = "#FF0000"
        b = render(project, ["cover", "07"])
        self.assertNotEqual(raster(a, 2), raster(b, 2))

    def test_seed_changes_scene(self):
        project = default_project()
        project["scenes"] = scenes()
        a = write_tmp(render_core.render_pdf(project, ["cover"], "/nonexistent"))
        project["scenes"] = copy.deepcopy(project["scenes"])
        project["scenes"]["seasons"]["spring"]["seed"] = 12345
        b = write_tmp(render_core.render_pdf(project, ["cover"], "/nonexistent"))
        self.assertNotEqual(raster(a, 1), raster(b, 1))

    def test_cover_without_scenes_uses_plain_background(self):
        project = default_project()
        project["scenes"] = scenes()
        with_scenes = write_tmp(render_core.render_pdf(project, ["cover"], "/nonexistent"))
        project["scenes"]["cover_uses_scenes"] = False
        plain = write_tmp(render_core.render_pdf(project, ["cover"], "/nonexistent"))
        self.assertNotEqual(raster(with_scenes, 1), raster(plain, 1))


if __name__ == "__main__":
    unittest.main()
