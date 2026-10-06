#!/usr/bin/env bash
# Simulate installing only packages whose candidate comes from noble-security; list removals.
set -u
PKGS="$(apt list --upgradable 2>/dev/null | tail -n +2 | grep -- '-security' | cut -d/ -f1 | tr '\n' ' ')"
echo "SECURITY_PKGS($(echo $PKGS | wc -w))=$PKGS"
printf '%s' "$PKGS" > /tmp/r11-security-pkgs.txt
sudo apt-get -s install --only-upgrade $PKGS 2>&1 | grep -E '^(Remv|Inst)' | awk '{print $1}' | sort | uniq -c
echo '---REMOVALS---'
sudo apt-get -s install --only-upgrade $PKGS 2>&1 | grep -E '^Remv' | awk '{print $2}'
echo '---NEW (not upgrades)---'
sudo apt-get -s install --only-upgrade $PKGS 2>&1 | grep -E '^Inst' | grep -v '\[' | awk '{print $2}' | tr '\n' ' '; echo
echo '---SUMMARY---'
sudo apt-get -s install --only-upgrade $PKGS 2>&1 | grep -E 'upgraded,|^E:'
echo '---MARIADB/IPTABLES USE---'
systemctl is-active mariadb mysql netfilter-persistent 2>/dev/null
sudo ss -ltnp 2>/dev/null | grep -E ':3306 ' || echo 'no mysql listener'
