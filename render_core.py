"""Family calendar renderer (adapted from kita-cal-gen): A3 portrait or landscape, photos on a background on top, month grid below.

render_pdf() takes the project data as a dict and returns PDF bytes. It runs in CPython and in Pyodide.
Artwork folders under img_root: cover/, 01_januar ... 12_dezember (first 12 images each, alphabetical)
and _bg/ (uploaded backgrounds: all.jpg, cover.jpg, 01.jpg ...).
"""
import calendar
import io
import math
import os
import random
from datetime import date, timedelta

from PIL import Image, ImageOps
from reportlab import rl_config
from reportlab.lib.colors import HexColor, white
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

rl_config.useA85 = 0  # ASCII85 for image streams is pure Python (very slow, +25 % size); binary streams are valid PDF

MM = 72 / 25.4
BLEED = 3 * MM  # SAXOPRINT Monatskalender: edge-to-edge content runs into this
BINDING = 20 * MM  # SAXOPRINT: keep content this far from the Wire-O binding at the top edge
JPEG_QUALITY = 88  # quality of the photos embedded in the PDF
PHOTO_LAYOUTS = {}  # hand-placed photos per month (set by render_pdf)
PHOTO_FRAME = False  # white frame around the month photos (set by render_pdf)
PREVIEW = False  # fast, low resolution rendering for the editor preview (set by render_pdf)
DEFAULT_PRINT = {"bleed_mm": 3, "binding_mm": 20, "jpeg_quality": 88, "min_dpi": 150}  # min_dpi is only used by the editor
DEFAULT_COLORS = {"accent": "#C0703A"}  # Sundays; optional "weekday": names and numbers of the other days
DEFAULT_BACKGROUND = {"pattern": "twigs", "base": "#F1E2C6", "color": "#D2A35C", "opacity": 0.5, "scale": 1.0}


def set_print(p, orientation="portrait", cal_height=105):
    """Apply page format and print settings (missing keys use DEFAULT_PRINT)."""
    global PAGE_W, PAGE_H, CAL_H, ART_H, BLEED, BINDING, JPEG_QUALITY
    p = {**DEFAULT_PRINT, **(p or {})}
    PAGE_W, PAGE_H = (420 * MM, 297 * MM) if orientation == "landscape" else (297 * MM, 420 * MM)  # trimmed DIN A3
    CAL_H = cal_height * MM  # calendar part at the bottom, 65 to 105 mm
    ART_H = PAGE_H - CAL_H
    BLEED, BINDING, JPEG_QUALITY = p["bleed_mm"] * MM, p["binding_mm"] * MM, int(p["jpeg_quality"])


set_print(None)

MONTHS = ["JANUAR", "FEBRUAR", "MÄRZ", "APRIL", "MAI", "JUNI", "JULI", "AUGUST",
          "SEPTEMBER", "OKTOBER", "NOVEMBER", "DEZEMBER"]
WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]


def easter(year):
    a, b, c = year % 19, year // 100, year % 100
    d, e = b // 4, b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = c // 4, c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    month = (h + l - 7 * m + 114) // 31
    day = (h + l - 7 * m + 114) % 31 + 1
    return date(year, month, day)


HERE = os.path.dirname(os.path.abspath(__file__))
IMG = {"images": {}}  # img.json content of the project being rendered (set by render_pdf)


def img_settings():
    """img.json content of the project being rendered."""
    return IMG


def rule_date(year, rule):
    """Resolve one date rule of common_holiday.json to a date in `year`."""
    if "fixed" in rule:
        m, d = rule["fixed"].split("-")
        if (int(m), int(d)) == (2, 29) and not calendar.isleap(year):
            return date(year, 2, 28)  # yearly 29 Feb: 28 Feb in other years
        return date(year, int(m), int(d))
    if "date" in rule:  # a single concrete date, e.g. fetched from the internet; see events_for
        return date.fromisoformat(rule["date"])
    if "easter" in rule:
        return easter(year) + timedelta(days=rule["easter"])
    if "nth_weekday" in rule:
        month, wd, n = rule["nth_weekday"]
        first = date(year, month, 1)
        return first + timedelta(days=(wd - first.weekday()) % 7 + 7 * (n - 1))
    if "advent" in rule:  # 4th Advent = last Sunday before Dec 25
        xmas = date(year, 12, 25)
        adv4 = xmas - timedelta(days=(xmas.weekday() + 1) % 7 or 7)
        return adv4 - timedelta(days=7 * (4 - rule["advent"]))
    raise ValueError(f"unknown date rule: {rule}")


