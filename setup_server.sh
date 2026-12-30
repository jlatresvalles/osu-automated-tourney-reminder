#!/usr/bin/env bash
# Sets the bot up on a small Ubuntu server. server.py runs this for you.
# The bot starts at boot and restarts after a crash.
set -euo pipefail
BOT_FOLDER="$(cd "$(dirname "$0")" && pwd)"
export DEBIAN_FRONTEND=noninteractive

# Use 1 GB of disk as spare memory
if [ ! -f /swapfile ]; then
  echo "Adding spare memory"
  sudo dd if=/dev/zero of=/swapfile bs=1M count=1024 status=none
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  echo "/swapfile none swap sw 0 0" | sudo tee -a /etc/fstab >/dev/null
fi
sudo swapon /swapfile 2>/dev/null || true

# Ubuntu's own Node.js is too old, so get it from NodeSource
NODE_VERSION="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [ "$NODE_VERSION" -lt 22 ]; then
  echo "Installing Node.js. This can take several minutes on a small server."
  curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/nodesource.sh
  sudo -E bash /tmp/nodesource.sh >/dev/null
  sudo -E apt-get -o DPkg::Lock::Timeout=600 install -y -qq nodejs >/dev/null
fi

# Tesseract reads the words in images
if ! command -v tesseract >/dev/null; then
  echo "Installing the image reader"
  sudo -E apt-get -o DPkg::Lock::Timeout=600 update -qq
  sudo -E apt-get -o DPkg::Lock::Timeout=600 install -y -qq tesseract-ocr >/dev/null
fi

echo "Installing the bot's packages"
cd "$BOT_FOLDER"
npm ci --omit=dev --no-audit --no-fund --silent

sudo tee /etc/systemd/system/tournamentbot.service >/dev/null <<UNIT
[Unit]
Description=osu! tournament Discord bot
Wants=network-online.target
After=network-online.target
[Service]
User=$(id -un)
WorkingDirectory=$BOT_FOLDER
Environment=NODE_OPTIONS=--max-old-space-size=160
ExecStart=$(command -v node) bot.js
Restart=always
RestartSec=30
[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable -q tournamentbot.service
sudo systemctl restart tournamentbot.service
echo "The bot is starting."
