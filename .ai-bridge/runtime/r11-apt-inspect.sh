#!/usr/bin/env bash
# Read-only: where do noble (24.04) sources come from, and what do jammy-only security updates look like.
set -u
echo '===RELEASE==='
lsb_release -ds 2>/dev/null; cat /etc/os-release | grep VERSION_CODENAME
echo '===SOURCES==='
grep -rnE '^[^#].*(noble|jammy)' /etc/apt/sources.list /etc/apt/sources.list.d/ 2>/dev/null
ls -la /etc/apt/sources.list.d/
echo '===PINS==='
ls -la /etc/apt/preferences.d/ 2>/dev/null; cat /etc/apt/preferences.d/* 2>/dev/null | head -40
echo '===INSTALLED_FROM_NOBLE==='
apt-cache policy apache2 openssh-server libc6 docker-ce containerd.io 2>/dev/null | grep -E '^[a-z]|Installed|Candidate'
echo '===UNATTENDED_ORIGINS==='
grep -A8 'Allowed-Origins' /etc/apt/apt.conf.d/50unattended-upgrades | grep -v '^\s*//'
echo '===UNATTENDED_DRYRUN==='
sudo unattended-upgrade --dry-run -v 2>&1 | grep -E 'Packages that will be upgraded|Allowed origins|No packages' | head -5
echo '===REBOOT_PKGS==='
cat /var/run/reboot-required.pkgs 2>/dev/null
