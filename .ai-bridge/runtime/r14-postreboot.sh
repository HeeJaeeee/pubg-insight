#!/usr/bin/env bash
# After the reboot: wait for PUBG Insight, restart the Minecraft server the way its cron does,
# compare listeners/services/containers with the pre-reboot snapshot, then rescan.
set -u
echo '===WAIT_APP==='
for i in $(seq 1 90); do
  w="$(sudo docker inspect pubg-insight-web-1 --format '{{.State.Health.Status}}' 2>/dev/null)"
  a="$(sudo docker inspect pubg-insight-api-1 --format '{{.State.Health.Status}}' 2>/dev/null)"
  [ "$w" = healthy ] && [ "$a" = healthy ] && break
  sleep 2
done
echo "web=$w api=$a worker=$(sudo docker inspect pubg-insight-worker-1 --format '{{.State.Status}}' 2>/dev/null)"
sudo docker ps --format '{{.Names}}|{{.Image}}|{{.Status}}'

echo '===MINECRAFT_START==='
if ! pgrep -f 'paper-1.21.8-60.jar' >/dev/null; then
  nohup bash /opt/heefarm/start_heefarm.sh >/dev/null 2>&1 &
  echo "started via /opt/heefarm/start_heefarm.sh (same as the 06:01 cron)"
fi
for i in $(seq 1 90); do sudo ss -ltn | grep -q ':25565 ' && break; sleep 3; done
sudo ss -ltn | grep -q ':25565 ' && echo MC_LISTENING || echo MC_NOT_LISTENING_YET

echo '===COMPARE==='
sudo ss -ltn | awk 'NR>1{print $4}' | sort -u > /tmp/r14-listen-after.txt
systemctl list-units --type=service --state=running --no-legend --plain | awk '{print $1}' | sort > /tmp/r14-services-after.txt
sudo docker ps --format '{{.Names}}' | sort > /tmp/r14-containers-after.txt
echo "LISTEN_MISSING=$(comm -23 /var/tmp/r14-listen-before.txt /tmp/r14-listen-after.txt | grep -v ':6010$' | tr '\n' ' ')"
echo "LISTEN_NEW=$(comm -13 /var/tmp/r14-listen-before.txt /tmp/r14-listen-after.txt | tr '\n' ' ')"
echo "SERVICES_MISSING=$(comm -23 /var/tmp/r14-services-before.txt /tmp/r14-services-after.txt | tr '\n' ' ')"
echo "CONTAINERS_MISSING=$(comm -23 /var/tmp/r14-containers-before.txt /tmp/r14-containers-after.txt | tr '\n' ' ')"
echo "FAILED_UNITS=$(systemctl --failed --no-legend --plain | awk '{print $1}' | tr '\n' ' ')"
rm -f /tmp/r14-listen-after.txt /tmp/r14-services-after.txt /tmp/r14-containers-after.txt

echo '===VHOSTS==='
for h in crocodilo.p-e.kr heefarm.kro.kr nigayga.kro.kr pubg2017.kro.kr pubginsight.com vanillatalk.kro.kr vanillatalk.p-e.kr vanillawiki.p-e.kr winkku.kro.kr; do
  echo "$h $(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 --resolve "$h:443:127.0.0.1" "https://$h/" 2>/dev/null || echo ERR)"
done

echo '===RESCAN_OS==='
echo "KERNEL=$(uname -r) BOOT=$(uptime -s)"
test -f /var/run/reboot-required && echo REBOOT_REQUIRED=yes || echo REBOOT_REQUIRED=no
sudo apt-get update -qq >/dev/null 2>&1
echo "UPGRADABLE_TOTAL=$(apt list --upgradable 2>/dev/null | grep -c upgradable)"
echo "UPGRADABLE_SECURITY=$(apt list --upgradable 2>/dev/null | grep -c -- '-security')"
apt list --upgradable 2>/dev/null | grep -- '-security' | cut -d/ -f1 | head -20 | tr '\n' ' '; echo
sudo dpkg --audit && echo DPKG_AUDIT=clean
sudo apache2ctl -t 2>&1 | tail -n 1

echo '===RESCAN_EXPOSURE==='
sudo ss -ltn | awk 'NR>1{print $4}' | grep -E '^(0\.0\.0\.0|\*|\[::\]):' | sort -u | tr '\n' ' '; echo
echo "IPTABLES_INPUT_POLICY=$(sudo iptables -S INPUT | head -1)"
sudo iptables -S INPUT | grep -E 'dport' | head -15

echo '===RESCAN_APP==='
for u in https://pubginsight.com/v2 https://pubginsight.com/health/ready https://pubginsight.com/api/auth/jwks https://pubginsight.com/api/v1/players/steam/kwonyeoungeun; do
  echo "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 30 "$u") $u"
done
printf 'TLS_EXPIRY='; echo | openssl s_client -connect pubginsight.com:443 -servername pubginsight.com 2>/dev/null | openssl x509 -noout -enddate
printf 'BACKUP_TIMER='; systemctl is-active pubg-insight-backup-daily.timer
df -h / | sed -n 2p
free -h | sed -n 2p
echo '===POSTREBOOT_DONE==='
