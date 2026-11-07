"""The chunked weapon-ranking aggregate adds up exactly like one big query (no database needed)."""
from __future__ import annotations

from types import SimpleNamespace

import pubg_insight.services.weapon_ranking as wr


class FakeSession:
    """Answers the three statements `compute` issues; chunk rows are keyed by match so they add up."""

    def __init__(self, per_match: dict[str, list[tuple]]):
        self.per_match = per_match
        self.chunks: list[list[str]] = []
        self.set_local: list[str] = []

    def execute(self, statement, params=None):
        text_of = str(statement)
        if text_of.startswith("SET LOCAL"):
            self.set_local.append(text_of)
            return SimpleNamespace(all=lambda: [])
        if params and "types" in params:
            return SimpleNamespace(all=lambda: [SimpleNamespace(match_id=m) for m in self.per_match])
        ids = list(params["ids"])
        self.chunks.append(ids)
        rows: dict[str, list[float]] = {}
        for match_id in ids:
            for wid, uses, attacks, kills, damage, psum, pn, top in self.per_match[match_id]:
                row = rows.setdefault(wid, [0] * 7)
                for index, value in enumerate((uses, attacks, kills, damage, psum, pn, top)):
                    row[index] += value
        return SimpleNamespace(all=lambda: [SimpleNamespace(wid=w, uses=v[0], attacks=v[1], kills=v[2], damage=v[3], psum=v[4], pn=v[5], top10n=v[6]) for w, v in rows.items()])


MATCHES = {
    "m1": [("AKM", 20, 100, 5, 500.0, 40, 4, 2), ("M416", 10, 50, 1, 90.0, 12, 2, 1)],
    "m2": [("AKM", 15, 80, 3, 250.0, 30, 3, 1)],
    "m3": [("M416", 25, 90, 4, 300.0, 0, 0, 0), ("Pan", 5, 5, 0, 0.0, 9, 1, 1)],
}


def test_chunks_bound_the_work_and_merge_to_the_same_totals(monkeypatch):
    monkeypatch.setattr(wr, "CHUNK_MATCHES", 2)
    session = FakeSession(MATCHES)
    out = wr.WeaponRankingService(session).compute(session)  # type: ignore[arg-type]
    assert session.chunks == [["m1", "m2"], ["m3"]]
    assert any("work_mem" in s for s in session.set_local) and any("max_parallel_workers_per_gather = 0" in s for s in session.set_local)
    assert out.matches == 3
    by_id = {item.weapon_item_id: item for item in out.items}
    assert [item.weapon_item_id for item in out.items] == ["AKM", "M416"]  # "Pan" has fewer than MIN_USES, order is uses desc
    akm = by_id["AKM"]
    assert (akm.uses, akm.attacks, akm.kills, akm.damage) == (35, 180, 8, 750.0)
    assert akm.average_placement == 70 / 7 and akm.top10_rate == 3 / 7
    m416 = by_id["M416"]
    assert (m416.uses, m416.kills, m416.damage) == (35, 5, 390.0)
    assert m416.average_placement == 12 / 2 and m416.top10_rate == 1 / 2


def test_same_result_for_any_chunk_size(monkeypatch):
    results = []
    for size in (1, 2, 100):
        monkeypatch.setattr(wr, "CHUNK_MATCHES", size)
        session = FakeSession(MATCHES)
        results.append(wr.WeaponRankingService(session).compute(session).model_dump(exclude={"computed_at"}))  # type: ignore[arg-type]
    assert results[0] == results[1] == results[2]


def test_no_placements_means_no_average():
    session = FakeSession({"m": [("Gun", 40, 40, 0, 0.0, 0, 0, 0)]})
    item = wr.WeaponRankingService(session).compute(session).items[0]  # type: ignore[arg-type]
    assert item.average_placement is None and item.top10_rate is None


def test_kill_and_damage_joins_are_limited_to_the_chunk():
    sql = str(wr._CHUNK_SQL)
    assert sql.count("e.match_id IN") == 2 and "w.match_id IN" in sql
