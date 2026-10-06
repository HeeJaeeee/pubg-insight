#!/usr/bin/env bash
# Round 14 host cleanup (user-requested):
# - dosu: configuration only (Apache vhosts, TLS certificate, /etc/dosu). Data kept:
#   /opt/dosu-securities, /var/www/dosu, dosu images, /var/lib|log/dosu-download-gate.
# - tteokppong + instagram-clone: data deleted (volumes, images, archives, project files).
#   docker_* volumes are tteokppong's first compose project (infra/docker, same Caddy api:4000/admin:3000 routes).
# - Nothing else is touched (Minecraft 25565/25575/8192, vanillatalk 3002, other vhosts).
set -uo pipefail
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
LOG="/var/tmp/r14-host-cleanup-$STAMP.txt"
exec > >(tee -a "$LOG") 2>&1

vhosts() {
  for h in crocodilo.p-e.kr heefarm.kro.kr nigayga.kro.kr pubg2017.kro.kr pubginsight.com vanillatalk.kro.kr vanillatalk.p-e.kr vanillawiki.p-e.kr winkku.kro.kr dosuvirtual.kro.kr; do
    c="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 --resolve "$h:443:127.0.0.1" "https://$h/" 2>/dev/null || echo ERR)"
    echo "$h $c"
  done
}

echo '===VHOSTS_BEFORE==='; vhosts | tee /tmp/r14-vh-before.txt

echo '===GUARD==='
for v in $(sudo docker volume ls -q | grep -E '^(tteokppong_rc_|docker_|instagram-clone_)'); do
  n="$(sudo docker ps -aq --filter volume="$v" | wc -l)"
  echo "$v users=$n"
  if [ "$n" != 0 ]; then echo "ABORT: $v is in use" >&2; exit 1; fi
done

echo '===DOSU_CONFIG==='
sudo tar -czf "/var/backups/r14-dosu-config-$STAMP.tgz" \
  /etc/apache2/sites-available/dosuvirtual.kro.kr.conf \
  /etc/apache2/sites-available/dosuvirtual.kro.kr-le-ssl.conf \
  /etc/dosu \
  /etc/letsencrypt/renewal/dosuvirtual.kro.kr.conf \
  /etc/letsencrypt/live/dosuvirtual.kro.kr \
  /etc/letsencrypt/archive/dosuvirtual.kro.kr 2>/dev/null
echo "DOSU_CONFIG_BACKUP=/var/backups/r14-dosu-config-$STAMP.tgz ($(sudo stat -c %s "/var/backups/r14-dosu-config-$STAMP.tgz") bytes)"
sudo a2dissite -q dosuvirtual.kro.kr-le-ssl dosuvirtual.kro.kr
if sudo apache2ctl -t; then
  sudo systemctl reload apache2
  sudo rm -f /etc/apache2/sites-available/dosuvirtual.kro.kr.conf /etc/apache2/sites-available/dosuvirtual.kro.kr-le-ssl.conf
  sudo certbot delete --cert-name dosuvirtual.kro.kr --non-interactive 2>&1 | tail -n 2
  sudo rm -rf /etc/dosu
  echo DOSU_CONFIG=removed
else
  sudo a2ensite -q dosuvirtual.kro.kr dosuvirtual.kro.kr-le-ssl
  echo 'ABORT: apache configtest failed; dosu vhosts re-enabled' >&2
  exit 1
fi

echo '===TTEOKPPONG_DATA==='
for v in $(sudo docker volume ls -q | grep -E '^(tteokppong_rc_|docker_)'); do sudo docker volume rm "$v" >/dev/null && echo "volume removed: $v"; done
for i in $(sudo docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '^tteokppong-'); do sudo docker rmi "$i" >/dev/null && echo "image removed: $i"; done
sudo rm -f /home/ubuntu/tteokppong-*.tar && echo 'archives removed: /home/ubuntu/tteokppong-*.tar'
sudo find /home/ubuntu -maxdepth 1 -iname 'tteokppong*' -print

echo '===INSTAGRAM_DATA==='
for v in $(sudo docker volume ls -q | grep -E '^instagram-clone_'); do sudo docker volume rm "$v" >/dev/null && echo "volume removed: $v"; done
for i in $(sudo docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '^instagram-clone-'); do sudo docker rmi "$i" >/dev/null && echo "image removed: $i"; done
sudo rm -rf /opt/Instagram && echo 'project files removed: /opt/Instagram'

echo '===SHARED_BASE_IMAGES (only if unused) ==='
for i in louislam/uptime-kuma:2 caddy:2.10 chrislusf/seaweedfs; do
  ids="$(sudo docker images -q "$i")"
  for id in $ids; do
    if [ "$(sudo docker ps -aq --filter ancestor="$id" | wc -l)" = 0 ]; then sudo docker rmi "$id" >/dev/null 2>&1 && echo "image removed: $i ($id)"; fi
  done
done
sudo docker image prune -f | tail -n 1

echo '===VHOSTS_AFTER==='; vhosts | tee /tmp/r14-vh-after.txt
echo '===VHOST_DIFF (only dosu expected) ==='; diff /tmp/r14-vh-before.txt /tmp/r14-vh-after.txt || true
rm -f /tmp/r14-vh-before.txt /tmp/r14-vh-after.txt
echo '===REMAINING==='
sudo docker volume ls -q | tr '\n' ' '; echo
sudo docker images --format '{{.Repository}}:{{.Tag}}' | sort | tr '\n' ' '; echo
df -h / | sed -n 2p
curl -sS -o /dev/null -w 'pubginsight_ready=%{http_code}\n' --max-time 20 https://pubginsight.com/health/ready
echo "LOG=$LOG"
echo '===CLEANUP_DONE==='
