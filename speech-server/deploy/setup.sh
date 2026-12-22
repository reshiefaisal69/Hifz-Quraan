#!/usr/bin/env bash
# Installs the Hifz Quraan speech server on Ubuntu 24.04 (for example Oracle
# Cloud's free Ampere A1 server). Run as root, from this folder:
#
#   sudo SPEECH_TOKEN='your-long-random-token' ./deploy/setup.sh
#
# Optional: MODEL_ID (a Hugging Face Whisper model; default below).
# On a new server, apt may be busy with updates for a few minutes: it waits.
# Safe to run again: it updates the code and keeps the converted model unless
# MODEL_ID changes.
set -euo pipefail

: "${SPEECH_TOKEN:?Set SPEECH_TOKEN to a long random value (the same one goes in Vercel).}"
if [ "${#SPEECH_TOKEN}" -lt 16 ] || [ "$SPEECH_TOKEN" = "CHANGE_ME" ]; then
  echo "SPEECH_TOKEN must be a long random value (at least 16 characters)." >&2
  exit 1
fi
MODEL_ID="${MODEL_ID:-uoseftalaat/whisper-small-final-v2}"
SRC="$(cd "$(dirname "$0")/.." && pwd)"
APP=/opt/hifz-speech
export DEBIAN_FRONTEND=noninteractive

echo "== Installing packages"
apt-get -o DPkg::Lock::Timeout=900 update -q
apt-get -o DPkg::Lock::Timeout=900 install -y -q python3-venv python3-pip caddy curl iptables-persistent

echo "== Installing the speech server in $APP"
id hifz >/dev/null 2>&1 || useradd --system --home-dir "$APP" --shell /usr/sbin/nologin hifz
mkdir -p "$APP"
install -m 644 "$SRC/app.py" "$SRC/convert_model.py" "$SRC/requirements.txt" "$SRC/requirements-convert.txt" "$APP/"
[ -d "$APP/venv" ] || python3 -m venv "$APP/venv"
"$APP/venv/bin/pip" install -q --upgrade pip
"$APP/venv/bin/pip" install -q -r "$APP/requirements.txt"

if [ ! -f "$APP/model/model.bin" ] || [ "$(cat "$APP/model/.source" 2>/dev/null)" != "$MODEL_ID" ]; then
  echo "== Converting $MODEL_ID (one time; this takes a while)"
  python3 -m venv "$APP/convert-venv"
  "$APP/convert-venv/bin/pip" install -q --upgrade pip
  "$APP/convert-venv/bin/pip" install -q -r "$APP/requirements-convert.txt"
  HF_HOME="$APP/.convert-cache" "$APP/convert-venv/bin/python" "$APP/convert_model.py" "$MODEL_ID" "$APP/model"
  # The converter and its download aren't needed any more.
  rm -rf "$APP/convert-venv" "$APP/.convert-cache"
fi
chown -R hifz:hifz "$APP"

echo "== Settings"
umask 077
cat > /etc/hifz-speech.env <<ENV
SPEECH_TOKEN=$SPEECH_TOKEN
MODEL_DIR=$APP/model
MODEL_NAME=$MODEL_ID
CPU_THREADS=$(nproc)
BEAM_SIZE=1
MAX_WAITING=2
ENV
chown root:hifz /etc/hifz-speech.env
chmod 640 /etc/hifz-speech.env
umask 022

echo "== Starting the service"
install -m 644 "$SRC/deploy/hifz-speech.service" /etc/systemd/system/hifz-speech.service
systemctl daemon-reload
systemctl enable hifz-speech
systemctl restart hifz-speech

echo "== HTTPS address (Caddy gets a free certificate for <ip>.sslip.io)"
PUBLIC_IP="$(curl -fsS https://checkip.amazonaws.com | tr -d '[:space:]')"
DOMAIN="${PUBLIC_IP//./-}.sslip.io"
cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
	request_body {
		max_size 1MB
	}
	reverse_proxy 127.0.0.1:8000
}
CADDY
systemctl enable caddy
systemctl restart caddy

echo "== Opening ports 80 and 443 in the server's own firewall"
iptables -C INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT 2>/dev/null \
  || iptables -I INPUT 1 -p tcp -m multiport --dports 80,443 -j ACCEPT
netfilter-persistent save >/dev/null 2>&1 || true

echo "https://$DOMAIN" > "$APP/URL"
echo
echo "Done. Speech server address: https://$DOMAIN"
echo "Check it in a browser: https://$DOMAIN/healthz (it says ok once the model is loaded)."
echo "In Vercel, set SPEECH_SERVER_URL=https://$DOMAIN and SPEECH_SERVER_TOKEN to the same token."
