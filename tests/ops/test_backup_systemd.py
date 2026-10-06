from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SYSTEMD = ROOT / "infra" / "systemd"


def _read(name: str) -> str:
    return (SYSTEMD / name).read_text(encoding="utf-8")


def test_backup_services_use_frozen_production_paths_and_oci_destination() -> None:
    for retention_class in ("daily", "weekly"):
        text = _read(f"pubg-insight-backup-{retention_class}.service")

        assert "Type=oneshot" in text
        assert "User=root" in text
        assert "Group=root" in text
        assert "EnvironmentFile=/etc/pubg-insight/production.env" in text
        assert "Environment=PYTHONPATH=/opt/pubg-insight" in text
        assert "WorkingDirectory=/opt/pubg-insight" in text
        assert "UMask=0077" in text
        assert "/var/lib/pubg-insight/backups" in text
        assert "--container pubg-insight-postgres-1" in text
        assert "--user pubg_insight" in text
        assert "--database pubg_insight" in text
        assert f"--retention-class {retention_class}" in text
        assert "--destination-kind oci" in text
        assert "--oci-executable /home/ubuntu/bin/oci" in text
        assert "ExecStartPost=/usr/bin/rm -f" in text

        lowered = text.lower()
        assert "docker compose down" not in lowered
        assert "docker volume rm" not in lowered
        assert "drop database" not in lowered
        assert "truncate" not in lowered
        assert "api_key" not in lowered
        assert "private_key" not in lowered
        assert "oci_config" not in lowered


def test_daily_timer_is_0315_kst_with_persistent_catchup() -> None:
    text = _read("pubg-insight-backup-daily.timer")

    assert "OnCalendar=*-*-* 03:15:00 Asia/Seoul" in text
    assert "Persistent=true" in text
    assert "Unit=pubg-insight-backup-daily.service" in text
    assert "WantedBy=timers.target" in text


def test_weekly_timer_is_sunday_0415_kst_with_persistent_catchup() -> None:
    text = _read("pubg-insight-backup-weekly.timer")

    assert "OnCalendar=Sun *-*-* 04:15:00 Asia/Seoul" in text
    assert "Persistent=true" in text
    assert "Unit=pubg-insight-backup-weekly.service" in text
    assert "WantedBy=timers.target" in text
