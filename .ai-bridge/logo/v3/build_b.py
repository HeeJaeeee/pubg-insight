"""Round 2: elaborate concept B (Badge i). Black-first symbols + colour previews on the site canvas."""
import base64, math, pathlib

here = pathlib.Path(__file__).parent
fonts = here.parents[2] / "apps/web/src/v2/fonts"
f500 = base64.b64encode((fonts / "BarlowCondensed-500.woff2").read_bytes()).decode()
f700 = base64.b64encode((fonts / "BarlowCondensed-700.woff2").read_bytes()).decode()

# Badge: chamfered top-right corner, pointed bottom. Clockwise in SVG coords.
BADGE = [(30, 18), (196, 18), (226, 48), (226, 168), (128, 238), (30, 168)]


def inset(poly, d):
    """Offset a convex clockwise polygon inward by d (intersect shifted edges)."""
    n, lines = len(poly), []
    for i in range(n):
        (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        L = math.hypot(dx, dy)
        nx, ny = -dy / L, dx / L  # inward normal for clockwise (y-down)
        lines.append(((x1 + nx * d, y1 + ny * d), (dx, dy)))
    out = []
    for i in range(n):
        (p, r), (q, s) = lines[i - 1], lines[i]
        t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / (r[0] * s[1] - r[1] * s[0])
        out.append((p[0] + t * r[0], p[1] + t * r[1]))
    return out


def d(poly):
    return "M" + " L".join(f"{x:.2f} {y:.2f}" for x, y in poly) + " Z"


def i_glyph(cy_dot, top, bottom, w=30, r=19, ch=11):
    """Counter i: anchor-diamond dot + stem with chamfered top-left (the armory cut)."""
    x0, x1 = 128 - w / 2, 128 + w / 2
    dot = [(128, cy_dot - r), (128 + r, cy_dot), (128, cy_dot + r), (128 - r, cy_dot)]
    stem = [(x0 + ch, top), (x1, top), (x1, bottom), (x0, bottom), (x0, top + ch)]
    return d(dot) + " " + d(stem)


def split_tip(poly, y):
    """Cut the badge horizontally at y: returns (body, tip) with a gap applied by the caller."""
    body, tip = [], []
    for i, (x, py) in enumerate(poly):
        nx, ny = poly[(i + 1) % len(poly)]
        (body if py <= y else tip).append((x, py))
        if (py - y) * (ny - y) < 0:
            t = (y - py) / (ny - py)
            pt = (x + t * (nx - x), y)
            body.append(pt); tip.append(pt)
    return body, tip


def tip_cut(poly, y, gap):
    body, _ = split_tip(poly, y)
    _, tip = split_tip(poly, y + gap)
    return body, tip


V = {}
# B1 Bevel: inset contour = steel bevel / insignia rim
inner = inset(BADGE, 18)
V["b1"] = (f'<path fill-rule="evenodd" d="{d(BADGE)} {d(inset(BADGE, 10))} {d(inner)} '
           f'{i_glyph(78, 108, 182)}"/>')
# B2 Drop: the point is split off as a chevron = drop marker below the "panel"
body, tip = tip_cut(BADGE, 178, 14)
chev = d(tip) + " " + d([(84, 192), (172, 192), (128, 222)])  # hollow chevron
V["b2"] = (f'<path fill-rule="evenodd" d="{d(body)} {i_glyph(64, 96, 156)}"/>'
           f'<path fill-rule="evenodd" d="{chev}"/>')


def clip(poly, keep):
    """Sutherland-Hodgman against one half-plane; keep(x, y) -> signed value, >= 0 kept."""
    out = []
    for i, a in enumerate(poly):
        b = poly[(i + 1) % len(poly)]
        fa, fb = keep(*a), keep(*b)
        if fa >= 0:
            out.append(a)
        if fa * fb < 0:
            t = fa / (fa - fb)
            out.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
    return out


# B4 Sweep: B1 with one light glint parallel to the chamfer (the once-only light sweep of the inspect stage)
c1, c2 = 106, 92  # band between x - y = c2..c1, a glint echoing the chamfer, clear of the i
lit = clip(inner, lambda x, y: (x - y) - c1)
shade = clip(inner, lambda x, y: c2 - (x - y))
V["b4"] = (f'<path fill-rule="evenodd" d="{d(BADGE)} {d(inset(BADGE, 10))}"/>'
           f'<path fill-rule="evenodd" d="{d(lit)} {d(shade)} {i_glyph(78, 108, 182)}"/>')

SYMBOL = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><title>PUBG Insight</title><g fill="{fill}">{body}</g></svg>\n'
FONT = (f"@font-face{{font-family:B;font-weight:500;src:url(data:font/woff2;base64,{f500})}}"
        f"@font-face{{font-family:B;font-weight:700;src:url(data:font/woff2;base64,{f700})}}")


def lockup(body, mark, pubg, ink, bg=None):
    rect = f'<rect width="1120" height="256" fill="{bg}"/>' if bg else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 256"><style>{FONT}</style>{rect}'
            f'<g fill="{mark}">{body}</g>'
            f'<text x="290" y="176" font-family="B" font-size="136" letter-spacing="6">'
            f'<tspan font-weight="500" fill="{pubg}">PUBG</tspan><tspan font-weight="700" fill="{ink}" dx="32">INSIGHT</tspan></text></svg>\n')


for k, body in V.items():
    (here / f"{k}-symbol.svg").write_text(SYMBOL.format(fill="#000", body=body), encoding="utf-8")
    (here / f"{k}-lockup.svg").write_text(lockup(body, "#000", "#5a5a5a", "#000"), encoding="utf-8")
    # colour hint on the live site canvas (--v2-canvas / --v2-signal / --v2-ink)
    (here / f"{k}-lockup-dark.svg").write_text(lockup(body, "#f2c230", "#a7a9a4", "#eceae4", "#0b0e10"), encoding="utf-8")
print("ok")
