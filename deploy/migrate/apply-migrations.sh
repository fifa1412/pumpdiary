#!/usr/bin/env bash
# Build the schema on the self-hosted database from supabase/migrations/.
# Run on the server from the repo root, once, on a fresh database.
#
# Usage: deploy/migrate/apply-migrations.sh [supabase-dir]   (default /opt/stacks/pumpdiary-supabase)
#
# Each file runs in its own transaction and the run stops at the first error.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SUPA=${1:-/opt/stacks/pumpdiary-supabase}

DB_CONTAINER=${PD_DB_CONTAINER:-pumpdiary-db}

PGPASSWORD=$(grep '^POSTGRES_PASSWORD=' "$SUPA/.env" | cut -d= -f2-)
export PGPASSWORD

for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "== $(basename "$f")"
  docker exec -i -e PGPASSWORD "$DB_CONTAINER" \
    psql -h 127.0.0.1 -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 --single-transaction \
    < "$f"
done

echo "All migrations applied."