def events_for(year, holidays):
    """{date: [(name, is_public_holiday)]} from the holiday rules."""
    ev = {}
    for rule in holidays:
        if rule.get("off"):
            continue  # switched off in the editor
        if "date" in rule and not rule["date"].startswith(f"{year}-"):
            continue  # dated entries only apply to their own year
        ev.setdefault(rule_date(year, rule), []).append((rule["name"], bool(rule["holiday"])))
    return ev


# ---------------------------------------------------------------- background patterns
# Each draws into (0, 0, w, h); u = one millimetre times the chosen size. Colour and opacity are already set.
def _grid(w, h, dx, dy, stagger=0.0):
    """(row, column, x, y) of a grid that overhangs the area by one cell on each side."""
    for r in range(-1, int(h / dy) + 2):
        for i in range(-1, int(w / dx) + 2):
            yield r, i, i * dx + (r % 2) * stagger, r * dy


def _polygon(c, pts, stroke=0, fill=1):
    p = c.beginPath()
    p.moveTo(*pts[0])
    for pt in pts[1:]:
        p.lineTo(*pt)
    p.close()
    c.drawPath(p, stroke=stroke, fill=fill)


def _twigs(c, w, h, u, rnd):
    c.setLineWidth(0.7 * u)
    c.setLineCap(1)
    for _, _, x, y in _grid(w, h, 36 * u, 40 * u, 18 * u):
        c.saveState()
        c.translate(x + rnd.uniform(-5, 5) * u, y + rnd.uniform(-5, 5) * u)
        c.rotate(rnd.uniform(-60, 60))
        c.line(0, -11 * u, 0, 9 * u)
        for k, ly in enumerate((-7, -3, 1, 5, 9)):
            c.saveState()
            c.translate(0, ly * u)
            c.rotate(90 if ly == 9 else (38 if k % 2 else 142))
            c.ellipse(1 * u, -1.6 * u, 8 * u, 1.6 * u, stroke=0, fill=1)
            c.restoreState()
        c.restoreState()


def _dots(c, w, h, u, rnd):
    for _, _, x, y in _grid(w, h, 14 * u, 12 * u, 7 * u):
        c.circle(x, y, 2.4 * u, stroke=0, fill=1)


def _stripes(c, w, h, u, rnd):
    step = 18 * u
    x = -h
    while x < w:
        _polygon(c, [(x, 0), (x + 7 * u, 0), (x + 7 * u + h, h), (x + h, h)])
        x += step


def _zigzag(c, w, h, u, rnd):
    c.setLineWidth(3.5 * u)
    step, y = 10 * u, 0
    while y < h + 16 * u:
        p = c.beginPath()
        p.moveTo(-step, y)
        for i in range(int(w / step) + 3):
            p.lineTo(i * step, y + (8 * u if i % 2 == 0 else 0))
        c.drawPath(p, stroke=1, fill=0)
        y += 18 * u


def _triangles(c, w, h, u, rnd):
    a, th = 22 * u, 19 * u
    for r, i, x, y in _grid(w, h, a, th, a / 2):
        if rnd.random() < 0.55:
            _polygon(c, [(x, y), (x + a, y), (x + a / 2, y + th)])
        if rnd.random() < 0.2:
            _polygon(c, [(x + a / 2, y + th), (x + a * 1.5, y + th), (x + a, y)])


