import os
import re
import subprocess
import sys
import unittest
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tests.helpers import IMG_ROOT, default_project, pdfinfo, raster, write_tmp  # noqa: E402
import render_core  # noqa: E402

ALL = ["cover"] + [f"{m:02d}" for m in range(1, 13)]


def page_of(project, page="07", root=IMG_ROOT):
    return raster(write_tmp(render_core.render_pdf(project, [page], root)), 1)


def pixel(data, fx, fy):
    w, h = [int(x) for x in data.split(b"\n")[1].split()]
    i = (int(h * fy) * w + int(w * fx)) * 3
    return tuple(data[-w * h * 3:][i:i + 3])


class RenderCore(unittest.TestCase):
    def test_portrait_page_boxes(self):
        pdf = render_core.render_pdf(default_project(), ["cover", "03"], IMG_ROOT)
        info = pdfinfo(write_tmp(pdf), "-box")
        self.assertIn("Pages:           2", info)
        self.assertIn("858.898 x 1207.56", info)  # (297 + 6) x (420 + 6) mm in points
        self.assertRegex(info, r"TrimBox:\s+8\.50\s+8\.50\s+850\.39\s+1199\.06")  # 3 mm bleed on a 297 x 420 mm page

    def test_landscape_swaps_the_page(self):
        info = pdfinfo(write_tmp(render_core.render_pdf({**default_project(), "orientation": "landscape"}, ["cover", "03"], IMG_ROOT)), "-box")
        self.assertIn("1207.56 x 858.898", info)

    def test_whole_year_renders_in_both_formats(self):
        for orientation in ("portrait", "landscape"):
            pdf = render_core.render_pdf({**default_project(2028), "orientation": orientation}, ALL, IMG_ROOT)
            self.assertIn("Pages:           13", pdfinfo(write_tmp(pdf)))

    def test_missing_photos_still_render(self):
        pdf = render_core.render_pdf(default_project(), ["05"], "/nonexistent")
        self.assertIn("Pages:           1", pdfinfo(write_tmp(pdf)))


class CalendarHeight(unittest.TestCase):
    def test_all_notes_fit_below_the_weeks_in_a_small_calendar(self):
        busy = [{"name": f"Geburtstag von Person Nummer{d}", "date": f"2027-05-{d:02d}", "holiday": False} for d in range(1, 32)]
        busy.append({"name": "Sehr " + "langer " * 60 + "Termin", "date": "2027-05-31", "holiday": False})
        for orientation in ("portrait", "landscape"):
            for height in (65, 80, 105):
                for holidays in (default_project()["holidays"], busy):
                    project = {**default_project(), "holidays": holidays, "orientation": orientation, "cal_height": height, "font_sizes": {"title": 130, "text": 130 if height == 65 else 100}}
                    pdf = write_tmp(render_core.render_pdf(project, ["05"], "/nonexistent"))  # May 2027 spans six weeks
                    html = subprocess.run(["pdftotext", "-bbox", pdf, "-"], capture_output=True, text=True, check=True).stdout
                    page_w, page_h = map(float, re.search(r'<page width="([\d.]+)" height="([\d.]+)"', html).groups())
                    words = [(*map(float, m[:4]), m[4]) for m in re.findall(r'xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([^<]*)<', html)]
                    weeks_end = max(w[3] for w in words if w[4] == "KW")
                    notes = [w for w in words if w[1] > weeks_end - 3]
                    case = (orientation, height, len(holidays))
                    text = " ".join(w[4] for w in notes)
                    if holidays is busy:
                        for d in range(1, 32):
                            self.assertRegex(text, rf"Nummer{d}\b", case)
                        self.assertEqual(text.count("langer"), 60, case)
                    else:
                        self.assertIn("Pfingstmontag", text, case)
                    edge = 8.5 + 3 * render_core.MM  # bleed plus 3 mm
                    self.assertLess(max(w[3] for w in notes), page_h - edge, case)
                    self.assertLess(max(w[2] for w in notes), page_w - edge, case)


