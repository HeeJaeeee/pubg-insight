"""B1 Insignia logo kit: masters with outlined type (Barlow Condensed, OFL). Run from this folder."""
import io, math, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

here = pathlib.Path(__file__).parent
fonts = here.parents[2] / "apps/web/src/v2/fonts"
out = here / "masters"
out.mkdir(exist_ok=True)

SIGNAL, INK, INK2, CANVAS = "#f2c230", "#eceae4", "#a7a9a4", "#0b0e10"
BADGE = [(30, 18), (196, 18), (226, 48), (226, 168), (128, 238), (30, 168)]


def inset(poly, d):
    n, lines = len(poly), []
    for i in range(n):
        (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        L = math.hypot(dx, dy)
        lines.append(((x1 - dy / L * d, y1 + dx / L * d), (dx, dy)))
    pts = []
    for i in range(n):
        (p, r), (q, s) = lines[i - 1], lines[i]
        t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / (r[0] * s[1] - r[1] * s[0])
        pts.append((p[0] + t * r[0], p[1] + t * r[1]))
    return pts


def d(poly):
    return "M" + " L".join(f"{x:.2f} {y:.2f}" for x, y in poly) + " Z"


def i_glyph(cy, top, bottom, w=30, r=19, ch=11):
    x0, x1 = 128 - w / 2, 128 + w / 2
    dot = [(128, cy - r), (128 + r, cy), (128, cy + r), (128 - r, cy)]
    return d(dot) + " " + d([(x0 + ch, top), (x1, top), (x1, bottom), (x0, bottom), (x0, top + ch)])


# Full mark (>= 48 px): rim + panel + counter i.
FULL = f"{d(BADGE)} {d(inset(BADGE, 10))} {d(inset(BADGE, 18))} {i_glyph(78, 108, 182)}"
# Small cut (16-40 px): no rim, heavier i, wider dot/stem gap so the counter stays open.
SMALL = f"{d(BADGE)} {i_glyph(66, 112, 196, w=44, r=25, ch=14)}"


def symbol(path, fill, bg=None, title="PUBG Insight"):
    rect = f'<rect width="256" height="256" fill="{bg}"/>' if bg else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><title>{title}</title>{rect}'
            f'<path fill="{fill}" fill-rule="evenodd" d="{path}"/></svg>\n')


def text_path(font_file, text, size, x, baseline, tracking):
    f = TTFont(io.BytesIO((fonts / font_file).read_bytes()))
    gs, cmap, upm = f.getGlyphSet(), f.getBestCmap(), f["head"].unitsPerEm
    s, parts = size / upm, []
    for ch in text:
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        gs[g].draw(TransformPen(pen, (s, 0, 0, -s, x, baseline)))
        parts.append(pen.getCommands())
        x += gs[g].width * s + tracking
    return " ".join(parts), x - tracking


def lockup(stacked, mark, pubg, ink, bg=None):
    if stacked:
        size, w = 120, 0
        p1, e1 = text_path("BarlowCondensed-500.woff2", "PUBG", size, 0, 0, 5)
        p2, e2 = text_path("BarlowCondensed-700.woff2", "INSIGHT", size, 0, 0, 5)
        w = max(e1 + 26 + e2 + 48, 256)
        tx = (w - (e1 + 26 + e2)) / 2
        p1, _ = text_path("BarlowCondensed-500.woff2", "PUBG", size, tx, 380, 5)
        p2, _ = text_path("BarlowCondensed-700.woff2", "INSIGHT", size, tx + e1 + 26, 380, 5)
        W, H, mx = w, 380 + 24, (w - 256) / 2
    else:
        p1, e1 = text_path("BarlowCondensed-500.woff2", "PUBG", 136, 290, 176, 6)
        p2, e2 = text_path("BarlowCondensed-700.woff2", "INSIGHT", 136, e1 + 32, 176, 6)
        W, H, mx = math.ceil(e2) + 30, 256, 0
    rect = f'<rect width="{W:.0f}" height="{H:.0f}" fill="{bg}"/>' if bg else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.0f} {H:.0f}"><title>PUBG Insight</title>{rect}'
            f'<path transform="translate({mx:.2f} 0)" fill="{mark}" fill-rule="evenodd" d="{FULL}"/>'
            f'<path fill="{pubg}" d="{p1}"/><path fill="{ink}" d="{p2}"/></svg>\n')


files = {
    "symbol-black.svg": symbol(FULL, "#000"),
    "symbol-white.svg": symbol(FULL, "#fff"),
    "symbol-signal.svg": symbol(FULL, SIGNAL),
    "symbol-small-black.svg": symbol(SMALL, "#000"),
    "symbol-small-signal.svg": symbol(SMALL, SIGNAL),
    # Favicon: the counter is filled with signal-ink so the i stays legible on light and dark browser tabs.
    "symbol-small-favicon.svg": (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><title>PUBG Insight</title>'
        f'<path fill="{SIGNAL}" d="{d(BADGE)}"/>'
        f'<path fill="#14110a" d="{i_glyph(66, 112, 196, w=44, r=25, ch=14)}"/></svg>\n'),
    "horizontal-black.svg": lockup(False, "#000", "#5a5a5a", "#000"),
    "horizontal-white.svg": lockup(False, "#fff", "#c8c8c8", "#fff"),
    "horizontal-colour-dark.svg": lockup(False, SIGNAL, INK2, INK, CANVAS),
    "horizontal-colour-transparent.svg": lockup(False, SIGNAL, INK2, INK),
    "stacked-black.svg": lockup(True, "#000", "#5a5a5a", "#000"),
    "stacked-colour-dark.svg": lockup(True, SIGNAL, INK2, INK, CANVAS),
}
for name, svg in files.items():
    (out / name).write_text(svg, encoding="utf-8")

# Path data for the site header component (single source of truth).
(here / "paths.txt").write_text(f"FULL={FULL}\nSMALL={SMALL}\n", encoding="utf-8")
print("\n".join(files))