def _honeycomb(c, w, h, u, rnd):
    r = 11 * u
    c.setLineWidth(1 * u)
    for _, _, x, y in _grid(w, h, r * math.sqrt(3), r * 1.5, r * math.sqrt(3) / 2):
        _polygon(c, [(x + r * math.cos(math.radians(60 * k + 30)), y + r * math.sin(math.radians(60 * k + 30))) for k in range(6)], stroke=1, fill=0)


def _waves(c, w, h, u, rnd):
    c.setLineWidth(1.6 * u)
    y = 0
    while y < h + 12 * u:
        p = c.beginPath()
        p.moveTo(-2 * u, y)
        x = -2 * u
        while x < w + 2 * u:
            x += 2 * u
            p.lineTo(x, y + 4 * u * math.sin(x / (32 * u) * 2 * math.pi))
        c.drawPath(p, stroke=1, fill=0)
        y += 12 * u


def _fans(c, w, h, u, rnd):
    r = 13 * u
    c.setLineWidth(1 * u)
    for _, _, x, y in _grid(w, h, 2 * r, r, r):
        for k in (1.0, 0.68, 0.36):
            c.arc(x - r * k, y - r * k, x + r * k, y + r * k, 0, 180)


def _diamonds(c, w, h, u, rnd):
    dw, dh = 9 * u, 13 * u
    for _, _, x, y in _grid(w, h, 24 * u, 17 * u, 12 * u):
        _polygon(c, [(x - dw / 2, y), (x, y + dh / 2), (x + dw / 2, y), (x, y - dh / 2)])


def _terrazzo(c, w, h, u, rnd):
    for _, _, x, y in _grid(w, h, 15 * u, 15 * u):
        cx, cy, start = x + rnd.uniform(-6, 6) * u, y + rnd.uniform(-6, 6) * u, rnd.uniform(0, math.tau)
        n = rnd.choice((3, 4, 5))
        pts = []
        for k in range(n):
            a, d = start + k * math.tau / n, rnd.uniform(1.5, 4.8) * u
            pts.append((cx + d * math.cos(a), cy + d * math.sin(a)))
        _polygon(c, pts)


PATTERNS = {"none": None, "twigs": _twigs, "dots": _dots, "stripes": _stripes, "zigzag": _zigzag, "triangles": _triangles,
            "honeycomb": _honeycomb, "waves": _waves, "fans": _fans, "diamonds": _diamonds, "terrazzo": _terrazzo}


def background_for(project, page):
    """Background of a page: its own one, else the one for the whole year."""
    own = (project.get("month_backgrounds") or {}).get(page)
    return {**DEFAULT_BACKGROUND, **(own or project.get("background") or {})}


def draw_background(c, bg, x, y, w, h, root):
    """Base colour, then the uploaded image (if any, else the pattern) with the chosen opacity, clipped to the area."""
    c.saveState()
    p = c.beginPath()
    p.rect(x, y, w, h)
    c.clipPath(p, stroke=0, fill=0)
    c.setFillColor(HexColor(bg["base"]))
    c.rect(x, y, w, h, stroke=0, fill=1)
    path = os.path.join(root, "_bg", bg["image"][3:] + ".jpg") if bg.get("image") else ""
    if path and os.path.exists(path):
        c.setFillAlpha(bg["opacity"])
        draw_pil(c, load_crop(path, w / h, 2600, bg.get("crop") or {}), x, y, w, h)
    elif PATTERNS.get(bg["pattern"]):
        c.translate(x, y)
        c.setFillColor(HexColor(bg["color"]))
        c.setStrokeColor(HexColor(bg["color"]))
        c.setFillAlpha(bg["opacity"])  # after the colours: setting a colour resets the alpha
        c.setStrokeAlpha(bg["opacity"])
        PATTERNS[bg["pattern"]](c, w, h, MM * bg["scale"], random.Random(7))  # fixed seed: every render looks the same
    c.restoreState()


def image_adjust(path):
    """Rotation, zoom and crop offsets for one image from img.json (key: folder/filename)."""
    key = "/".join(os.path.normpath(path).split(os.sep)[-2:])
    return img_settings()["images"].get(key, {})