class Backgrounds(unittest.TestCase):
    def test_every_pattern_looks_different(self):
        looks = {page_of({**default_project(), "background": {"pattern": name}}, root="/nonexistent") for name in render_core.PATTERNS}
        self.assertEqual(len(looks), len(render_core.PATTERNS))
        self.assertEqual(len(render_core.PATTERNS), 11)  # ten patterns and plain

    def test_opacity_scale_and_colours_change_the_page(self):
        base = page_of(default_project(), root="/nonexistent")
        for change in ({"opacity": 0.1}, {"scale": 2}, {"color": "#0000FF"}, {"base": "#00FF00"}):
            self.assertNotEqual(base, page_of({**default_project(), "background": change}, root="/nonexistent"), change)

    def test_a_page_can_have_its_own_background(self):
        project = {**default_project(), "month_backgrounds": {"07": {"pattern": "none", "base": "#FF0000"}}}
        self.assertEqual(pixel(page_of(project), 0.5, 0.2), (255, 0, 0))
        self.assertNotEqual(pixel(page_of(project, "08"), 0.5, 0.2), (255, 0, 0))

    def test_uploaded_picture_replaces_the_pattern_with_opacity_and_crop(self):
        import tempfile
        from PIL import Image
        root = tempfile.mkdtemp()
        os.makedirs(os.path.join(root, "_bg"))
        im = Image.new("RGB", (1800, 600), (255, 0, 0))
        im.paste((0, 0, 255), (900, 0, 1800, 600))  # left half red, right half blue
        im.save(os.path.join(root, "_bg", "all.jpg"))
        bg = {"image": "bg_all", "opacity": 1, "base": "#FFFFFF", "crop": {"zoom": 2, "offset_x": -1}}
        self.assertGreater(pixel(page_of({**default_project(), "background": bg}, root=root), 0.5, 0.2)[0], 200)
        bg["crop"]["offset_x"] = 1
        self.assertGreater(pixel(page_of({**default_project(), "background": bg}, root=root), 0.5, 0.2)[2], 200)
        bg["opacity"] = 0.2
        self.assertGreater(pixel(page_of({**default_project(), "background": bg}, root=root), 0.5, 0.2)[0], 150)  # mostly the white base


class PrintSettings(unittest.TestCase):
    def render(self, **printing):
        project = default_project()
        project["print"] = printing
        return render_core.render_pdf(project, ["03"], IMG_ROOT)

    def test_bleed_changes_page_size(self):
        self.assertIn("870.236 x 1218.9", pdfinfo(write_tmp(self.render(bleed_mm=5))))  # (297 + 10) x (420 + 10) mm

    def test_binding_clearance_moves_the_photos(self):
        self.assertNotEqual(raster(write_tmp(self.render()), 1), raster(write_tmp(self.render(binding_mm=35)), 1))

    def test_jpeg_quality_changes_size(self):
        self.assertLess(len(self.render(jpeg_quality=30)), len(self.render(jpeg_quality=95)))

    def test_settings_do_not_leak_into_the_next_render(self):
        self.render(bleed_mm=9)
        self.assertIn("858.898 x 1207.56", pdfinfo(write_tmp(render_core.render_pdf(default_project(), ["03"], IMG_ROOT))))


class Speed(unittest.TestCase):
    """Rendering time is dominated by image encoding: ASCII85 (pure Python) must be off, previews must use small images."""

    @classmethod
    def setUpClass(cls):
        import tempfile
        from PIL import Image
        cls.root = tempfile.mkdtemp()
        os.makedirs(os.path.join(cls.root, "03_maerz"))
        for i in range(1, 5):
            Image.effect_noise((2400, 1600), 60).convert("RGB").save(os.path.join(cls.root, "03_maerz", f"{i}_a.jpg"), quality=90)

    def test_images_are_not_ascii85_encoded(self):
        pdf = render_core.render_pdf(default_project(), ["03"], self.root)
        self.assertNotIn(b"ASCII85Decode", pdf)

    def test_preview_uses_smaller_images_than_the_final_render(self):
        full = render_core.render_pdf(default_project(), ["03"], self.root)
        preview = render_core.render_pdf(default_project(), ["03"], self.root, preview=True)
        self.assertIn("Pages:           1", pdfinfo(write_tmp(preview)))
        self.assertLess(len(preview), len(full) / 2)

    def test_preview_flag_does_not_leak_into_the_next_render(self):
        a = render_core.render_pdf(default_project(), ["03"], self.root)
        render_core.render_pdf(default_project(), ["03"], self.root, preview=True)
        self.assertEqual(len(render_core.render_pdf(default_project(), ["03"], self.root)), len(a))


