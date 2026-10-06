#!/usr/bin/env bash
# Read-only host inspection (round 11): pending updates, reboot need, instagram-clone projects.
set -u
echo '===UPDATES==='
sudo apt-get update -qq >/dev/null 2>&1 || echo 'apt update failed'
apt list --upgradable 2>/dev/null | tail -n +2 | wc -l
apt list --upgradable 2>/dev/null | tail -n +2 | grep -i -- '-security' | cut -d/ -f1 | tr '\n' ' '; echo
apt list --upgradable 2>/dev/null | tail -n +2 | grep -Ei 'linux-(image|headers|generic)|docker|containerd|openssh|systemd|libc6' | cut -d/ -f1 | tr '\n' ' '; echo
test -f /var/run/reboot-required && echo 'REBOOT_REQUIRED_NOW=yes' || echo 'REBOOT_REQUIRED_NOW=no'
uname -r
echo '===INSTAGRAM==='
sudo docker ps -a --filter name=instagram-clone --format '{{.Names}}|{{.Status}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.project.working_dir"}}|{{.Label "com.docker.compose.project.config_files"}}'
echo '===RESTART_POLICIES==='
for c in $(sudo docker ps -a --filter name=instagram-clone --format '{{.Names}}'); do printf '%s=%s\n' "$c" "$(sudo docker inspect "$c" --format '{{.HostConfig.RestartPolicy.Name}}')"; done
echo '===SYSTEMD==='
systemctl list-units --all --no-pager 2>/dev/null | grep -i insta || echo 'no instagram systemd units'
sudo crontab -l 2>/dev/null | grep -i insta || echo 'no root cron'
crontab -l 2>/dev/null | grep -i insta || echo 'no user cron'
echo '===APACHE==='
grep -ril insta /etc/apache2/sites-enabled 2>/dev/null || echo 'no apache vhost mentions'
echo '===DISK==='
df -h / | tail -1
free -m | head -2
