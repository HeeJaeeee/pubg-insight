from __future__ import annotations

import hashlib
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from time import perf_counter
from typing import Any

from sqlalchemy import and_, delete, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from pubg_insight.domain.ingestion import (
    HEADER_ONLY_STATUS,
    INFORMATIONAL_ISSUE_CODES,
    IngestionIssue,
    MatchSnapshot,
    NormalizedMatchBundle,
    ParticipantSnapshot,
    PlayerSnapshot,
)
from pubg_insight.domain.match import MatchSample, SelectedMatch
from pubg_insight.repositories.models import (
    AttachmentTransitionModel,
    Base,
    CombatEventModel,
    DamageEvidenceModel,
    IngestionIssueModel,
    KillEvidenceModel,
    MatchModel,
    MatchParticipantModel,
    MatchZoneTimelineModel,
    PlayerMatchRefModel,
    PlayerModel,
    PlayerTrackModel,
    ServingCacheSnapshotModel,
    WeaponUseEvidenceModel,
)
from pubg_insight.telemetry.combat import CombatTelemetry
from pubg_insight.telemetry.events import (
    AttachmentTransition,
    DamageEvidence,
    KillEvidence,
    NormalizedEvents,
    WeaponUseEvidence,
)

PENDING_STALE_SECONDS = 600


def _pending_is_fresh(updated_at: datetime) -> bool:
    if updated_at.tzinfo is None:
        updated_at = updated_at.replace(tzinfo=UTC)
    return updated_at > datetime.now(UTC) - timedelta(seconds=PENDING_STALE_SECONDS)


@dataclass(frozen=True)
class PersistedMatch:
    """Readback representation of an ingested match and its normalized artifacts."""

    match: MatchSnapshot
    status: str
    events: NormalizedEvents
    issues: tuple[IngestionIssue, ...] = ()


@dataclass(frozen=True)
class MatchHeader:
    """Lightweight per-match serving row: header + the requested player's participant stats.

    Loaded in two set-based queries for a whole match list, so list endpoints never
    hydrate full telemetry evidence (the N+1 load_persisted_match path).
    """

    match_id: str
    status: str
    has_issues: bool
    created_at: str
    ended_at: str | None
    map_name: str | None
    game_mode: str | None
    duration_seconds: int | None
    stats_version: int | None
    participant: ParticipantSnapshot | None
    match_type: str | None = None


def _participant_from_model(p: MatchParticipantModel) -> ParticipantSnapshot:
    return ParticipantSnapshot(
        account_id=p.account_id,
        player_name=p.player_name,
        placement=p.placement,
        team_id=p.team_id,
        kills=p.kills,
        damage_dealt=p.damage_dealt,
        dbnos=p.dbnos,
        assists=p.assists,
        headshot_kills=p.headshot_kills,
        time_survived=p.time_survived,
    )


def _apply_participant_stats(model: MatchParticipantModel, p: ParticipantSnapshot) -> None:
    model.player_name = p.player_name
    model.placement = p.placement
    model.team_id = p.team_id
    model.kills = p.kills
    model.damage_dealt = p.damage_dealt
    model.dbnos = p.dbnos
    model.assists = p.assists
    model.headshot_kills = p.headshot_kills
    model.time_survived = p.time_survived


@dataclass(frozen=True)
class ServingCacheSnapshot:
    """Normalized public-serving snapshot persisted independently of Redis."""

    cache_key: str
    kind: str
    platform: str
    account_id: str | None
    season_id: str | None
    payload: dict[str, Any]
    fetched_at: datetime
    expires_at: datetime


def compact_environment_damage(damage: Iterable[DamageEvidence]) -> list[DamageEvidence]:
    """One row per victim and damage category for damage that has no attacker (blue zone, fall, bleeding).

    Such events were 74% of `damage_evidence` rows (one per tick per player) and are only ever read as a per-victim
    sum (`damage_taken`): every dealt-damage and weapon-ranking read requires a non-empty attacker. Attacked damage
    keeps one row per event. Order of the remaining rows is unchanged.
    """
    kept: list[DamageEvidence] = []
    totals: dict[tuple[str, str], list[object]] = {}
    for event in damage:
        if event.attacker_account_id != "":
            kept.append(event)
            continue
        key = (event.victim_account_id, event.damage_type_category)
        slot = totals.get(key)
        if slot is None:
            totals[key] = [event.damage, event.occurred_at]
        else:
            slot[0] = float(slot[0]) + event.damage  # type: ignore[arg-type]
            slot[1] = min(str(slot[1]), event.occurred_at)
    kept.extend(
        DamageEvidence(attack_id=-1, attacker_account_id="", victim_account_id=victim, damage=float(total), damage_type_category=category, occurred_at=str(first))
        for (victim, category), (total, first) in totals.items()
    )
    return kept


