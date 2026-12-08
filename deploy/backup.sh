#!/usr/bin/env bash
# Nightly backup of the self-hosted database and Storage files.
#
# Usage: deploy/backup.sh [supabase-dir] [backup-dir]
#   defaults: /opt/supabase  /var/backups/pumpdiary
#
# Cron example (03:30 every night):
#   30 3 * * * /opt/pumpdiary/deploy/backup.sh >> /var/log/pumpdiary-backup.log 2>&1
#
# Keeps KEEP_DAYS (default 14) days. These copies live on the same machine:
# also copy the backup dir somewhere else (another server, object storage).
set -euo pipefail

SUPA=${1:-/opt/supabase}
DEST=${2:-/var/backups/pumpdiary}
KEEP_DAYS=${KEEP_DAYS:-14}
STAMP=$(date +%Y%m%d-%H%M%S)

mkdir -p "$DEST"
chmod 700 "$DEST"

PGPASSWORD=$(grep '^POSTGRES_PASSWORD=' "$SUPA/.env" | cut -d= -f2-)
export PGPASSWORD

# Custom format: restore with pg_restore, one schema or table at a time if needed.
docker exec -e PGPASSWORD supabase-db \
  pg_dump -h 127.0.0.1 -U supabase_admin -d postgres -Fc \
  > "$DEST/db-$STAMP.dump"

tar -C "$SUPA/volumes" -czf "$DEST/storage-$STAMP.tar.gz" storage

chmod 600 "$DEST"/*-"$STAMP".*
find "$DEST" -type f \( -name 'db-*.dump' -o -name 'storage-*.tar.gz' \) -mtime +"$KEEP_DAYS" -delete

echo "$(date -Is) backup ok: $(du -sh "$DEST"/db-"$STAMP".dump "$DEST"/storage-"$STAMP".tar.gz | awk '{print $1}' | paste -sd' ')"
