#!/usr/bin/env bash
# Pulls the latest code from GitHub, rebuilds, and restarts PrepNest. Run as root on the server:
#   sudo bash /opt/prepnest/deploy/update.sh
# Learners' data is never touched. The site is unavailable for a few seconds at the restart.
set -euo pipefail
cd /opt/prepnest
runuser -u prepnest -- git pull --ff-only
runuser -u prepnest -- npm ci --no-audit --no-fund
runuser -u prepnest -- npm run build
systemctl restart prepnest
echo "Updated. Logs: journalctl -u prepnest -f"