def crop_box(iw, ih, aspect, zoom=1, off_x=0, off_y=0):
    """Visible part (left, top, right, bottom) of an iw x ih image shown in a frame of `aspect`.

    zoom 1 = the frame is filled with the largest possible part of the image, larger = closer.
    off_x / off_y: -1 = left / top edge, 0 = centre, 1 = right / bottom edge."""
    if iw / ih > aspect:
        vw, vh = ih * aspect, ih
    else:
        vw, vh = iw, iw / aspect
    vw, vh = vw / zoom, vh / zoom
    left = (iw - vw) / 2 * (1 + off_x)
    top = (ih - vh) / 2 * (1 + off_y)
    return left, top, left + vw, top + vh


def load_crop(path, aspect, max_px=1800, adjust=None):
    """The image cropped to `aspect` as a PIL image (img.json settings applied), at most max_px wide/high."""
    a = image_adjust(path) if adjust is None else adjust
    if PREVIEW:
        max_px = min(max_px, 700 if max_px <= 1800 else 1400)
    img = Image.open(path)
    if PREVIEW:
        img.draft("RGB", (max_px, max_px))  # JPEG: decode at a reduced size, much faster
    pil = ImageOps.exif_transpose(img).convert("RGB")  # honour camera rotation
    if a.get("rotate"):
        pil = pil.rotate(-a["rotate"], expand=True)  # img.json: clockwise
    box = crop_box(*pil.size, aspect, a.get("zoom", 1), a.get("offset_x", 0), a.get("offset_y", 0))
    pil = pil.crop(tuple(round(v) for v in box))
    if a.get("flip_h"):
        pil = ImageOps.mirror(pil)
    if a.get("flip_v"):
        pil = ImageOps.flip(pil)
    pil.thumbnail((max_px, max_px), Image.LANCZOS)  # keep the PDF small
    return pil


def draw_pil(c, pil, x, y, w, h):
    buf = io.BytesIO()
    pil.save(buf, "JPEG", quality=JPEG_QUALITY)  # embedded as JPEG, not raw pixels
    buf.seek(0)
    c.drawImage(ImageReader(buf), x, y, w, h)


def month_dir(month):
    return f"{month:02d}_{MONTHS[month - 1].lower().replace('ä', 'ae')}"


def images_in(art_dir, folder, limit):
    """Enabled image files in <art_dir>/<folder>, alphabetical, at most `limit`."""
    d = os.path.join(art_dir, folder)
    if not os.path.isdir(d):
        return []
    files = sorted(f for f in os.listdir(d) if f.lower().endswith((".png", ".jpg", ".jpeg")))
    off = img_settings()["images"]
    files = [f for f in files if not off.get(f"{folder}/{f}", {}).get("disabled")]  # disabled in the editor
    return [os.path.join(d, f) for f in files[:limit]]


GAP = 6  # mm between photos
TILT = [2.0, -2.5, -1.5, 2.5, 1.5, -2.0, 2.0, -1.5, 1.5, -2.5, 2.5, -2.0]  # degrees, counter-clockwise (framed photos only)


def _custom_boxes(n, framed, custom):
    """Boxes from hand-placed photos [{cx, cy, pw, rot, ph?}] (mm from the bottom left of the artwork half; centre of the frame), or None when unusable."""
    if not isinstance(custom, list) or len(custom) != n:
        return None
    out = []
    for c in custom:
        try:
            cx, cy, pw, rot = float(c["cx"]), float(c["cy"]), float(c["pw"]), float(c.get("rot", 0))
        except (TypeError, ValueError, KeyError, AttributeError):
            return None
        if not (10 <= pw <= 400 and -45 <= rot <= 45):
            return None
        ph = pw * 1.5 if c.get("portrait") is True else pw / 1.5
        if "ph" in c:  # a template cell: any shape, the photo is cropped to it
            try:
                ph = float(c["ph"])
            except (TypeError, ValueError):
                return None
            if not 5 <= ph <= 500:
                return None
        side, top, bot = (4, 5.5, 10) if framed else (0, 0, 0)
        w, h = pw + 2 * side, ph + top + bot
        out.append({"x": cx - w / 2, "y": cy - h / 2,
                    "w": w, "h": h, "pw": pw, "ph": ph, "side": side, "top": top, "bot": bot, "rot": rot})
    return out