class Colors(unittest.TestCase):
    def test_sunday_colour_changes_the_page_and_does_not_leak(self):
        base = page_of(default_project(), "03")
        self.assertNotEqual(base, page_of({**default_project(), "colors": {"accent": "#00FF00"}}, "03"))
        self.assertEqual(base, page_of(default_project(), "03"))


    def test_weekday_colour(self):
        base = page_of(default_project(), "03")
        self.assertNotEqual(base, page_of({**default_project(), "colors": {"accent": "#C0703A", "weekday": "#0000FF"}}, "03"))
        self.assertEqual(base, page_of({**default_project(), "colors": {"accent": "#C0703A"}}, "03"))


class PhotoLook(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import tempfile
        from PIL import Image
        cls.root = tempfile.mkdtemp()
        im = Image.new("RGB", (900, 600), (255, 0, 0))
        im.paste((0, 0, 255), (450, 0, 900, 600))  # left half red, right half blue
        for folder in ("cover", "03_maerz"):
            os.makedirs(os.path.join(cls.root, folder))
            im.save(os.path.join(cls.root, folder, "01_a.jpg"))

    def test_frame_colour_belongs_to_the_background_of_the_page(self):
        project = {**default_project(), "photo_frame": True}
        for page in ("cover", "03"):
            own = {**project, "month_backgrounds": {page: {"frame_color": "#00FF00"}}}
            self.assertNotEqual(page_of(project, page, self.root), page_of(own, page, self.root))
            self.assertEqual(page_of({**project, "background": {"frame_color": "#FFFFFF"}}, page, self.root), page_of(project, page, self.root))

    def test_mirrored_photo(self):
        project = {**default_project(), "photo_frame": False}
        self.assertGreater(pixel(page_of(project, "03", self.root), 0.2, 0.4)[0], 200)
        project["img"] = {"images": {"03_maerz/01_a.jpg": {"flip_h": True}}}
        self.assertGreater(pixel(page_of(project, "03", self.root), 0.2, 0.4)[2], 200)


class FontsAndTemplates(unittest.TestCase):
    def test_font_sizes_change_the_page_and_do_not_leak(self):
        for page in ("cover", "03"):
            base = page_of(default_project(), page)
            for sizes in ({"title": 130}, {"title": 70}) + (({"text": 130}, {"text": 70}) if page == "03" else ()):
                self.assertNotEqual(base, page_of({**default_project(), "font_sizes": sizes}, page), (page, sizes))
            self.assertEqual(base, page_of({**default_project(), "font_sizes": {"title": 100, "text": 100}}, page))

    def test_every_font_renders_and_looks_different(self):
        looks = {page_of({**default_project(), "fonts": {"title": k, "text": k}}) for k in render_core.FONTS}
        self.assertEqual(len(looks), len(render_core.FONTS))

    def test_template_cells_keep_their_own_shape(self):
        b = render_core.photo_layout(1, False, 297, 315, [{"cx": 100, "cy": 100, "pw": 80, "ph": 120, "rot": 0}])[0]
        self.assertEqual((b["pw"], b["ph"]), (80, 120))


class DateRule(unittest.TestCase):
    def test_feb_29_rule_falls_back_to_feb_28_in_non_leap_years(self):
        rule = [{"name": "Geburtstag", "holiday": False, "fixed": "02-29"}]
        self.assertIn(("Geburtstag", False), render_core.events_for(2027, rule)[date(2027, 2, 28)])
        self.assertIn(("Geburtstag", False), render_core.events_for(2028, rule)[date(2028, 2, 29)])

    def test_switched_off_entry_is_ignored(self):
        self.assertEqual(render_core.events_for(2027, [{"name": "Neujahr", "holiday": True, "fixed": "01-01", "off": True}]), {})

    def test_dated_entry_only_applies_to_its_year(self):
        rule = [{"name": "Fronleichnam", "holiday": True, "date": "2027-05-27"}]
        self.assertIn(("Fronleichnam", True), render_core.events_for(2027, rule)[date(2027, 5, 27)])
        self.assertEqual(render_core.events_for(2028, rule), {})

    def test_footnote_wraps(self):
        from reportlab.pdfgen import canvas
        import io
        c = canvas.Canvas(io.BytesIO())
        lines = render_core.wrap(c, ["25 1. Weihnachtstag"] * 12, "Helvetica", 8, 300)
        self.assertGreater(len(lines), 1)
        self.assertTrue(all(c.stringWidth(l, "Helvetica", 8) <= 300 for l in lines))


if __name__ == "__main__":
    unittest.main()
