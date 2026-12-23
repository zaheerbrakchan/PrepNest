#!/usr/bin/env bash
# One-time setup of PrepNest on a fresh Ubuntu 22.04 / 24.04 server (2 GB RAM or more).
# Installs Node.js 22, PostgreSQL, and Caddy (HTTPS), then builds and starts the app as a service.
#
# Run as root on the server:
#   bash setup-server.sh git@github.com:<you>/<repo>.git
#
# Safe to run again: it skips what is already done (it never touches existing data or .env.local).
set -euo pipefail

REPO="${1:?Usage: bash setup-server.sh <GitHub repository URL>}"
APP_DIR=/opt/prepnest
IP="${PUBLIC_IP:-$(curl -4 -fsS https://api.ipify.org || hostname -I | awk '{print $1}')}"
# Free HTTPS without buying a domain: 1.2.3.4 -> 1-2-3-4.sslip.io always points back to this server.
HOST="${IP//./-}.sslip.io"
say() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }

[ "$(id -u)" = 0 ] || { echo "Run this as root: sudo bash setup-server.sh ..."; exit 1; }

say "Adding 2 GB swap (the build needs memory)"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "Installing PostgreSQL, Git and the firewall"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git ufw openssl postgresql debian-keyring debian-archive-keyring apt-transport-https gnupg

say "Installing Node.js 22"
if ! node -v 2>/dev/null | grep -q '^v22'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

say "Installing Caddy (web server with automatic HTTPS)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' -o /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

say "Creating the app user"
id prepnest >/dev/null 2>&1 || useradd --system --create-home --home-dir /home/prepnest --shell /bin/bash prepnest
runuser -u prepnest -- bash -c 'mkdir -p ~/.ssh && chmod 700 ~/.ssh
  [ -f ~/.ssh/id_ed25519 ] || ssh-keygen -q -t ed25519 -N "" -f ~/.ssh/id_ed25519 -C prepnest-server
  ssh-keyscan -t ed25519 github.com 2>/dev/null >> ~/.ssh/known_hosts; sort -u -o ~/.ssh/known_hosts ~/.ssh/known_hosts'

say "Getting the code"
if [ ! -d "$APP_DIR/.git" ]; then
  if [[ "$REPO" == git@* ]]; then
    echo "Add this key to GitHub: your repository -> Settings -> Deploy keys -> Add deploy key (read-only is fine):"
    echo
    cat /home/prepnest/.ssh/id_ed25519.pub
    echo
    read -rp "Press Enter once the key is added... "
  fi
  mkdir -p "$APP_DIR" && chown prepnest: "$APP_DIR"
  runuser -u prepnest -- git clone "$REPO" "$APP_DIR"
fi

say "Creating the database and the settings file"
runuser -u postgres -- psql -tAc "select 1 from pg_roles where rolname='prepnest'" | grep -q 1 || runuser -u postgres -- psql -qc "create user prepnest"
runuser -u postgres -- psql -tAc "select 1 from pg_database where datname='prepnest'" | grep -q 1 || runuser -u postgres -- psql -qc "create database prepnest owner prepnest"
runuser -u postgres -- psql -d prepnest -qc "create extension if not exists pgcrypto"
if [ ! -f "$APP_DIR/.env.local" ]; then
  DB_PASS="$(openssl rand -hex 24)"
  runuser -u postgres -- psql -qc "alter user prepnest with password '$DB_PASS'"
  cat > "$APP_DIR/.env.local" <<ENV
# Created by deploy/setup-server.sh. Keep this file private. Add OPENAI_API_KEY=... here to switch on the tutor.
DATABASE_URL=postgresql://prepnest:${DB_PASS}@localhost:5432/prepnest?sslmode=disable
SESSION_SECRET=$(openssl rand -hex 48)
ENV
  chown prepnest: "$APP_DIR/.env.local" && chmod 600 "$APP_DIR/.env.local"
fi

say "Installing packages and building (takes a few minutes)"
runuser -u prepnest -- bash -c "cd $APP_DIR && npm ci --no-audit --no-fund && npm run build"

say "Starting PrepNest as a service"
cat > /etc/systemd/system/prepnest.service <<UNIT
[Unit]
Description=PrepNest
After=network.target postgresql.service
Requires=postgresql.service

[Service]
User=prepnest
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm start -- -H 127.0.0.1 -p 3000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now prepnest
systemctl restart prepnest

say "Setting up HTTPS at https://$HOST"
cat > /etc/caddy/Caddyfile <<CADDY
# PrepNest. https://$HOST gets a free certificate automatically.
$HOST {
	encode gzip
	reverse_proxy 127.0.0.1:3000
}

# Typing the bare IP address sends people to the HTTPS address.
http://$IP {
	redir https://$HOST{uri}
}
CADDY
systemctl reload caddy || systemctl restart caddy

if [ -f /etc/iptables/rules.v4 ]; then
  # Oracle Cloud images manage their own iptables rules; opening 80/443 there is a manual step (see DEPLOY.md).
  say "Firewall: keeping this server's own iptables rules (make sure ports 80 and 443 are open)"
else
  say "Opening the firewall (SSH, HTTP, HTTPS only)"
  ufw allow OpenSSH >/dev/null
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw --force enable >/dev/null
fi

say "Daily database backup (kept 14 days in /var/backups/prepnest)"
cat > /etc/cron.daily/prepnest-backup <<'BACKUP'
#!/bin/sh
mkdir -p /var/backups/prepnest
runuser -u postgres -- pg_dump -Fc prepnest > /var/backups/prepnest/prepnest-$(date +%F).dump
find /var/backups/prepnest -name '*.dump' -mtime +14 -delete
BACKUP
chmod 755 /etc/cron.daily/prepnest-backup

say "First start: creating tables and loading the study content (about a minute)"
for _ in $(seq 1 60); do curl -fs -o /dev/null http://127.0.0.1:3000/login && break; sleep 2; done
curl -s -o /dev/null --max-time 300 -X POST -H 'content-type: application/json' -d '{"email":"warmup@local","password":"x"}' http://127.0.0.1:3000/api/auth/login || true

cat <<DONE

PrepNest is live:   https://$HOST
(http://$IP also works and forwards there.)

Sign in as admin:   admin@prepnest.app  /  PrepNest@2026   (you must pick a new password at once)
Then share the link; friends click "Create account".

Update later:       sudo bash $APP_DIR/deploy/update.sh
Logs:               journalctl -u prepnest -f
DONE