def photo_layout(n, framed, area_w, area_h, custom=None):
    """Where n (1..12) photos of 3:2 go in an area_w x area_h mm artwork zone (origin bottom left).

    Returns one dict per photo: x, y, w, h = the frame (the photo itself when unframed) in mm, pw, ph = the photo,
    side, top, bot = frame borders, rot = tilt. Photos keep 12 mm from the sides and the bottom and 20 mm from the top
    (Wire-O binding). The number of rows is the one that makes the photos largest."""
    boxes = _custom_boxes(n, framed, custom)
    if boxes:
        return boxes
    band_x, band_w, band_y, band_h = 12, area_w - 24, 12, area_h - 32
    best = None
    for nrows in range(1, n + 1):
        cols = math.ceil(n / nrows)
        k = 1 if cols <= 3 else 0.7  # thinner frame borders for many small photos
        side, top, bot = (4 * k, 5.5 * k, 10 * k) if framed else (0, 0, 0)
        pw = min((band_w - (cols - 1) * GAP) / cols - 2 * side, ((band_h - (nrows - 1) * GAP) / nrows - top - bot) * 1.5)
        if best is None or pw > best[0]:
            best = (pw, nrows, side, top, bot)
    pw, nrows, side, top, bot = best
    ph = pw / 1.5
    fw, fh = pw + 2 * side, ph + top + bot
    y_top = band_y + band_h - (band_h - (nrows * fh + (nrows - 1) * GAP)) / 2
    out = []
    for r in range(nrows):
        count = n // nrows + (1 if r < n % nrows else 0)
        x0 = band_x + (band_w - (count * fw + (count - 1) * GAP)) / 2
        for j in range(count):
            out.append({"x": x0 + j * (fw + GAP), "y": y_top - fh - r * (fh + GAP), "w": fw, "h": fh, "pw": pw, "ph": ph,
                        "side": side, "top": top, "bot": bot, "rot": TILT[len(out)] if framed else 0})
    return out


def draw_order(custom, n=0):
    """Indices of the photos in drawing order: by z (higher = in front), ties by position; default = slot order."""
    if not isinstance(custom, list):
        return list(range(n))
    def z(i):
        v = custom[i].get("z", i) if isinstance(custom[i], dict) else i
        return v if isinstance(v, (int, float)) and not isinstance(v, bool) else i
    return sorted(range(len(custom)), key=lambda i: (z(i), i))


