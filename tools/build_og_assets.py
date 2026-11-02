"""Build the assets the link-preview (OG) image renderer needs.

The renderer (next/og: Satori + resvg) reads only static TTF/OTF/WOFF fonts and PNG/JPEG images,
while the site ships Pretendard as variable woff2 unicode-range subsets and map art as webp.
This script derives, from those already-shipped files:

- apps/web/public/og/Pretendard-OG-<weight>.ttf: static instances (500, 700, 800) holding ASCII,
  common punctuation and the 2,350 KS X 1001 Hangul syllables (Pretendard is OFL; the license is
  copied next to the fonts).
- apps/web/public/og/maps/<Stem>.jpg: 600 px minimap art per lobby map (no labels).
- apps/web/public/og/weapons/<slug>.jpg: 720 px official rich weapon renders flattened onto the
  card canvas colour (the cards draw them on that colour, so no alpha is needed).
- apps/web/public/og/icons/<path>.png: 96 px PNG copies of the attachment icons the registry serves as
  webp (assets/v2/Item/Attachment, assets/v2/catalog/add-on), for parts without a PNG icon.

Run from the repository root: python tools/build_og_assets.py
"""

from __future__ import annotations

import shutil
from pathlib import Path

from fontTools.merge import Merger
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
FONT_DIR = ROOT / "apps/web/public/fonts/pretendard"
MAP_DIR = ROOT / "apps/web/public/assets/v2/Maps"
OUT = ROOT / "apps/web/public/og"
WEIGHTS = (500, 700, 800)
MAP_STEMS = ("Erangel", "Miramar", "Taego", "Vikendi", "Sanhok", "Karakin", "Paramo", "Deston", "Rondo")
MAP_PX = 600
RICH_DIR = ROOT / "apps/web/public/assets/weapons/rich"
WEAPON_PX = 720
CANVAS = (0x0B, 0x0E, 0x10)
V2_DIR = ROOT / "apps/web/public/assets/v2"
ICON_DIRS = ("Item/Attachment", "catalog/add-on")
ICON_PX = 96


def text_set() -> set[int]:
    chars = {c for c in range(0x20, 0x7F)}
    chars |= {ord(c) for c in "·…—–×→←↑↓▲▼%°‘’“”•"}
    # KS X 1001 Hangul block: lead bytes 0xB0-0xC8, trail bytes 0xA1-0xFE (2,350 syllables)
    for lead in range(0xB0, 0xC9):
        for trail in range(0xA1, 0xFF):
            chars.add(ord(bytes([lead, trail]).decode("cp949")))
    return chars


def build_font(weight: int, wanted: set[int], tmp: Path) -> Path:
    parts: list[Path] = []
    for src in sorted(FONT_DIR.glob("PretendardVariable.subset.*.woff2")):
        font = TTFont(src)
        if not wanted & set(font.getBestCmap()):
            continue
        static = instantiateVariableFont(font, {"wght": weight})
        static.flavor = None
        options = Options()
        options.layout_features = ["kern", "liga", "calt"]
        options.name_IDs = ["*"]
        subsetter = Subsetter(options)
        subsetter.populate(unicodes=sorted(wanted & set(static.getBestCmap())))
        subsetter.subset(static)
        part = tmp / f"{src.stem}.{weight}.ttf"
        static.save(part)
        parts.append(part)
    merged = Merger().merge([str(p) for p in parts])
    out = OUT / f"Pretendard-OG-{weight}.ttf"
    merged.save(out)
    return out


def build_maps() -> None:
    (OUT / "maps").mkdir(parents=True, exist_ok=True)
    for stem in MAP_STEMS:
        src = MAP_DIR / f"{stem}_Main_No_Text_Low_Res.webp"
        img = Image.open(src).convert("RGB").resize((MAP_PX, MAP_PX), Image.Resampling.LANCZOS)
        img.save(OUT / "maps" / f"{stem}.jpg", quality=82, optimize=True)


def build_weapons() -> None:
    (OUT / "weapons").mkdir(parents=True, exist_ok=True)
    for src in sorted(RICH_DIR.glob("*.webp")):
        img = Image.open(src).convert("RGBA")
        img.thumbnail((WEAPON_PX, WEAPON_PX), Image.Resampling.LANCZOS)
        flat = Image.new("RGB", img.size, CANVAS)
        flat.paste(img, mask=img.getchannel("A"))
        flat.save(OUT / "weapons" / f"{src.stem}.jpg", quality=84, optimize=True)


def build_icons() -> int:
    count = 0
    for rel in ICON_DIRS:
        out_dir = OUT / "icons" / rel
        out_dir.mkdir(parents=True, exist_ok=True)
        for src in sorted((V2_DIR / rel).glob("*.webp")):
            img = Image.open(src).convert("RGBA")
            img.thumbnail((ICON_PX, ICON_PX), Image.Resampling.LANCZOS)
            img.save(out_dir / f"{src.stem}.png", optimize=True)
            count += 1
    return count


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = OUT / ".tmp"
    tmp.mkdir(exist_ok=True)
    try:
        wanted = text_set()
        for weight in WEIGHTS:
            out = build_font(weight, wanted, tmp)
            covered = wanted & set(TTFont(out).getBestCmap())
            print(f"{out.name}: {out.stat().st_size // 1024} KB, {len(covered)}/{len(wanted)} chars")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    shutil.copy(FONT_DIR / "LICENSE.txt", OUT / "Pretendard-LICENSE.txt")
    build_maps()
    print(f"maps: {len(MAP_STEMS)} x {MAP_PX}px")
    build_weapons()
    print(f"weapons: {len(list((OUT / 'weapons').glob('*.jpg')))} x {WEAPON_PX}px")
    print(f"icons: {build_icons()} x {ICON_PX}px")


if __name__ == "__main__":
    main()
