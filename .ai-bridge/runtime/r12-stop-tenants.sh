#!/usr/bin/env bash
# Stop the abandoned tteokppong_rc and dosu projects and keep them from coming back on reboot.
# Containers are stopped and removed; volumes, images and project files are KEPT (reversible).
set -u
record="/var/tmp/r12-tenants-$(date -u +%Y%m%dT%H%M%SZ).txt"
echo '===BEFORE==='
for prefix in tteokppong_rc dosu; do
  ids="$(sudo docker ps -aq --filter "name=^${prefix}")"
  [ -z "$ids" ] && { echo "$prefix: none"; continue; }
  sudo docker inspect $ids --format '{{.Name}}|{{.State.Status}}|{{.HostConfig.RestartPolicy.Name}}|{{index .Config.Labels "com.docker.compose.project"}}|{{index .Config.Labels "com.docker.compose.project.working_dir"}}|{{range .Mounts}}{{.Type}}:{{.Name}}{{.Source}}->{{.Destination}} {{end}}' | tee -a "$record"
done
echo "RECORD=$record"
echo '===SYSTEMD==='
systemctl list-units --all --no-pager --plain 2>/dev/null | grep -Ei 'tteok|dosu' || echo 'no systemd units'
sudo crontab -l 2>/dev/null | grep -Ei 'tteok|dosu' || echo 'no root cron'
crontab -l 2>/dev/null | grep -Ei 'tteok|dosu' || echo 'no user cron'
echo '===STOP==='
for prefix in tteokppong_rc dosu; do
  ids="$(sudo docker ps -aq --filter "name=^${prefix}")"
  [ -z "$ids" ] && continue
  # disable restart first so nothing restarts on the coming host reboot, then stop + remove containers
  sudo docker update --restart=no $ids >/dev/null
  sudo docker stop $ids >/dev/null
  sudo docker rm $ids >/dev/null
  echo "$prefix: stopped+removed $(echo $ids | wc -w)"
done
echo '===AFTER==='
sudo docker ps --format '{{.Names}}|{{.Status}}' | sort
echo "VOLUMES=$(sudo docker volume ls -q | grep -Ei 'tteok|dosu' | tr '\n' ' ')"
sudo ss -ltnp | awk '{print $4}' | grep -E '^(0\.0\.0\.0|\[::\]|\*):' | sort -u | tr '\n' ' '; echo
curl -sS -o /dev/null -w 'pubginsight=%{http_code}\n' --max-time 20 https://pubginsight.com/health/ready
echo '===DONE==='