def draw_photos(c, paths, x, y, w, h, framed=True, custom=None, frame_color=white):
    """The photos of a month in the rectangle (x, y, w, h), arranged by photo_layout.

    Framed: slightly tilted prints with a border in frame_color and a soft shadow. The tilt of the photo itself is applied with a
    high quality resampling (not by rotating the page), because PDF viewers draw rotated bitmaps with jagged lines. The
    rotated photo is embedded upright with corners in the frame colour; the frame is big enough to hide them.
    Unframed: the bare photos."""
    boxes = photo_layout(len(paths), framed, w / MM, h / MM, custom)
    order = draw_order(custom, len(paths)) if len(boxes) == len(paths) and _custom_boxes(len(paths), framed, custom) else range(len(paths))
    for path, b in ((paths[i], boxes[i]) for i in order):
        pw, ph, side, top, bot = b["pw"] * MM, b["ph"] * MM, b["side"] * MM, b["top"] * MM, b["bot"] * MM
        fw, fh, rot = b["w"] * MM, b["h"] * MM, b["rot"]
        dy = -fh / 2 + bot + ph / 2                  # photo centre relative to the frame centre
        c.saveState()
        c.translate(x + (b["x"] + b["w"] / 2) * MM, y + (b["y"] + b["h"] / 2) * MM)
        if not framed:  # plain print: straight edges, no shadow
            c.rotate(rot)
            draw_pil(c, load_crop(path, pw / ph), -fw / 2, -fh / 2, fw, fh)
            c.restoreState()
            continue
        c.saveState()
        c.rotate(rot)
        c.saveState()                                          # soft shadow
        c.setFillColor(HexColor("#000000"))
        c.setFillAlpha(0.18)
        c.roundRect(-fw / 2 + 1.5 * MM, -fh / 2 - 1.5 * MM, fw, fh, 1 * MM, stroke=0, fill=1)
        c.restoreState()
        c.setFillColor(frame_color)
        c.roundRect(-fw / 2, -fh / 2, fw, fh, 1 * MM, stroke=0, fill=1)
        c.restoreState()
        # tilted photo, drawn upright
        pil = load_crop(path, pw / ph)
        frame_rgb = tuple(round(v * 255) for v in (frame_color.red, frame_color.green, frame_color.blue))
        tilted = pil.rotate(rot, resample=Image.BICUBIC, expand=True, fillcolor=frame_rgb)
        k = pw / pil.width                                     # points per pixel
        a = math.radians(rot)
        cx, cy = -dy * math.sin(a), dy * math.cos(a)           # photo centre on the page
        c.saveState()                                          # the upright bitmap's corners must not show outside the tilted frame
        c.rotate(rot)
        clip = c.beginPath()
        clip.rect(-fw / 2, -fh / 2, fw, fh)
        c.clipPath(clip, stroke=0, fill=0)
        c.rotate(-rot)
        draw_pil(c, tilted, cx - tilted.width * k / 2, cy - tilted.height * k / 2, tilted.width * k, tilted.height * k)
        c.restoreState()
        # a thin vector line in the frame colour along the photo edge smooths it further
        c.rotate(rot)
        c.setStrokeColor(frame_color)
        c.setLineWidth(0.6 * MM)
        c.rect(-pw / 2, -fh / 2 + bot, pw, ph, stroke=1, fill=0)
        c.restoreState()


# ---------------------------------------------------------------- calendar page
# key: (regular file, bold file, handwriting?, size factor for titles)
FONTS = {"sans": ("DejaVuSans", "DejaVuSans-Bold", False, 1.0), "serif": ("DejaVuSerif", "DejaVuSerif-Bold", False, 1.0),
         "quicksand": ("Quicksand-Regular", "Quicksand-Bold", False, 1.05), "patrick": ("PatrickHand-Regular", "PatrickHand-Regular", True, 1.2),
         "pacifico": ("Pacifico-Regular", "Pacifico-Regular", True, 1.0), "greatvibes": ("GreatVibes-Regular", "GreatVibes-Regular", True, 1.5),
         "amatic": ("AmaticSC-Bold", "AmaticSC-Bold", True, 1.45)}


def fonts(key):
    """Register the bundled font family (the browser has no system fonts); returns (regular, bold)."""
    names = FONTS.get(key, FONTS["sans"])[:2]
    for name in names:
        if name not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont(name, os.path.join(HERE, "fonts", name + ".ttf")))
    return names


def title_style(key):
    """How a title looks in this font: (font, size factor, letter spacing factor, text transform)."""
    _, _, script, factor = FONTS.get(key, FONTS["sans"])
    return fonts(key)[1], factor, 0 if script else 1, (lambda t: t.title()) if script else (lambda t: t.upper())


def panel_colour(bg):
    """The calendar part: the base colour, mostly white, so text stays readable on any choice."""
    base = HexColor(bg["base"])
    return HexColor("#%02X%02X%02X" % tuple(round(255 - (255 - v * 255) * 0.35) for v in (base.red, base.green, base.blue)))


