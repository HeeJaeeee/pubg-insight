"""Generate v3 logo concept SVGs (black-first). Lockups use <text> + embedded Barlow Condensed for exploration only."""
import base64, pathlib

here = pathlib.Path(__file__).parent
fonts = here.parents[2] / "apps/web/src/v2/fonts"
f500 = base64.b64encode((fonts / "BarlowCondensed-500.woff2").read_bytes()).decode()
f700 = base64.b64encode((fonts / "BarlowCondensed-700.woff2").read_bytes()).decode()

SYMBOLS = {
    # A: i whose dot is the site's attachment-anchor diamond and whose stem carries the armory chamfer
    "a": '<path d="M128 22 L162 56 L128 90 L94 56 Z"/>'
         '<path d="M122 108 H154 V234 H102 V128 Z"/>',
    # B: evolution of the current header badge; the i is cut out of a chamfered pentagon
    "b": '<path fill-rule="evenodd" d="M40 26 H194 L216 48 V166 L128 232 L40 166 Z'
         ' M113 56 H143 V86 H113 Z M113 102 H143 V184 H113 Z"/>',
    # C: zone ring with the next circle already placed inside it
    "c": '<path fill-rule="evenodd" d="M128 14 A114 114 0 1 1 127.99 14 Z M128 36 A92 92 0 1 0 128.01 36 Z"/>'
         '<path fill-rule="evenodd" d="M150 58 A48 48 0 1 1 149.99 58 Z M150 78 A28 28 0 1 0 150.01 78 Z"/>',
}

def symbol(body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="#000">{body}</svg>\n'

def lockup(body):
    style = (f"@font-face{{font-family:B;font-weight:500;src:url(data:font/woff2;base64,{f500})}}"
             f"@font-face{{font-family:B;font-weight:700;src:url(data:font/woff2;base64,{f700})}}")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1180 256"><style>{style}</style>'
            f'<g fill="#000">{body}</g>'
            '<text x="300" y="178" font-family="B" font-size="150" letter-spacing="6">'
            '<tspan font-weight="500" fill="#555">PUBG</tspan><tspan font-weight="700" dx="34">INSIGHT</tspan></text></svg>\n')

for k, body in SYMBOLS.items():
    (here / f"{k}-symbol.svg").write_text(symbol(body), encoding="utf-8")
    (here / f"{k}-lockup.svg").write_text(lockup(body), encoding="utf-8")
print("ok")
