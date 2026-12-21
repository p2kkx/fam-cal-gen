import json
import os
import subprocess
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG_ROOT = os.path.join(ROOT, "tests", "fixtures", "img")


def default_project(year=2027):
    def load(name):
        with open(os.path.join(ROOT, "defaults", name), encoding="utf-8") as f:
            return json.load(f)
    return {"name": "Unsere Kita", "year": year, "holidays": load("common_holiday.json")["holidays"],
            "closing_days": load("kita_holiday.json")["closing_days"], "img": {"images": {}}}


def write_tmp(data, suffix=".pdf"):
    f = tempfile.NamedTemporaryFile(suffix=suffix, delete=False)
    f.write(data)
    f.close()
    return f.name


def pdfinfo(path, *args):
    return subprocess.run(["pdfinfo", *args, path], capture_output=True, text=True, check=True).stdout
