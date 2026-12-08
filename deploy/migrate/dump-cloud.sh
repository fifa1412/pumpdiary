#!/usr/bin/env bash
# Dump the data to move off Supabase Cloud. Run on a dev machine with Docker.
#
# Usage: deploy/migrate/dump-cloud.sh [out-dir]   (default ~/pumpdiary-migration)
#
# Reads SUPABASE_DB_URL from .env.local. The URL goes to the container through
# the environment, never on a command line or in the output.
#
# Produces:
#   auth.sql      data of auth.users and auth.identities (sessions are not
#                 moved: everyone signs in once more after the switch)
#   public.sql    data of every table in the public schema
#   counts.txt    row counts, to compare after the restore
# The schema itself is not dumped: the server is built from
# supabase/migrations/, then this data is loaded on top.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OUT=${1:-$HOME/pumpdiary-migration}
PG_IMAGE=postgres:17-alpine

DBURL=$(grep '^SUPABASE_DB_URL=' "$ROOT/.env.local" | cut -d= -f2- | tr -d '"'"'"'\r')
if [ -z "$DBURL" ]; then
  echo "SUPABASE_DB_URL is missing from .env.local" >&2
  exit 1
fi
export DBURL

mkdir -p "$OUT"
chmod 700 "$OUT"

run_pg() {
  docker run --rm -i -e DBURL "$PG_IMAGE" sh -c "$1"
}

echo "Dumping auth users..."
run_pg 'pg_dump "$DBURL" --data-only --no-owner --no-privileges \
  --table=auth.users --table=auth.identities' \
  | grep -v '^SET transaction_timeout' > "$OUT/auth.sql"

echo "Dumping public schema data..."
run_pg 'pg_dump "$DBURL" --data-only --no-owner --no-privileges --schema=public' \
  | grep -v '^SET transaction_timeout' > "$OUT/public.sql"

echo "Counting rows..."
run_pg 'psql "$DBURL" -X -q -A -t -v ON_ERROR_STOP=1' < "$(dirname "$0")/count-rows.sql" > "$OUT/counts.txt"

chmod 600 "$OUT"/*
echo "Done. Files in $OUT:"
ls -l "$OUT"