def draw_frame(c, bg, art_dir):
    """Background on top, plain calendar panel below."""
    c.setFillColor(panel_colour(bg))
    c.rect(-BLEED, -BLEED, PAGE_W + 2 * BLEED, CAL_H + BLEED, stroke=0, fill=1)
    draw_background(c, bg, -BLEED, CAL_H, PAGE_W + 2 * BLEED, ART_H + BLEED, art_dir)


def spaced(c, x, y, text, font, size, space):
    """Centred letter-spaced text."""
    w = c.stringWidth(text, font, size) + space * (len(text) - 1)
    c.setFont(font, size)
    c.drawString(x - w / 2, y, text, charSpace=space)


def draw_cover(c, year, name, bg, art_dir, title_font, f_reg, title_scale=1):
    draw_frame(c, bg, art_dir)
    photos = images_in(art_dir, "cover", 12)
    if photos:  # same arrangement as a month page
        draw_photos(c, photos, 0, CAL_H, PAGE_W, ART_H - (BINDING - 20 * MM), PHOTO_FRAME, PHOTO_LAYOUTS.get("cover"), HexColor(bg.get("frame_color", "#FFFFFF")))
    c.setFillColor(HexColor("#2B2119"))
    font, factor, spacing, case = title_style(title_font)
    title, size = name if spacing == 0 else case(name), 36 * factor * title_scale
    while size > 14 and c.stringWidth(title, font, size) + 4 * spacing * (len(title) - 1) > PAGE_W - 30 * MM:
        size -= 1
    spaced(c, PAGE_W / 2, CAL_H * (1 - 45 / 105), title, font, size, 4 * spacing)
    spaced(c, PAGE_W / 2, CAL_H * (1 - 70 / 105), str(year), f_reg, min(42 * title_scale, (CAL_H * 25 / 105 - 4 * MM) / 0.73), 10)  # stays below the title


def wrap(c, parts, font, size, width):
    """Join parts with " | " into lines no wider than width; a part that is too long itself breaks between words."""
    lines = []
    for part in parts:
        pieces = part.split() if c.stringWidth(part, font, size) > width else [part]
        for k, piece in enumerate(pieces):
            joined = f"{lines[-1]}{' ' if k else ' | '}{piece}" if lines else piece
            if lines and c.stringWidth(joined, font, size) <= width:
                lines[-1] = joined
            else:
                lines.append(piece)
    return lines


def fit_calendar(c, notes, font, width, first_y, weeks, size=8.5):
    """(note lines, note size, row height) so that the weeks and all notes fit below first_y, the baseline of the first week."""
    while True:
        lines = wrap(c, notes, font, size, width)
        notes_top = 5 * MM + max(0, len(lines) - 1) * size * 1.25 + (0.75 * size if lines else 0)
        rowh = min(9 * MM, (first_y - notes_top - 4 * MM) / (weeks - 1))
        if (rowh >= (7 if size > 8.5 else 5) * MM and (len(lines) <= 3 or size <= 5)) or size <= 3:
            return lines, size, rowh
        size -= 0.5