class IngestionRepository:
    """Repository managing normalized persistence and readback within schema 'app'."""

    def __init__(self, session: Session) -> None:
        self._session = session
        # wall seconds per step of the last persist_normalized_match (observability only)
        self.persist_seconds: dict[str, float] = {}

    def commit(self) -> None:
        """Make rows visible to other processes now (single-flight followers read them)."""
        self._session.commit()

    def release_for_upstream(self) -> None:
        """Finish this short unit of work and release DB resources before HTTP/parse.

        Closing resets the lightweight SQLAlchemy handle; subsequent writes start a
        new transaction without keeping a connection checked out while waiting.
        """
        self._session.commit()
        self._session.close()

    def rollback(self) -> None:
        self._session.rollback()

    def stale_pending_match_ids(self, match_ids: Sequence[str]) -> list[str]:
        if not match_ids:
            return []
        return list(self._session.execute(
            select(MatchModel.match_id).where(
                MatchModel.match_id.in_(match_ids),
                MatchModel.ingestion_status == "pending",
                MatchModel.updated_at <= datetime.now(UTC) - timedelta(seconds=PENDING_STALE_SECONDS),
            )
        ).scalars())

    def match_pending_is_fresh(self, match_id: str) -> bool:
        updated = self._session.execute(
            select(MatchModel.updated_at).where(
                MatchModel.match_id == match_id, MatchModel.ingestion_status == "pending"
            )
        ).scalar_one_or_none()
        return updated is not None and _pending_is_fresh(updated)

    def upsert_serving_cache_snapshot(
        self,
        *,
        cache_key: str,
        kind: str,
        platform: str,
        account_id: str | None,
        season_id: str | None,
        payload: dict[str, Any],
        fetched_at: datetime,
        expires_at: datetime,
    ) -> None:
        """Insert or replace one normalized public-serving cache snapshot.

        One atomic INSERT ... ON CONFLICT: parallel API processes and workers refreshing the same
        key (e.g. the current-season catalog) can no longer fail with a duplicate-key error.
        """

        values = {
            "cache_key": cache_key,
            "kind": kind,
            "platform": platform,
            "account_id": account_id,
            "season_id": season_id,
            "payload": payload,
            "fetched_at": fetched_at,
            "expires_at": expires_at,
        }
        stmt = pg_insert(ServingCacheSnapshotModel).values(**values)
        stmt = stmt.on_conflict_do_update(
            index_elements=[ServingCacheSnapshotModel.cache_key],
            set_={k: stmt.excluded[k] for k in values if k != "cache_key"},
        )
        self._session.execute(stmt)
        # drop any stale copy of this row from the identity map (next read loads the new values)
        for obj in list(self._session.identity_map.values()):
            if isinstance(obj, ServingCacheSnapshotModel) and obj.cache_key == cache_key:
                self._session.expire(obj)
        self._session.flush()

    def load_serving_cache_snapshot(self, cache_key: str) -> ServingCacheSnapshot | None:
        """Load one normalized public-serving cache snapshot by deterministic key."""

        stmt = select(ServingCacheSnapshotModel).where(
            ServingCacheSnapshotModel.cache_key == cache_key
        )
        model = self._session.execute(stmt).scalar_one_or_none()
        if model is None:
            return None
        return ServingCacheSnapshot(
            cache_key=model.cache_key,
            kind=model.kind,
            platform=model.platform,
            account_id=model.account_id,
            season_id=model.season_id,
            payload=dict(model.payload),
            fetched_at=model.fetched_at,
            expires_at=model.expires_at,
        )

    def upsert_player(self, player: PlayerSnapshot) -> None:
        """Atomically upsert player identity in app.players."""
        now = datetime.now(UTC)
        stmt = select(PlayerModel).where(
            PlayerModel.platform == player.platform,
            PlayerModel.account_id == player.account_id,
        )
        existing = self._session.execute(stmt).scalar_one_or_none()
        if existing is not None:
            existing.player_name = player.player_name
            existing.updated_at = now
        else:
            self._session.add(
                PlayerModel(
                    platform=player.platform,
                    account_id=player.account_id,
                    player_name=player.player_name,
                    updated_at=now,
                )
            )
        self._session.flush()

    def load_player(self, platform: str, account_id: str) -> PlayerSnapshot | None:
        """Load a player snapshot by platform and account ID."""
        stmt = select(PlayerModel).where(
            PlayerModel.platform == platform,
            PlayerModel.account_id == account_id,
        )
        model = self._session.execute(stmt).scalar_one_or_none()
        if model is None:
            return None
        refs = self.load_player_match_refs(platform, account_id)
        return PlayerSnapshot(
            platform=model.platform,
            account_id=model.account_id,
            player_name=model.player_name,
            match_ids=refs,
            updated_at=model.updated_at,
        )

    def load_player_by_name(self, platform: str, player_name: str) -> PlayerSnapshot | None:
        """Load a player snapshot by platform and case-insensitive player name."""
        from sqlalchemy import func
        stmt = (
            select(PlayerModel)
            .where(
                PlayerModel.platform == platform,
                func.lower(PlayerModel.player_name) == player_name.lower(),
            )
            # rows that differ only by case must not raise: the exact spelling wins
            .order_by((PlayerModel.player_name == player_name).desc())
            .limit(1)
        )
        model = self._session.execute(stmt).scalars().first()
        if model is None:
            return None
        refs = self.load_player_match_refs(platform, model.account_id)
        return PlayerSnapshot(
            platform=model.platform,
            account_id=model.account_id,
            player_name=model.player_name,
            match_ids=refs,
            updated_at=model.updated_at,
        )

    def replace_player_match_refs(
        self,
        platform: str,
        account_id: str,
        match_ids: Sequence[str],
    ) -> None:
        """Replace all match discovery references for a player in deterministic source order."""
        self._session.execute(
            delete(PlayerMatchRefModel).where(
                PlayerMatchRefModel.platform == platform,
                PlayerMatchRefModel.account_id == account_id,
            )
        )
        now = datetime.now(UTC)
        for idx, match_id in enumerate(match_ids):
            self._session.add(
                PlayerMatchRefModel(
                    platform=platform,
                    account_id=account_id,
                    match_id=match_id,
                    source_order=idx,
                    discovered_at=now,
                )
            )
        self._session.flush()

    def merge_player_match_refs(
        self,
        platform: str,
        account_id: str,
        match_ids: Sequence[str],
    ) -> tuple[str, ...]:
        """Merge a fresh discovery into the player's stored match history (never forgets).

        PUBG only lists roughly the last 14 days, so ids that dropped out of the upstream
        list are kept after the fresh ones in their previous order. `discovered_at` keeps
        the first-seen time. Returns the merged order (newest first).
        """
        existing = {
            r.match_id: r
            for r in self._session.execute(
                select(PlayerMatchRefModel).where(
                    PlayerMatchRefModel.platform == platform,
                    PlayerMatchRefModel.account_id == account_id,
                )
            )
            .scalars()
            .all()
        }
        fresh = list(dict.fromkeys(m for m in match_ids if m))
        fresh_set = set(fresh)
        history = [r.match_id for r in sorted(existing.values(), key=lambda r: r.source_order) if r.match_id not in fresh_set]
        merged = fresh + history
        now = datetime.now(UTC)
        for idx, match_id in enumerate(merged):
            row = existing.get(match_id)
            if row is None:
                self._session.add(
                    PlayerMatchRefModel(
                        platform=platform,
                        account_id=account_id,
                        match_id=match_id,
                        source_order=idx,
                        discovered_at=now,
                    )
                )
            elif row.source_order != idx:
                row.source_order = idx
        self._session.flush()
        return tuple(merged)

    def unknown_match_ids(self, match_ids: Sequence[str]) -> list[str]:
        """Ids with no stored match row at all (never ingested, not even the header)."""
        ids = list(dict.fromkeys(match_ids))
        if not ids:
            return []
        known: set[str] = set()
        for start in range(0, len(ids), 500):
            chunk = ids[start : start + 500]
            known.update(self._session.execute(select(MatchModel.match_id).where(MatchModel.match_id.in_(chunk))).scalars().all())
        return [m for m in ids if m not in known]

    def persist_match_header(self, snapshot: MatchSnapshot) -> bool:
        """Store a match from its match document only (header + participant stats).

        Never downgrades: a match already complete (or mid full ingest) is left alone.
        Returns True when the header row was written.
        """
        now = datetime.now(UTC)
        values = {
            "match_id": snapshot.match_id, "platform": snapshot.platform,
            "created_at": snapshot.created_at, "ended_at": snapshot.ended_at,
            "parser_version": "1.0.0", "ingestion_status": HEADER_ONLY_STATUS,
            "map_name": snapshot.map_name, "game_mode": snapshot.game_mode,
            "duration_seconds": snapshot.duration_seconds, "stats_version": snapshot.stats_version,
            "match_type": snapshot.match_type, "updated_at": now,
        }
        insert = sqlite_insert if self._session.get_bind().dialect.name == "sqlite" else pg_insert
        stmt = insert(MatchModel).values(**values)
        written = self._session.execute(stmt.on_conflict_do_update(
            index_elements=[MatchModel.match_id],
            set_={k: v for k, v in values.items() if k not in ("match_id", "parser_version")},
            where=or_(
                MatchModel.ingestion_status.not_in(("complete", "pending")),
                and_(MatchModel.ingestion_status == "pending",
                     MatchModel.updated_at <= now - timedelta(seconds=PENDING_STALE_SECONDS)),
            ),
        ).returning(MatchModel.match_id)).scalar_one_or_none()
        if written is None:
            return False
        self._session.expire_all()
        self._upsert_participants(snapshot.match_id, snapshot.participants)
        self._session.flush()
        return True

    def match_ingestion_state(self, match_id: str) -> tuple[str, int | None] | None:
        """(ingestion_status, stats_version) for a match, or None when never seen."""
        row = self._session.execute(
            select(MatchModel.ingestion_status, MatchModel.stats_version).where(MatchModel.match_id == match_id)
        ).one_or_none()
        return None if row is None else (row[0], row[1])

    def match_telemetry_version(self, match_id: str) -> int | None:
        """Spatial telemetry version of a match (None = never parsed / unknown match)."""
        return self._session.execute(
            select(MatchModel.telemetry_version).where(MatchModel.match_id == match_id)
        ).scalar_one_or_none()

    def telemetry_versions(self, match_ids: Sequence[str]) -> dict[str, int | None]:
        ids = list(dict.fromkeys(match_ids))
        if not ids:
            return {}
        rows = self._session.execute(
            select(MatchModel.match_id, MatchModel.telemetry_version).where(MatchModel.match_id.in_(ids))
        ).all()
        return {r[0]: r[1] for r in rows}

    def apply_combat_telemetry(self, match_id: str, combat: CombatTelemetry) -> bool:
        """Replace a match's combat events and player tracks, then stamp telemetry_version.

        Replace (not merge) keeps the rows exactly equal to one parser version's output.
        Returns False when the match row does not exist.
        """
        match_model = self._session.execute(select(MatchModel).where(MatchModel.match_id == match_id)).scalar_one_or_none()
        if match_model is None:
            return False
        self._session.execute(delete(CombatEventModel).where(CombatEventModel.match_id == match_id))
        self._session.execute(delete(PlayerTrackModel).where(PlayerTrackModel.match_id == match_id))
        self._session.execute(delete(MatchZoneTimelineModel).where(MatchZoneTimelineModel.match_id == match_id))
        if combat.zones:
            self._session.add(
                MatchZoneTimelineModel(
                    match_id=match_id,
                    zones=[[z.t, z.blue_x, z.blue_y, z.blue_r, z.white_x, z.white_y, z.white_r] for z in combat.zones],
                )
            )
        for e in combat.events:
            self._session.add(
                CombatEventModel(
                    match_id=match_id,
                    event_fingerprint=e.fingerprint,
                    kind=e.kind,
                    occurred_at=e.occurred_at,
                    elapsed_seconds=e.elapsed_seconds,
                    attacker_account_id=e.attacker_account_id[:64],
                    attacker_name=e.attacker_name[:64],
                    attacker_x=e.attacker_x,
                    attacker_y=e.attacker_y,
                    victim_account_id=e.victim_account_id[:64],
                    victim_name=e.victim_name[:64],
                    victim_x=e.victim_x,
                    victim_y=e.victim_y,
                    damage_causer=e.damage_causer[:96],
                    damage_reason=e.damage_reason[:48],
                    damage_category=e.damage_category[:64],
                    distance=e.distance,
                    is_headshot=e.is_headshot,
                    is_suicide=e.is_suicide,
                )
            )
        for t in combat.tracks:
            self._session.add(
                PlayerTrackModel(
                    match_id=match_id,
                    account_id=t.account_id[:64],
                    landing_x=t.landing_x,
                    landing_y=t.landing_y,
                    route=[list(p) for p in t.route],
                )
            )
        match_model.telemetry_version = combat.telemetry_version
        match_model.updated_at = datetime.now(UTC)
        self._session.flush()
        return True

    def load_combat_events(self, match_ids: Sequence[str], account_id: str | None = None) -> list[CombatEventModel]:
        """Combat events for matches; with account_id only those it took part in (attacker or victim)."""
        ids = list(dict.fromkeys(match_ids))
        if not ids:
            return []
        stmt = select(CombatEventModel).where(CombatEventModel.match_id.in_(ids))
        if account_id is not None:
            stmt = stmt.where(
                (CombatEventModel.attacker_account_id == account_id) | (CombatEventModel.victim_account_id == account_id)
            )
        rows = self._session.execute(stmt).scalars().all()
        return sorted(rows, key=lambda r: (r.match_id, r.elapsed_seconds is None, r.elapsed_seconds or 0.0))

    def load_player_tracks(self, match_ids: Sequence[str], account_ids: Sequence[str] | None = None) -> list[PlayerTrackModel]:
        ids = list(dict.fromkeys(match_ids))
        if not ids:
            return []
        stmt = select(PlayerTrackModel).where(PlayerTrackModel.match_id.in_(ids))
        if account_ids is not None:
            stmt = stmt.where(PlayerTrackModel.account_id.in_(list(account_ids)))
        return list(self._session.execute(stmt).scalars().all())

    def load_match_zones(self, match_id: str) -> list[list[float | None]]:
        row = self._session.get(MatchZoneTimelineModel, match_id)
        return list(row.zones) if row is not None else []

    def load_player_matches(self, platform: str, account_id: str) -> list[MatchModel]:
        """Match headers for a player's discovered refs (source order preserved)."""
        ids = self.load_player_match_refs(platform, account_id)
        if not ids:
            return []
        rows = {m.match_id: m for m in self._session.execute(select(MatchModel).where(MatchModel.match_id.in_(ids))).scalars()}
        return [rows[i] for i in ids if i in rows]

    def load_player_match_refs(self, platform: str, account_id: str) -> tuple[str, ...]:
        """Load match IDs for a player ordered by source discovery position."""
        stmt = (
            select(PlayerMatchRefModel.match_id)
            .where(
                PlayerMatchRefModel.platform == platform,
                PlayerMatchRefModel.account_id == account_id,
            )
            .order_by(PlayerMatchRefModel.source_order.asc())
        )
        results = self._session.execute(stmt).scalars().all()
        return tuple(results)

    def mark_match_pending(self, platform: str, match_id: str, created_at: str) -> datetime | None:
        """Return this attempt's timestamp; never downgrade a concurrent complete result."""
        now = datetime.now(UTC)
        insert = sqlite_insert if self._session.get_bind().dialect.name == "sqlite" else pg_insert
        stmt = insert(MatchModel).values(
            match_id=match_id, platform=platform, created_at=created_at,
            ended_at=None, ingestion_status="pending", parser_version="1.0.0", updated_at=now,
        )
        token = self._session.execute(stmt.on_conflict_do_update(
            index_elements=[MatchModel.match_id],
            set_={"ingestion_status": "pending", "updated_at": now},
            where=MatchModel.ingestion_status != "complete",
        ).returning(MatchModel.updated_at)).scalar_one_or_none()
        self._session.expire_all()
        return token

    def persist_normalized_match(self, bundle: NormalizedMatchBundle) -> None:
        """Persist normalized match, participants, evidence, and issues idempotently in one transaction."""
        now = datetime.now(UTC)
        match_snap = bundle.match
        self.persist_seconds = {}
        started = perf_counter()

        def mark(label: str) -> None:
            nonlocal started
            at = perf_counter()
            self.persist_seconds[label] = round(self.persist_seconds.get(label, 0.0) + at - started, 2)
            started = at

        # 1. Upsert match header
        stmt = select(MatchModel).where(MatchModel.match_id == match_snap.match_id)
        existing_match = self._session.execute(stmt).scalar_one_or_none()
        if existing_match is not None:
            existing_match.platform = match_snap.platform
            existing_match.created_at = match_snap.created_at
            existing_match.ended_at = match_snap.ended_at
            existing_match.ingestion_status = "complete"
            existing_match.parser_version = bundle.parser_version
            existing_match.updated_at = now
            existing_match.map_name = match_snap.map_name
            existing_match.game_mode = match_snap.game_mode
            existing_match.duration_seconds = match_snap.duration_seconds
            existing_match.stats_version = match_snap.stats_version
            existing_match.match_type = match_snap.match_type
        else:
            self._session.add(
                MatchModel(
                    match_id=match_snap.match_id,
                    platform=match_snap.platform,
                    created_at=match_snap.created_at,
                    ended_at=match_snap.ended_at,
                    ingestion_status="complete",
                    parser_version=bundle.parser_version,
                    updated_at=now,
                    map_name=match_snap.map_name,
                    game_mode=match_snap.game_mode,
                    duration_seconds=match_snap.duration_seconds,
                    stats_version=match_snap.stats_version,
                    match_type=match_snap.match_type,
                )
            )
        self._session.flush()
        mark("header")

        # 2. Upsert participants
        self._upsert_participants(match_snap.match_id, match_snap.participants)
        self._session.flush()
        mark("participants")

        # Evidence fingerprints remain frozen; one INSERT per bounded chunk, no existence SELECT.
        match_id = match_snap.match_id
        self._insert_evidence(
            WeaponUseEvidenceModel,
            [
                {
                    "match_id": match_id,
                    "event_fingerprint": hashlib.sha256(
                        f"wu-{w.attack_id}-{w.player_account_id}-{w.weapon_item_id}-{w.occurred_at}".encode()
                    ).hexdigest(),
                    "attack_id": w.attack_id,
                    "player_account_id": w.player_account_id,
                    "weapon_item_id": w.weapon_item_id,
                    "occurred_at": w.occurred_at,
                }
                for w in bundle.events.weapon_uses
            ],
        )
        # Replace semantics for attacker-less damage: a re-persist never doubles the per-victim sums.
        self._session.execute(
            delete(DamageEvidenceModel).where(
                DamageEvidenceModel.match_id == match_id, DamageEvidenceModel.attacker_account_id == ""
            )
        )
        self._insert_evidence(
            DamageEvidenceModel,
            [
                {
                    "match_id": match_id,
                    "event_fingerprint": hashlib.sha256(
                        (
                            f"dmgenv-{d.victim_account_id}-{d.damage_type_category}"
                            if d.attacker_account_id == ""
                            else f"dmg-{d.attack_id}-{d.attacker_account_id}-{d.victim_account_id}-{d.occurred_at}"
                        ).encode()
                    ).hexdigest(),
                    "attack_id": d.attack_id,
                    "attacker_account_id": d.attacker_account_id,
                    "victim_account_id": d.victim_account_id,
                    "damage": d.damage,
                    "damage_type_category": d.damage_type_category,
                    "occurred_at": d.occurred_at,
                }
                for d in compact_environment_damage(bundle.events.damage)
            ],
        )
        self._insert_evidence(
            KillEvidenceModel,
            [
                {
                    "match_id": match_id,
                    "event_fingerprint": hashlib.sha256(
                        f"kill-{k.attack_id}-{k.killer_account_id}-{k.victim_account_id}".encode()
                    ).hexdigest(),
                    "attack_id": k.attack_id,
                    "killer_account_id": k.killer_account_id,
                    "victim_account_id": k.victim_account_id,
                    "is_suicide": k.is_suicide,
                }
                for k in bundle.events.kills
            ],
        )
        self._insert_evidence(
            AttachmentTransitionModel,
            [
                {
                    "match_id": match_id,
                    "event_fingerprint": hashlib.sha256(
                        f"att-{a.player_account_id}-{a.weapon_item_id}-{a.attachment_item_id}-{a.attached}-{a.occurred_at}".encode()
                    ).hexdigest(),
                    "player_account_id": a.player_account_id,
                    "weapon_item_id": a.weapon_item_id,
                    "attachment_item_id": a.attachment_item_id,
                    "attached": a.attached,
                    "occurred_at": a.occurred_at,
                }
                for a in bundle.events.attachment_transitions
            ],
        )
        self._insert_evidence(
            IngestionIssueModel,
            [
                {
                    "match_id": match_id,
                    "issue_fingerprint": issue.issue_fingerprint,
                    "issue_code": issue.issue_code,
                    "detail": issue.detail,
                    "created_at": now,
                }
                for issue in bundle.issues
            ],
        )

        self._session.flush()

        # 8. Spatial combat telemetry (replaces any earlier parse of this match)
        mark("evidence_flush")
        if bundle.combat is not None:
            self.apply_combat_telemetry(match_snap.match_id, bundle.combat)
            mark("combat")

    def _insert_evidence(self, model: type[Base], rows: list[dict[str, Any]]) -> None:
        insert = sqlite_insert if self._session.get_bind().dialect.name == "sqlite" else pg_insert
        began = perf_counter()
        for offset in range(0, len(rows), 500):
            stmt = insert(model).values(rows[offset : offset + 500])
            self._session.execute(
                stmt.on_conflict_do_nothing(index_elements=list(model.__table__.primary_key))
            )
        if rows:
            name = f"{model.__tablename__}({len(rows)})"
            self.persist_seconds[name] = round(self.persist_seconds.get(name, 0.0) + perf_counter() - began, 2)

    def _upsert_participants(self, match_id: str, participants: Sequence[ParticipantSnapshot]) -> None:
        existing = {
            p.account_id: p
            for p in self._session.execute(
                select(MatchParticipantModel).where(MatchParticipantModel.match_id == match_id)
            )
            .scalars()
            .all()
        }
        for p in participants:
            row = existing.get(p.account_id)
            if row is None:
                row = MatchParticipantModel(match_id=match_id, account_id=p.account_id, player_name=p.player_name)
                self._session.add(row)
                existing[p.account_id] = row
            _apply_participant_stats(row, p)

    def apply_match_stats(self, snapshot: MatchSnapshot) -> bool:
        """Backfill Match API header/participant stats onto an already-ingested match.

        Touches only header columns and participant stat columns; telemetry evidence,
        ingestion status and issues are left exactly as they were. Returns False when
        the match row does not exist (nothing to backfill).
        """
        match_model = self._session.execute(
            select(MatchModel).where(MatchModel.match_id == snapshot.match_id)
        ).scalar_one_or_none()
        if match_model is None:
            return False
        match_model.map_name = snapshot.map_name
        match_model.game_mode = snapshot.game_mode
        match_model.duration_seconds = snapshot.duration_seconds
        match_model.stats_version = snapshot.stats_version
        match_model.match_type = snapshot.match_type
        match_model.updated_at = datetime.now(UTC)
        self._upsert_participants(snapshot.match_id, snapshot.participants)
        self._session.flush()
        return True

    def load_match_headers(self, match_ids: Sequence[str], account_id: str) -> dict[str, MatchHeader]:
        """Set-based header read for a match list (3 queries total, independent of list length)."""
        ids = list(dict.fromkeys(match_ids))
        if not ids:
            return {}
        matches = self._session.execute(select(MatchModel).where(MatchModel.match_id.in_(ids))).scalars().all()
        mine = {
            p.match_id: p
            for p in self._session.execute(
                select(MatchParticipantModel).where(
                    MatchParticipantModel.match_id.in_(ids),
                    MatchParticipantModel.account_id == account_id,
                )
            )
            .scalars()
            .all()
        }
        with_issues = set(
            self._session.execute(
                select(IngestionIssueModel.match_id)
                .where(
                    IngestionIssueModel.match_id.in_(ids),
                    IngestionIssueModel.issue_code.not_in(INFORMATIONAL_ISSUE_CODES),
                )
                .distinct()
            )
            .scalars()
            .all()
        )
        return {
            m.match_id: MatchHeader(
                match_id=m.match_id,
                status=m.ingestion_status,
                has_issues=m.match_id in with_issues,
                created_at=m.created_at,
                ended_at=m.ended_at,
                map_name=m.map_name,
                game_mode=m.game_mode,
                duration_seconds=m.duration_seconds,
                stats_version=m.stats_version,
                match_type=m.match_type,
                participant=_participant_from_model(mine[m.match_id]) if m.match_id in mine else None,
            )
            for m in matches
        }

    def match_status(self, match_id: str) -> str | None:
        """Stored ingestion status of one match (None when no row exists)."""
        return self._session.execute(
            select(MatchModel.ingestion_status).where(MatchModel.match_id == match_id)
        ).scalar_one_or_none()

    def mark_match_failed(
        self, platform: str, match_id: str, error_code: str | None = None,
        *, pending_since: datetime | None = None,
    ) -> None:
        """Resolve only the owned pending attempt, or an abandoned stale row.

        Conditional upsert prevents a late failure from overwriting a completed/header
        result or another worker's renewed pending marker.
        """
        now = datetime.now(UTC)
        allowed = and_(MatchModel.ingestion_status == "pending", MatchModel.updated_at == pending_since)
        if pending_since is None:
            allowed = or_(
                MatchModel.ingestion_status == "failed",
                and_(MatchModel.ingestion_status == "pending",
                     MatchModel.updated_at <= now - timedelta(seconds=PENDING_STALE_SECONDS)),
            )
        insert = sqlite_insert if self._session.get_bind().dialect.name == "sqlite" else pg_insert
        stmt = insert(MatchModel).values(
            match_id=match_id, platform=platform, created_at=now.isoformat(),
            ended_at=None, ingestion_status="failed", parser_version="1.0.0", updated_at=now,
        )
        self._session.execute(stmt.on_conflict_do_update(
            index_elements=[MatchModel.match_id],
            set_={"ingestion_status": "failed", "updated_at": now}, where=allowed,
        ))
        self._session.expire_all()

    def load_persisted_match(self, match_id: str, *, evidence_account_id: str | None = None) -> PersistedMatch | None:
        """Load complete persisted match details, participants, events, and issues."""
        m_stmt = select(MatchModel).where(MatchModel.match_id == match_id)
        match_model = self._session.execute(m_stmt).scalar_one_or_none()
        if match_model is None:
            return None

        p_stmt = select(MatchParticipantModel).where(MatchParticipantModel.match_id == match_id)
        if evidence_account_id is not None:
            p_stmt = p_stmt.where(MatchParticipantModel.account_id == evidence_account_id)
        participants = [_participant_from_model(p) for p in self._session.execute(p_stmt).scalars().all()]

        w_stmt = select(WeaponUseEvidenceModel).where(WeaponUseEvidenceModel.match_id == match_id)
        if evidence_account_id is not None:
            w_stmt = w_stmt.where(WeaponUseEvidenceModel.player_account_id == evidence_account_id)
        weapon_uses = tuple(
            WeaponUseEvidence(
                attack_id=w.attack_id,
                player_account_id=w.player_account_id,
                weapon_item_id=w.weapon_item_id,
                occurred_at=w.occurred_at,
            )
            for w in self._session.execute(w_stmt).scalars().all()
        )

        d_stmt = select(DamageEvidenceModel).where(DamageEvidenceModel.match_id == match_id)
        if evidence_account_id is not None:
            d_stmt = d_stmt.where(DamageEvidenceModel.attacker_account_id == evidence_account_id)
        damage = tuple(
            DamageEvidence(
                attack_id=d.attack_id,
                attacker_account_id=d.attacker_account_id,
                victim_account_id=d.victim_account_id,
                damage=d.damage,
                damage_type_category=d.damage_type_category,
                occurred_at=d.occurred_at,
            )
            for d in self._session.execute(d_stmt).scalars().all()
        )

        k_stmt = select(KillEvidenceModel).where(KillEvidenceModel.match_id == match_id)
        if evidence_account_id is not None:
            k_stmt = k_stmt.where(KillEvidenceModel.killer_account_id == evidence_account_id)
        kills = tuple(
            KillEvidence(
                attack_id=k.attack_id,
                killer_account_id=k.killer_account_id,
                victim_account_id=k.victim_account_id,
                is_suicide=k.is_suicide,
            )
            for k in self._session.execute(k_stmt).scalars().all()
        )

        a_stmt = select(AttachmentTransitionModel).where(AttachmentTransitionModel.match_id == match_id)
        if evidence_account_id is not None:
            a_stmt = a_stmt.where(AttachmentTransitionModel.player_account_id == evidence_account_id)
        attachments = tuple(
            AttachmentTransition(
                player_account_id=a.player_account_id,
                weapon_item_id=a.weapon_item_id,
                attachment_item_id=a.attachment_item_id,
                attached=a.attached,
                occurred_at=a.occurred_at,
            )
            for a in self._session.execute(a_stmt).scalars().all()
        )

        i_stmt = select(IngestionIssueModel).where(IngestionIssueModel.match_id == match_id)
        issues = tuple(
            IngestionIssue(
                issue_code=i.issue_code,
                issue_fingerprint=i.issue_fingerprint,
                detail=i.detail,
            )
            for i in self._session.execute(i_stmt).scalars().all()
        )

        events = NormalizedEvents(
            weapon_uses=weapon_uses,
            damage=damage,
            kills=kills,
            attachment_transitions=attachments,
            ended_at=match_model.ended_at,
        )

        match_snap = MatchSnapshot(
            platform=match_model.platform,
            match_id=match_model.match_id,
            created_at=match_model.created_at,
            participants=tuple(participants),
            telemetry_url="",
            ended_at=match_model.ended_at,
            map_name=match_model.map_name,
            game_mode=match_model.game_mode,
            duration_seconds=match_model.duration_seconds,
            stats_version=match_model.stats_version,
            match_type=match_model.match_type,
        )

        return PersistedMatch(
            match=match_snap,
            status=match_model.ingestion_status,
            events=events,
            issues=issues,
        )

    def load_match_sample(
        self,
        platform: str,
        account_id: str,
        limit: int = 32,
    ) -> MatchSample:
        """Load player's recent matches and evidence as frozen MatchSample for analytics."""
        refs = self.load_player_match_refs(platform, account_id)
        selected_matches: list[SelectedMatch] = []

        for match_id in refs[:limit]:
            persisted = self.load_persisted_match(match_id, evidence_account_id=account_id)
            if persisted is None:
                continue

            # Look up placement for account_id
            placement: int | None = None
            for p in persisted.match.participants:
                if p.account_id == account_id:
                    placement = p.placement
                    break

            ended_at = persisted.match.ended_at or persisted.match.created_at

            selected_matches.append(
                SelectedMatch(
                    match_id=persisted.match.match_id,
                    ended_at=ended_at,
                    placement=placement,
                    events=persisted.events,
                )
            )

        return MatchSample(matches=tuple(selected_matches))
