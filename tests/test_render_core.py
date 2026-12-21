import os
import sys
import unittest
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tests.helpers import IMG_ROOT, default_project, pdfinfo, write_tmp  # noqa: E402
import render_core  # noqa: E402


class RenderCore(unittest.TestCase):
    def test_single_page_matches_cli(self):
        pdf = render_core.render_pdf(default_project(), ["cover", "03"], IMG_ROOT)
        info = pdfinfo(write_tmp(pdf), "-box")
        self.assertIn("Pages:           2", info)
        self.assertIn("858.898 x 1207.56", info)  # (297 + 6) x (420 + 6) mm in points
        self.assertRegex(info, r"TrimBox:\s+8\.50\s+8\.50\s+850\.39\s+1199\.06")  # 3 mm bleed on a 297 x 420 mm page

    def test_leap_year_february_renders_and_rules_resolve(self):
        project = default_project(2028)
        pdf = render_core.render_pdf(project, ["02"], IMG_ROOT)
        self.assertIn("Pages:           1", pdfinfo(write_tmp(pdf)))
        ev = render_core.events_for(2028, project["holidays"], project["closing_days"])
        self.assertIn(("Weiberfastnacht", "other"), ev[date(2028, 2, 24)])  # Easter 2028-04-16 minus 52 days

    def test_closing_range_across_year_boundary(self):
        project = default_project()
        ev26 = render_core.events_for(2026, project["holidays"], project["closing_days"])
        ev27 = render_core.events_for(2027, project["holidays"], project["closing_days"])
        self.assertIn(("Kitaferien", "kita"), ev26[date(2026, 12, 24)])
        self.assertIn(("Kitaferien", "kita"), ev27[date(2027, 1, 6)])

    def test_missing_photos_fall_back_to_scene(self):
        pdf = render_core.render_pdf(default_project(), ["05"], "/nonexistent")
        self.assertIn("Pages:           1", pdfinfo(write_tmp(pdf)))


if __name__ == "__main__":
    unittest.main()
