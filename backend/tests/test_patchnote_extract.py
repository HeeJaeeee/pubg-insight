"""Golden set for the rules-only patch-note extractor (ADR-0005), hand-checked against the
official Korean notes 43.1 (11057), 42.3 (10885) and 43.2 (11136)."""

from __future__ import annotations

import html as htmllib
import re
from pathlib import Path

from pubg_insight.patchnotes.extract import extract

FIXTURES = Path(__file__).parent / "support" / "patchnotes"


def _note(news_id: str) -> str:
    return (FIXTURES / f"{news_id}.html").read_text(encoding="utf-8")


def _rows(news_id: str) -> list[tuple[str, tuple[str, ...], str, str | None, str]]:
    return [(c.direction, c.items, c.stat, c.before, c.after) for c in extract(_note(news_id)).changes]


def test_43_1_lmg_nerfs_are_complete_and_auto_publishable() -> None:
    result = extract(_note("11057"))
    assert result.title == "패치 노트 - 업데이트 43.1"
    assert result.sections == ("LMG 밸런스 조정",)
    assert _rows("11057") == [
        ("nerf", ("LMG",), "조준 속도", "0.30초", "0.37초"),
        ("nerf", ("M249", "RPD"), "차량 대상 피해량", "1.1배", "1.0배"),
        ("nerf", ("MG3",), "차량 대상 피해량", "1.25배", "1.1배"),
        ("nerf", ("RPD",), "서서 사격 시 반동 제어 효과", None, "10% 감소"),
        ("nerf", ("RPD",), "앉아서 사격 시 반동 제어 효과", None, "17% 감소"),
        ("nerf", ("RPD",), "엎드려 사격 시 반동 제어 효과", None, "27% 감소"),
        ("nerf", ("M249",), "앉아서 사격 시 반동 제어 효과", None, "17% 감소"),
        ("nerf", ("M249",), "엎드려 사격 시 반동 제어 효과", None, "27% 감소"),
        ("nerf", ("MG3",), "서서 사격 시 반동 제어 효과", None, "15% 감소"),
        ("nerf", ("MG3",), "앉아서 사격 시 반동 제어 효과", None, "17% 감소"),
        ("adjusted", ("RPD", "M249"), "월드 스폰량", None, "30% 감소"),
    ]
    assert not result.needs_review


def test_every_change_quotes_its_source_line() -> None:
    for news_id in ("11057", "10885"):
        page = _note(news_id)
        visible = re.sub(r"\s+", "", htmllib.unescape(re.sub(r"<[^>]+>", "", page)))
        for change in extract(page).changes:
            assert re.sub(r"\s+", "", change.source_line) in visible


def test_42_3_keeps_qualifiers_and_routes_unstructured_lines_to_review() -> None:
    result = extract(_note("10885"))
    rows = _rows("10885")
    assert ("buff", ("LMG",), "재장전 시간", None, "약 25% 감소") in rows  # "약" must survive
    assert ("buff", ("LMG",), "수평 반동 최대값", None, "30% 감소") in rows
    assert ("new", ("RPD",), "피해량", None, "43") in rows
    assert ("new", ("RPD",), "발사 속도", None, "750 RPM") in rows
    assert result.needs_review
    unparsed = " ".join(result.unparsed)
    # prose numbers, non-numeric changes and attachment changes after a developer comment
    assert "10%에서 최대 20%까지" in unparsed
    assert "초기 연사 시 반동" in unparsed
    assert "총구/ 손잡이 부착물 장착이 불가능합니다." in unparsed
    assert "레티클 크기가 감소했습니다." in unparsed
    # developer comments are never extracted nor sent to review
    assert "개발자 코멘트" not in unparsed


def test_43_2_has_no_weapon_changes() -> None:
    result = extract(_note("11136"))
    assert result.changes == ()
    assert not result.has_weapon_section
    assert not result.needs_review


def test_renamed_weapon_section_is_not_reported_as_no_change() -> None:
    result = extract(_note("11057").replace("건 플레이", "무기 조정"))
    assert result.changes == ()
    assert result.needs_review


def _note_html(*lines: str, heading: str = "총기 밸런스 조정") -> str:
    body = "".join(f"<p>{line}</p>" for line in lines)
    return f"<html><head><title>패치 노트 - 업데이트 99.1 - 뉴스</title></head><body><h2>건 플레이</h2><h3>{heading}</h3>{body}<h1>월드</h1></body></html>"


def test_weapons_do_not_leak_into_the_next_stat_label() -> None:
    result = extract(_note_html("사격 반동", "MG3", "서서 사격 시 반동 제어 효과 15% 감소", "스폰 변경", "월드 스폰량이 30% 감소했습니다."))
    assert [c.items for c in result.changes] == [("MG3",)]
    assert result.needs_review and "월드 스폰량이 30% 감소했습니다." in result.unparsed


def test_a_section_title_is_never_published_as_a_weapon() -> None:
    result = extract(_note_html("조준 속도", "0.30초 → 0.37초"))
    assert result.changes == ()
    assert result.unparsed == ("0.30초 → 0.37초",)


def test_weapon_heading_with_stat_label_before_the_colon() -> None:
    """42.1 SLR / 40.1 Mk12 / 38.1 MP5K and Panzerfaust: the heading is the weapon, the text before the colon is the stat."""
    cases = [
        ("SLR", "탄속: 840m/s → 870m/s", ("buff", ("SLR",), "탄속", "840m/s", "870m/s")),
        ("Mk12", "피해량: 44 → 43", ("nerf", ("Mk12",), "피해량", "44", "43")),
        ("MP5K", "피해량: 34 → 32", ("nerf", ("MP5K",), "피해량", "34", "32")),
        ("판처파우스트", "트렁크 수납 시 무게: 100 → 130", ("adjusted", ("판처파우스트",), "트렁크 수납 시 무게", "100", "130")),
    ]
    for heading, line, expected in cases:
        result = extract(_note_html(line, heading=heading))
        assert [(c.direction, c.items, c.stat, c.before, c.after) for c in result.changes] == [expected], heading
    # a weapon list before the colon still names weapons, not a stat
    named = extract(_note_html("M249, RPD: 1.1배 → 1.0배", heading="LMG 밸런스 조정"))
    assert [c.items for c in named.changes] == [("M249", "RPD")]


def test_44_1_meta_rotation_end_is_prose_only_and_waits_for_review() -> None:
    """The LMG revert names no number: nothing is invented as a change, the sentences stay visible to the reviewer."""
    result = extract(_note("11338"))
    assert result.title == "패치 노트 - 업데이트 44.1"
    assert result.sections == ("LMG 메타 로테이션 종료",)
    assert result.changes == ()
    assert result.needs_review
    unparsed = " ".join(result.unparsed)
    assert "8월 업데이트 이전 수준으로 조정됩니다" in unparsed
    assert "RPD는 타 LMG 총기들과 유사한 수준" in unparsed
    # the vehicle-balance numbers after the weapon region are not weapon changes
    assert "8~15%" not in unparsed
