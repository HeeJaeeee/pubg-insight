from dataclasses import replace

import pytest
from sqlalchemy import event

from pubg_insight.analytics.metrics import attachment_metrics, weapon_metrics
from pubg_insight.domain.match import MatchSample, SelectedMatch
from pubg_insight.repositories.models import WeaponUseEvidenceModel
from pubg_insight.telemetry.events import WeaponUseEvidence
from tests.test_product_service import ProductTestHarness, fixture_match_bundle


@pytest.fixture
def repo():
    harness = ProductTestHarness()
    yield harness.repository
    harness.close()


def test_player_sample_loads_only_target_evidence_and_preserves_metrics(repo):
    bundle = fixture_match_bundle()
    actor = 'account.0000000000000001'
    extras = tuple(WeaponUseEvidence(attack_id=900000+i, player_account_id='account.other',
                                    weapon_item_id='OtherWeapon', occurred_at='2026-01-02T00:00:01Z')
                   for i in range(100))
    bundle = replace(bundle, events=replace(bundle.events, weapon_uses=(*bundle.events.weapon_uses, *extras)))
    repo.persist_normalized_match(bundle)
    repo.replace_player_match_refs('steam', actor, (bundle.match.match_id,))
    repo.commit()
    loaded = []
    def record(session, instance):
        if isinstance(instance, WeaponUseEvidenceModel):
            loaded.append(instance.player_account_id)
    event.listen(repo._session, 'loaded_as_persistent', record)
    sample = repo.load_match_sample('steam', actor)
    event.remove(repo._session, 'loaded_as_persistent', record)
    assert loaded and set(loaded) == {actor}
    scoped = sample.matches[0]
    assert all(u.player_account_id == actor for u in scoped.events.weapon_uses)
    assert all(d.attacker_account_id == actor for d in scoped.events.damage)
    assert all(k.killer_account_id == actor for k in scoped.events.kills)
    assert all(a.player_account_id == actor for a in scoped.events.attachment_transitions)
    full = repo.load_persisted_match(bundle.match.match_id)
    assert len(full.events.weapon_uses) >= 100
    baseline = MatchSample(matches=(SelectedMatch(match_id=scoped.match_id, ended_at=scoped.ended_at,
                                                 placement=scoped.placement, events=full.events),))
    for weapon in {u.weapon_item_id for u in full.events.weapon_uses}:
        assert weapon_metrics(sample, actor, weapon) == weapon_metrics(baseline, actor, weapon)
        for attachment in {a.attachment_item_id for a in full.events.attachment_transitions}:
            assert attachment_metrics(sample, actor, weapon, attachment) == attachment_metrics(baseline, actor, weapon, attachment)