def draw_page(c, year, month, ev, bg, colors, art_dir, title_font, f_reg, f_bold, title_scale=1, text_scale=1):
    draw_frame(c, bg, art_dir)
    photos = images_in(art_dir, month_dir(month), 12)
    if photos:
        draw_photos(c, photos, 0, CAL_H, PAGE_W, ART_H - (BINDING - 20 * MM), PHOTO_FRAME, PHOTO_LAYOUTS.get(f"{month:02d}"), HexColor(bg.get("frame_color", "#FFFFFF")))  # 20 mm = the layout's own clearance

    ink, grey, sunday = HexColor("#2B2119"), HexColor("#6E645A"), HexColor(colors["accent"])
    weekday = HexColor(colors["weekday"]) if colors.get("weekday") else None  # not chosen: grey names, dark numbers
    c.setFillColor(ink)
    font, factor, spacing, case = title_style(title_font)
    spaced(c, PAGE_W / 2, CAL_H * (1 - 17 / 105), case(f"{MONTHS[month - 1]}  {year}"), font, 26 * factor * min(title_scale, max(1, CAL_H / (105 * MM) * (1.9 if spacing else 1.6))), 6 * spacing)  # a small calendar has less room above

    colw = 33 * MM
    gx = (PAGE_W - 7 * colw - 20 * MM) / 2  # seven days plus the week numbers
    rights = [gx + i * colw + 24 * MM for i in range(7)]
    head_y = CAL_H * (1 - 29 / 105)
    c.setFont(f_reg, 9 * text_scale)
    for i, wd in enumerate(WEEKDAYS):
        c.setFillColor(sunday if i == 6 else weekday or grey)
        c.drawRightString(rights[i], head_y, wd)

    weeks = calendar.Calendar().monthdatescalendar(year, month)
    notes = [f"{d.day} {name}" for week in weeks for d in week if d.month == month for name, _ in ev.get(d, [])]
    top = CAL_H * (1 - 39 / 105)
    lines, size, rowh = fit_calendar(c, notes, f_reg, PAGE_W - 2 * gx, top, len(weeks), 8.5 * text_scale)
    day_size = min(17 * text_scale, rowh / MM * 2.4, (head_y - top) / MM * 2.9)
    for r, week in enumerate(weeks):
        y = top - r * rowh
        for i, d in enumerate(week):
            if d.month != month:
                continue
            items = ev.get(d, [])
            holiday = any(h for _, h in items)
            c.setFillColor(sunday if i == 6 else weekday or (HexColor("#000000") if holiday else ink))
            c.setFont(f_bold if holiday else f_reg, day_size)
            c.drawRightString(rights[i], y, str(d.day))
        c.setFillColor(grey)
        c.setFont(f_reg, min(10 * text_scale, day_size))
        c.drawString(rights[6] + 14 * MM, y, f"KW {week[0].isocalendar()[1]}")

    c.setFillColor(ink)
    c.setFont(f_reg, size)
    for k, line in enumerate(lines):
        c.drawString(gx, 5 * MM + (len(lines) - 1 - k) * size * 1.25, line)


def render_pdf(project, pages, img_root, preview=False):
    """PDF bytes of the given pages: "cover" and/or "01".."12". Photos are read from img_root (see above).

    preview=True renders with small images and lower JPEG quality (several times faster, for the editor)."""
    global IMG, PREVIEW, PHOTO_FRAME, PHOTO_LAYOUTS, JPEG_QUALITY
    IMG = project.get("img") or {"images": {}}
    year = int(project["year"])
    set_print(project.get("print"), project.get("orientation"), project.get("cal_height", 105))
    PREVIEW = preview
    PHOTO_FRAME = project.get("photo_frame", False)
    PHOTO_LAYOUTS = project.get("layouts") or {}
    if preview:
        JPEG_QUALITY = 70
    colors = {**DEFAULT_COLORS, **(project.get("colors") or {})}
    chosen = project.get("fonts") or {}
    f_reg, f_bold = fonts(chosen.get("text"))
    title_scale, text_scale = ((project.get("font_sizes") or {}).get(k, 100) / 100 for k in ("title", "text"))
    ev = events_for(year, project["holidays"])
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(PAGE_W + 2 * BLEED, PAGE_H + 2 * BLEED))
    c.setTitle(f"{project['name']} {year}")

    for p in pages:
        c.setTrimBox((BLEED, BLEED, BLEED + PAGE_W, BLEED + PAGE_H))
        c.setBleedBox((0, 0, PAGE_W + 2 * BLEED, PAGE_H + 2 * BLEED))
        c.translate(BLEED, BLEED)  # drawing code works in trimmed-page coordinates
        bg = background_for(project, p)
        if p == "cover":
            draw_cover(c, year, project["name"], bg, img_root, chosen.get("title"), f_reg, title_scale)
        else:
            draw_page(c, year, int(p), ev, bg, colors, img_root, chosen.get("title"), f_reg, f_bold, title_scale, text_scale)
        c.showPage()
    c.save()
    return buf.getvalue()
