#!/usr/bin/env bash
# Stop the abandoned instagram-clone compose project. Containers are removed (docker compose down),
# volumes, images and /opt/Instagram files are KEPT, so this is reversible. Nothing is deleted.
set -euo pipefail
P=instagram-clone
echo '===BEFORE==='
sudo docker ps -a --filter "label=com.docker.compose.project=$P" --format '{{.Names}}|{{.Status}}|{{.Ports}}'
echo "VOLUMES=$(sudo docker volume ls -q --filter "label=com.docker.compose.project=$P" | tr '\n' ' ')"
echo "NETWORKS=$(sudo docker network ls -q --filter "label=com.docker.compose.project=$P" | wc -l)"
# anything outside the project attached to its networks?
for n in $(sudo docker network ls --filter "label=com.docker.compose.project=$P" --format '{{.Name}}'); do
  others="$(sudo docker network inspect "$n" --format '{{range .Containers}}{{.Name}} {{end}}' | tr ' ' '\n' | grep -v "^$P-" | grep -v '^$' || true)"
  echo "NET $n foreign=[${others}]"
done
sudo docker inspect $(sudo docker ps -aq --filter "label=com.docker.compose.project=$P") --format '{{.Name}} {{range .Mounts}}{{.Type}}:{{.Name}}{{.Source}}->{{.Destination}} {{end}}' > "/var/tmp/r11-instagram-mounts-$(date -u +%Y%m%dT%H%M%SZ).txt" 2>/dev/null || true
echo '===STOP==='
# stop app tier first, then data tier; `down` without -v keeps named volumes
for dir in /opt/Instagram/releases/20260808-092353-264aac8e /opt/Instagram/releases/20260728-142626-a853e2bf; do
  sudo docker compose -p "$P" --project-directory "$dir/infrastructure/compose" -f "$dir/infrastructure/compose/compose.yaml" -f "$dir/infrastructure/live/compose-arm64.yaml" down --remove-orphans 2>&1 | tail -n 30 || true
done
# anything still left (started from another release dir): stop + remove containers only
left="$(sudo docker ps -aq --filter "label=com.docker.compose.project=$P")"
if [ -n "$left" ]; then sudo docker stop $left >/dev/null; sudo docker rm $left >/dev/null; fi
echo '===AFTER==='
echo "CONTAINERS_LEFT=$(sudo docker ps -aq --filter "label=com.docker.compose.project=$P" | wc -l)"
echo "VOLUMES_KEPT=$(sudo docker volume ls -q --filter "label=com.docker.compose.project=$P" | wc -l)"
free -m | head -2
sudo ss -ltnp | awk '{print $4}' | grep -E '^(0\.0\.0\.0|\[::\]|\*):' | sort -u | tr '\n' ' '; echo
echo '===OTHERS_STILL_UP==='
sudo docker ps --format '{{.Names}}|{{.Status}}' | sort
curl -sS -o /dev/null -w 'pubginsight=%{http_code}\n' --max-time 20 https://pubginsight.com/health/ready
echo '===DONE==='
