#!/usr/bin/env bash
# Apply ONLY noble-security updates (no full-upgrade), keep existing config files, verify Apache
# and every enabled vhost afterwards. No reboot here.
set -euo pipefail
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BK="/var/backups/r11-apache2-$STAMP.tgz"
echo '===BACKUP==='
sudo tar -czf "$BK" -C /etc apache2
sudo tar -czf "/var/backups/r11-apt-state-$STAMP.tgz" -C / var/lib/dpkg/status etc/apt
echo "APACHE_BACKUP=$BK"
names="$(sudo apache2ctl -S 2>/dev/null | grep -Eo '(namevhost|alias) [^ ]+' | awk '{print $2}' | sort -u | tr '\n' ' ')"
echo "VHOSTS=$names"
check_sites() {
  for n in $names; do
    code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 --resolve "$n:443:127.0.0.1" "https://$n/" 2>/dev/null || true)"
    printf '%s=%s ' "$n" "$code"
  done
  echo
}
echo '===BEFORE==='
check_sites
apache2 -v | head -1
echo '===APPLY==='
PKGS="$(apt list --upgradable 2>/dev/null | tail -n +2 | grep -- '-security' | cut -d/ -f1 | tr '\n' ' ')"
echo "PKGS($(echo $PKGS | wc -w))"
sudo DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l apt-get install -y -q --only-upgrade \
  -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold $PKGS 2>&1 | grep -E '^(Setting up|Removing|E:|W:)' | tail -n 120
echo '===AFTER==='
apache2 -v | head -1
sudo apache2ctl -t
systemctl is-active apache2 mariadb netfilter-persistent docker
check_sites
echo "SECURITY_LEFT=$(apt list --upgradable 2>/dev/null | tail -n +2 | grep -c -- '-security' || true)"
echo "BROKEN=$(sudo dpkg --audit | wc -l)"
test -f /var/run/reboot-required && echo 'REBOOT_REQUIRED=yes' || echo 'REBOOT_REQUIRED=no'
sudo iptables -S INPUT | head -3
echo '===DONE==='
