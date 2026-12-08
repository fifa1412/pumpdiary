#!/usr/bin/env bash
# One-time install of self-hosted Supabase on the server.
#
# Usage: deploy/supabase/setup.sh <app-domain> <api-domain> [target-dir]
#   e.g. deploy/supabase/setup.sh pumpdiary.example.com api.pumpdiary.example.com
#
# Fetches Supabase's docker setup at a pinned commit into target-dir
# (default /opt/supabase), generates fresh secrets and keys, and points the
# URLs at the given domains. It does not start anything.
set -euo pipefail

APP_DOMAIN=${1:?app domain}
API_DOMAIN=${2:?api domain}
TARGET=${3:-/opt/supabase}

# Supabase repo commit the compose file and override were checked against.
SUPABASE_REF=52209c43aa268b30c8b17a81ae427a7db135253f

HERE=$(cd "$(dirname "$0")" && pwd)

if [ -e "$TARGET/.env" ]; then
  echo "$TARGET/.env already exists; refusing to overwrite secrets." >&2
  exit 1
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git -C "$tmp" init -q
git -C "$tmp" remote add origin https://github.com/supabase/supabase.git
git -C "$tmp" config core.sparseCheckout true
echo "docker/" > "$tmp/.git/info/sparse-checkout"
git -C "$tmp" fetch -q --depth 1 origin "$SUPABASE_REF"
git -C "$tmp" checkout -q FETCH_HEAD

mkdir -p "$TARGET"
cp -R "$tmp/docker/." "$TARGET/"
cp "$HERE/docker-compose.override.yml" "$TARGET/docker-compose.override.yml"

cd "$TARGET"
cp .env.example .env
chmod 600 .env

sh utils/generate-keys.sh --update-env > /dev/null
sh utils/add-new-auth-keys.sh --update-env > /dev/null

set_env() {
  local key=$1 value=$2
  if grep -q "^${key}=" .env; then
    KEY=$key VALUE=$value awk 'index($0, ENVIRON["KEY"] "=") == 1 { print ENVIRON["KEY"] "=" ENVIRON["VALUE"]; next } { print }' .env > .env.tmp
    cat .env.tmp > .env
    rm .env.tmp
  else
    echo "${key}=${value}" >> .env
  fi
}

set_env COMPOSE_FILE "docker-compose.yml:docker-compose.override.yml"
set_env SUPABASE_PUBLIC_URL "https://${API_DOMAIN}"
set_env API_EXTERNAL_URL "https://${API_DOMAIN}/auth/v1"
set_env SITE_URL "https://${APP_DOMAIN}"
set_env ADDITIONAL_REDIRECT_URLS ""
# /register signs up with email + password and expects a session right away,
# as on the cloud project: no confirmation email, so no SMTP needed.
set_env DISABLE_SIGNUP "false"
set_env ENABLE_EMAIL_SIGNUP "true"
set_env ENABLE_EMAIL_AUTOCONFIRM "true"
set_env POOLER_TENANT_ID "pumpdiary"
set_env STUDIO_DEFAULT_ORGANIZATION "PumpDiary"
set_env STUDIO_DEFAULT_PROJECT "PumpDiary"

echo "Supabase files are in $TARGET (secrets in $TARGET/.env, mode 600)."
echo "Next: cd $TARGET && docker compose pull && docker compose up -d"
