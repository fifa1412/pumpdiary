# Self-hosting PumpDiary

The app runs on a VPS next to a self-hosted Supabase. The server side
(Docker stacks, reverse proxy, secrets, backups) is kept with the server's
own configuration, outside this repo. This folder holds what the app side
provides.

## App

- Node 24. Build `npm ci && npm run build`, run `node server.js` from the
  standalone output (`.next/standalone`, plus `.next/static` and `public/`
  copied next to it). `PORT` and `HOSTNAME` pick the address.
- Health check: `GET /api/healthz` answers `{"ok":true}` with 200 when the
  Supabase API and the database answer, 503 otherwise.
- Build-time env (inlined into the browser bundle):
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  (an `sb_publishable_...` key), `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
- Runtime env: the three above, plus `YOUTUBE_API_KEY`, `ANTHROPIC_API_KEY`,
  `AI_CREDIT_USD`.

## Supabase

`supabase/` installs Supabase's own docker setup at a pinned commit, with an
override that turns off what the app does not use (Realtime, Edge
Functions, Supavisor). The app uses Auth (email + password, sign-up with
autoconfirm), PostgREST (tables and RPC) and Storage (standard uploads,
signed URLs, public objects; no resumable uploads, no image transforms).

## Moving the data off Supabase Cloud

1. `migrate/dump-cloud.sh [out-dir]` on a dev machine with Docker. Reads
   `SUPABASE_DB_URL` from `.env.local`. Writes `auth.sql` (auth.users and
   auth.identities), `public.sql` (every public table) and `counts.txt`.
2. `migrate/apply-migrations.sh [stack-dir]` on the server: builds the
   schema from `supabase/migrations/` on a fresh database.
3. `migrate/restore-data.sh <dump-dir> [stack-dir]` on the server: loads the
   dump in one transaction with triggers off, then prints row counts and
   the difference from `counts.txt`.
4. `migrate/copy-storage.mjs`: copies every bucket and file through the
   Storage API (`SOURCE_URL`/`SOURCE_KEY` to `TARGET_URL`/`TARGET_KEY`,
   service keys), with `--dry-run` to list first. Safe to re-run.

Steps 2 and 3 run `psql` in the database container (`PD_DB_CONTAINER`,
default `pumpdiary-db`) with `POSTGRES_PASSWORD` from the stack's `.env`
(default stack dir `/opt/stacks/pumpdiary-supabase`).

Users keep their passwords but sign in again after the switch. Clients
that talk to Supabase directly (the iPhone app) need the new URL and key.
