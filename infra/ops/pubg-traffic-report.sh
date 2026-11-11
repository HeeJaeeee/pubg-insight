#!/usr/bin/env bash
# Request-level traffic report for pubginsight.com from the shared Apache access log (GoAccess).
# Replaces the Cloudflare edge Traffic tab once the zone is DNS-only. Run on the OCI host.
# Usage: pubg-traffic-report.sh [OUT_HTML]   (default /tmp/pubg-traffic.html, covers all retained logs)
set -euo pipefail
OUT=${1:-/tmp/pubg-traffic.html}
LOGDIR=/var/log/apache2
{ sudo sh -c "zcat -f $LOGDIR/other_vhosts_access.log.*.gz 2>/dev/null; cat $LOGDIR/other_vhosts_access.log.1 $LOGDIR/other_vhosts_access.log 2>/dev/null"; } \
  | grep -E '^(www\.)?pubginsight\.com:' | grep -vE '^[^ ]+ (127\.0\.0\.1|::1) ' \
  | goaccess - --log-format=VCOMBINED --no-query-string -o "$OUT" >/dev/null
echo "$OUT"
