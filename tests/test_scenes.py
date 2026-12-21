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


    def test_uploaded_background_replaces_the_drawn_scene(self):
        from PIL import Image
        root = tempfile.mkdtemp()
        os.makedirs(os.path.join(root, "_bg"))
        Image.new("RGB", (900, 600), (255, 0, 0)).save(os.path.join(root, "_bg", "summer.jpg"))
        project = default_project()
        project["scenes"] = scenes()
        drawn = write_tmp(render_core.render_pdf(project, ["07"], root))
        project["scenes"] = copy.deepcopy(project["scenes"])
        project["scenes"]["seasons"]["summer"]["image"] = "bg_summer"
        replaced = write_tmp(render_core.render_pdf(project, ["07"], root))
        self.assertNotEqual(raster(drawn, 1), raster(replaced, 1))
        data = raster(replaced, 1)
        w, h = [int(x) for x in data.split(b"\n")[1].split()]
        px = data[-w * h * 3:]
        i = (int(h * 0.25) * w + w // 2) * 3  # inside the top half, where the background is
        self.assertGreater(px[i], 200)  # red
        self.assertLess(px[i + 1], 60)

    def test_background_crop_moves_the_visible_part(self):
        from PIL import Image
        root = tempfile.mkdtemp()
        os.makedirs(os.path.join(root, "_bg"))
        im = Image.new("RGB", (1800, 600), (255, 0, 0))
        im.paste((0, 0, 255), (900, 0, 1800, 600))  # left half red, right half blue
        im.save(os.path.join(root, "_bg", "summer.jpg"))
        project = default_project()
        project["scenes"] = copy.deepcopy(scenes())
        project["scenes"]["seasons"]["summer"]["image"] = "bg_summer"
        out = []
        for off in (-1, 1):
            project["scenes"]["seasons"]["summer"]["crop"] = {"zoom": 2, "offset_x": off, "offset_y": 0, "rotate": 0}
            data = raster(write_tmp(render_core.render_pdf(project, ["07"], root)), 1)
            w, h = [int(x) for x in data.split(b"\n")[1].split()]
            i = (int(h * 0.2) * w + w // 2) * 3
            out.append(tuple(data[-w * h * 3:][i:i + 3]))
        self.assertGreater(out[0][0], 200)  # left edge shown: red
        self.assertGreater(out[1][2], 200)  # right edge shown: blue

    def test_missing_background_file_falls_back_to_the_drawn_scene(self):
        project = default_project()
        project["scenes"] = scenes()
        project["scenes"]["seasons"]["summer"]["image"] = "bg_summer"
        a = write_tmp(render_core.render_pdf(project, ["07"], "/nonexistent"))
        project["scenes"]["seasons"]["summer"].pop("image")
        b = write_tmp(render_core.render_pdf(project, ["07"], "/nonexistent"))
        self.assertEqual(raster(a, 1), raster(b, 1))


if __name__ == "__main__":
    unittest.main()
