#!/usr/bin/env bash
# /etc/resolv.conf points at systemd-resolved's stub, but the package is not installed, so after the
# reboot nothing resolves (host and containers). Bootstrap with the OCI resolver, reinstall
# systemd-resolved (Ubuntu default; install only), then let the app containers pick up DNS.
set -euo pipefail
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
sudo cp -P /etc/resolv.conf "/var/backups/resolv.conf.symlink-before-r14-$STAMP"
sudo rm -f /etc/resolv.conf
printf 'nameserver 169.254.169.254\nsearch vcn.oraclevcn.com\n' | sudo tee /etc/resolv.conf >/dev/null
getent hosts archive.ubuntu.com ports.ubuntu.com | head -2
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -q -o Dpkg::Options::=--force-confold systemd-resolved 2>&1 | grep -E '^(Setting up|Unpacking|E:)' || true
sudo systemctl enable --now systemd-resolved
# the package restores the stub symlink; make sure of it
if [ ! -L /etc/resolv.conf ]; then sudo ln -sf ../run/systemd/resolve/stub-resolv.conf /etc/resolv.conf; fi
ls -l /etc/resolv.conf
resolvectl status | grep -E 'Current DNS|DNS Servers' | head -3
getent hosts api.pubg.com | head -1
getent hosts pubginsight.com | head -1

cd /opt/pubg-insight
sudo systemctl restart docker
for i in $(seq 1 90); do
  w="$(sudo docker inspect pubg-insight-web-1 --format '{{.State.Health.Status}}' 2>/dev/null || true)"
  a="$(sudo docker inspect pubg-insight-api-1 --format '{{.State.Health.Status}}' 2>/dev/null || true)"
  [ "$w" = healthy ] && [ "$a" = healthy ] && break
  sleep 2
done
echo "web=$w api=$a"
sudo docker exec pubg-insight-api-1 /app/.venv/bin/python -c 'import socket; print("API_DNS", socket.gethostbyname("api.pubg.com"))'
sudo docker exec pubg-insight-worker-1 /app/.venv/bin/python -c 'import socket; print("WORKER_DNS", socket.gethostbyname("api.pubg.com"))'
sudo docker ps --format '{{.Names}}|{{.Status}}'
echo "CADDY=$(systemctl is-enabled caddy 2>/dev/null)/$(systemctl is-active caddy 2>/dev/null)"
systemctl restart heefarm-discord-bot || true
sleep 8
echo "BOT=$(systemctl is-active heefarm-discord-bot)"
echo '===DNS_FIX_DONE==='
