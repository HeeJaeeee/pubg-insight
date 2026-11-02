"""Rules-only extraction of weapon balance changes from official Korean patch notes (ADR-0005).

No generative model is involved: every published fact is a number or heading copied from the
official text, and its source line is kept next to it. Any line of the weapon region that the
rules cannot structure is returned in ``unparsed``; a note with unparsed lines is never
auto-published (it waits for administrator review).

Region: from the "건 플레이" heading to the next unrelated top-level section. Heading depth is not
trusted because it differs between notes (43.1 nests groups as h3, 42.3 uses sibling h2s).
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from html.parser import HTMLParser
from typing import Literal

EXTRACTOR_VERSION = "1.0.0"

Direction = Literal["buff", "nerf", "adjusted", "new"]

_BLOCK_TAGS = {"p", "li", "h1", "h2", "h3", "h4", "h5", "td", "th", "div"}
_HEADINGS = {"h1", "h2", "h3", "h4", "h5"}
_REGION_START = "건플레이"
# top-level sections that end the weapon region
_REGION_END = ("월드", "맵서비스", "플레이그라운즈", "아케이드", "UX", "버그수정", "스킨", "커스텀", "랭크", "게임플레이", "성능", "오디오", "상점")
_WEAPON_CLASSES = ("LMG", "AR", "SMG", "DMR", "SR", "SG", "권총")
_NAME = r"[A-Z][A-Za-z]*[0-9][A-Za-z0-9\-]*|RPD|AKM|SKS|SLR|VSS|AWM|AUG|ACE32|QBZ|QBU|Vector|Win94|Kar98k|Mk\d+|S\d+K?|DP-28|MG3"
_NAME_RE = re.compile(rf"(?<![A-Za-z0-9])(?:{_NAME})(?![A-Za-z0-9])")
_WEAPON_LINE = re.compile(rf"^(?:{_NAME})(?:\s*,\s*(?:{_NAME}))*$")
# Korean-named weapons that head their own section (the Latin names are caught by _NAME)
_KO_WEAPONS = ("판처파우스트", "크로스보우", "석궁", "드라구노프")
_ARROW = re.compile(
    r"^(?:(?P<who>[^:：→]+?)\s*[:：]\s*)?(?P<a>\d+(?:\.\d+)?)\s*(?P<ua>[^\d\s→]*)\s*→\s*(?P<b>\d+(?:\.\d+)?)\s*(?P<ub>[^\d\s]*)$"
)
_PERCENT = re.compile(
    r"^(?P<stat>.+?)\s*(?:이|가|을|를)?\s*(?P<q>약|최대|최소)?\s*(?P<n>\d+(?:\.\d+)?)\s*%\s*(?P<dir>감소|증가)(?:합니다|했습니다|되었습니다)?\.?$"
)
_SPEC = re.compile(r"^(?P<key>[^:：]{1,12}?)\s*[:：]\s*(?P<value>.+)$")
_SENTENCE_END = ("다.", "요.", "다")

# Which way is better for the player holding the weapon: +1 higher is better, -1 lower is better.
# Checked in order; a time unit (초) always means lower is better. Unknown stats stay "adjusted".
_POLARITY: tuple[tuple[str, int], ...] = (
    ("반동 제어", +1),
    ("반동", -1),
    ("탄 퍼짐", -1),
    ("재장전", -1),
    ("전환 시간", -1),
    ("피해량", +1),
    ("데미지", +1),
    ("발사 속도", +1),
    ("연사", +1),
    ("탄속", +1),
    ("장탄", +1),
)
# availability, not strength: reported but never judged
_NEUTRAL = ("스폰", "받는")


@dataclass(frozen=True)
class PatchChange:
    group: str
    items: tuple[str, ...]
    stat: str
    before: str | None
    after: str
    direction: Direction
    source_line: str


@dataclass(frozen=True)
class PatchExtraction:
    title: str
    sections: tuple[str, ...]
    changes: tuple[PatchChange, ...]
    unparsed: tuple[str, ...]
    extractor_version: str = EXTRACTOR_VERSION

    @property
    def has_weapon_section(self) -> bool:
        return bool(self.sections)

    @property
    def needs_review(self) -> bool:
        return bool(self.unparsed)


class _Lines(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._skip = 0
        self._buf: list[str] = []
        self._tag = ""
        self.title = ""
        self._in_title = False
        self.lines: list[tuple[str, str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in ("script", "style"):
            self._skip += 1
        elif tag == "title":
            self._in_title = True
        elif tag in _BLOCK_TAGS:
            self._flush()
            self._tag = tag

    def handle_endtag(self, tag: str) -> None:
        if tag in ("script", "style"):
            self._skip -= 1
        elif tag == "title":
            self._in_title = False
        elif tag in _BLOCK_TAGS:
            self._flush()

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title += data
        elif not self._skip:
            self._buf.append(data)

    def _flush(self) -> None:
        text = re.sub(r"\s+", " ", "".join(self._buf)).strip()
        self._buf = []
        if text:
            self.lines.append((self._tag, text))


def _flat(text: str) -> str:
    return text.replace(" ", "")


def _judge(stat: str, unit: str, up: bool) -> Direction:
    if any(k in stat for k in _NEUTRAL):
        return "adjusted"
    sign = -1 if "초" in unit else next((s for key, s in _POLARITY if key in stat), 0)
    if sign == 0:
        return "adjusted"
    return "buff" if up == (sign > 0) else "nerf"


def _class_of(text: str) -> str | None:
    return next((c for c in _WEAPON_CLASSES if re.search(rf"(?<![A-Za-z]){c}(?![A-Za-z])", text)), None)


@dataclass
class _Block:
    lines: list[str] = field(default_factory=list)
    changed: bool = False


def extract(html: str) -> PatchExtraction:
    parser = _Lines()
    parser.feed(html)
    parser.close()
    title = re.sub(r"\s+-\s+뉴스.*$", "", parser.title.strip())

    sections: list[str] = []
    changes: list[PatchChange] = []
    unparsed: list[str] = []
    # weapon-looking numeric lines outside the region (e.g. the section was renamed)
    stray: list[str] = []
    region = in_comment = False
    group = ""
    stat: str | None = None
    weapons: list[str] = []
    block = _Block()

    def close_block() -> None:
        nonlocal block
        if not block.changed:
            unparsed.extend(block.lines)
        else:
            # a description sentence next to a structured change restates it; a sentence with a
            # number the rules did not take is still a fact that would be lost
            unparsed.extend(line for line in block.lines if re.search(r"\d", line))
        block = _Block()

    for tag, text in parser.lines:
        if tag in _HEADINGS:
            flat = _flat(text)
            if _REGION_START in flat:
                region = True
                continue
            if region and tag in ("h1", "h2") and any(k in flat for k in _REGION_END):
                close_block()
                region = False
                continue
            if region:
                close_block()
                group, stat, weapons, in_comment = text, None, [], False
                sections.append(text)
            continue
        if not region:
            if (_ARROW.match(text) or "%" in text) and (_NAME_RE.search(text) or _class_of(text)):
                stray.append(text)
            continue
        if in_comment:
            # a developer comment runs until the next short label line
            if len(text) <= 20 and not re.search(r"\d", text) and not text.endswith(_SENTENCE_END):
                in_comment = False
            else:
                continue
        if _flat(text).startswith("개발자코멘트"):
            close_block()
            in_comment = True
            continue
        if _WEAPON_LINE.match(text):
            weapons = [w.strip() for w in text.split(",")]
            continue

        arrow = _ARROW.match(text)
        if arrow:
            klass = _class_of(group)
            who = [w.strip() for w in arrow["who"].split(",")] if arrow["who"] else weapons or ([klass] if klass else [])
            label = stat
            heading = group.strip()
            # "SLR" heading + "탄속: 840m/s → 870m/s": the text before the colon names the stat, the heading the weapon
            if arrow["who"] and not _NAME_RE.search(arrow["who"]) and not _class_of(arrow["who"]) and (_NAME_RE.fullmatch(heading) or heading in _KO_WEAPONS):
                who, label = [heading], arrow["who"].strip()
            if not who:
                # never publish a section title as if it were a weapon
                block.lines.append(text)
                continue
            unit_a, unit_b = arrow["ua"], arrow["ub"] or arrow["ua"]
            changes.append(
                PatchChange(
                    group=group,
                    items=tuple(who),
                    stat=label or group,
                    before=f"{arrow['a']}{unit_a}",
                    after=f"{arrow['b']}{unit_b}",
                    direction=_judge(label or group, unit_a + unit_b, float(arrow["b"]) > float(arrow["a"])),
                    source_line=text,
                )
            )
            block.changed = True
            continue

        percent = _PERCENT.match(text)
        if percent:
            subject = percent["stat"]
            named = _NAME_RE.findall(subject)
            klass = _class_of(subject) or (None if weapons else _class_of(group))
            items = named or ([klass] if klass else weapons)
            if not items:
                block.lines.append(text)
                continue
            stat_name = re.sub(r"^.*?(?:\)|(?:" + _NAME + r"))\s*의\s*", "", subject).strip()
            qualifier = f"{percent['q']} " if percent["q"] else ""
            changes.append(
                PatchChange(
                    group=group,
                    items=tuple(items),
                    stat=stat_name,
                    before=None,
                    after=f"{qualifier}{percent['n']}% {percent['dir']}",
                    direction=_judge(stat_name, "", percent["dir"] == "증가"),
                    source_line=text,
                )
            )
            block.changed = True
            continue

        spec = _SPEC.match(text)
        if spec and _flat(group).startswith("신규총기"):
            changes.append(
                PatchChange(
                    group=group,
                    items=(group.split(":", 1)[-1].strip(),),
                    stat=spec["key"].strip(),
                    before=None,
                    after=spec["value"].strip(),
                    direction="new",
                    source_line=text,
                )
            )
            # spec lines do not restate the sentences around them: those stay unparsed
            continue

        if len(text) <= 20 and not re.search(r"\d", text) and not text.endswith(_SENTENCE_END):
            close_block()
            # a new stat label starts a new subject: weapons named under the previous one end here
            stat, weapons = text, []
            continue
        block.lines.append(text)

    if region:
        close_block()
    if not sections:
        unparsed.extend(stray)
    return PatchExtraction(title=title, sections=tuple(sections), changes=tuple(changes), unparsed=tuple(unparsed))
