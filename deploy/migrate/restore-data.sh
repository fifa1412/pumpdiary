#!/usr/bin/env bash
# Load the data dumped by dump-cloud.sh into the self-hosted database.
# Run on the server from the repo root, after apply-migrations.sh.
#
# Usage: deploy/migrate/restore-data.sh <dump-dir> [supabase-dir]
#
# Everything runs in one transaction: on any error nothing is kept.
# Triggers and FK checks are off during the load (session_replication_role =
# replica), so the new-user trigger does not create duplicate profiles and
# rows can load in any order. Public tables are emptied first, because some
# migrations insert rows of their own.
set -euo pipefail

DUMP=${1:?dump dir with auth.sql and public.sql}
SUPA=${2:-/opt/stacks/pumpdiary-supabase}
HERE=$(cd "$(dirname "$0")" && pwd)

DB_CONTAINER=${PD_DB_CONTAINER:-pumpdiary-db}

PGPASSWORD=$(grep '^POSTGRES_PASSWORD=' "$SUPA/.env" | cut -d= -f2-)
export PGPASSWORD

psql_db() {
  docker exec -i -e PGPASSWORD "$DB_CONTAINER" \
    psql -h 127.0.0.1 -U supabase_admin -d postgres -X -q -v ON_ERROR_STOP=1 "$@"
}

{
  echo "begin;"
  echo "set session_replication_role = replica;"
  cat <<'SQL'
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('truncate table public.%I cascade', t.tablename);
  end loop;
end
$$;
SQL
  cat "$DUMP/auth.sql"
  cat "$DUMP/public.sql"
  echo "set session_replication_role = origin;"
  echo "commit;"
} | psql_db

echo "Data loaded. Row counts on this server:"
psql_db -A -t < "$HERE/count-rows.sql" | tee "$DUMP/counts-server.txt"

if [ -f "$DUMP/counts.txt" ]; then
  echo
  echo "Differences from the cloud counts (storage.objects is filled later by copy-storage.mjs):"
  diff "$DUMP/counts.txt" "$DUMP/counts-server.txt" || true
fi
