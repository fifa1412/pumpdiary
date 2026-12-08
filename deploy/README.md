# Self-hosting PumpDiary

Runs the web app and Supabase on one Linux server with Docker.

```
Internet ──443──> Caddy ─┬─> web (Next.js)          127.0.0.1:3000
                         └─> Supabase API gateway   127.0.0.1:8000
                               auth · rest · storage · db · studio
```

- `APP_DOMAIN` serves the site, `API_DOMAIN` serves `/auth/v1`, `/rest/v1`
  and `/storage/v1` only. Studio is not public: open it through
  `ssh -L 8000:127.0.0.1:8000 <server>` and http://localhost:8000.
- Realtime, Edge Functions and the Supavisor pooler are not started.
- Sign-up stays open with email autoconfirm, as on the cloud project, so
  no SMTP is set up. Configure SMTP in `/opt/supabase/.env` before adding
  password reset or email confirmation.

Server needs: Ubuntu/Debian, 4 GB RAM or more, Docker Engine with the
compose plugin (v2.24+, for `!override`), git, and ports 22/80/443 open.

## 1. Server

```bash
# as root or with sudo
apt-get update && apt-get install -y git ufw
curl -fsSL https://get.docker.com | sh
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable
git clone <repo-url> /opt/pumpdiary
```

Point DNS A records for `APP_DOMAIN` and `API_DOMAIN` at the server.

## 2. Supabase

```bash
/opt/pumpdiary/deploy/supabase/setup.sh <APP_DOMAIN> <API_DOMAIN>
cd /opt/supabase && docker compose pull && docker compose up -d
docker compose ps        # all services healthy
```

Secrets are generated into `/opt/supabase/.env` (mode 600). Keep a copy of
that file somewhere safe: the keys in it sign every session.

## 3. Schema and data

On a dev machine (reads `SUPABASE_DB_URL` from `.env.local`):

```bash
deploy/migrate/dump-cloud.sh            # -> ~/pumpdiary-migration
scp -r ~/pumpdiary-migration <server>:/root/
```

On the server:

```bash
cd /opt/pumpdiary
deploy/migrate/apply-migrations.sh
deploy/migrate/restore-data.sh /root/pumpdiary-migration
```

`restore-data.sh` prints row counts and the difference from the cloud
counts. Only `storage.objects` may differ at this point.

Storage files, from a dev machine with a tunnel open
(`ssh -L 8000:127.0.0.1:8000 <server>`):

```bash
SOURCE_URL=https://<ref>.supabase.co SOURCE_KEY=<cloud service key> \
TARGET_URL=http://127.0.0.1:8000     TARGET_KEY=<SUPABASE_SECRET_KEY from /opt/supabase/.env> \
node deploy/migrate/copy-storage.mjs --dry-run   # then again without --dry-run
```

Users keep their passwords but have to sign in again (new signing keys).

## 4. Web app and Caddy

```bash
cd /opt/pumpdiary
cp deploy/.env.example deploy/.env && chmod 600 deploy/.env   # fill it in
docker compose -f deploy/compose.yml --env-file deploy/.env up -d --build
```

Add `https://<APP_DOMAIN>` to the authorized JavaScript origins of the
Google OAuth client (YouTube upload/delete).

## 5. Backups

```bash
crontab -e
30 3 * * * /opt/pumpdiary/deploy/backup.sh >> /var/log/pumpdiary-backup.log 2>&1
```

Copy `/var/backups/pumpdiary` off the server as well.

## Updating

```bash
cd /opt/pumpdiary && git pull
docker compose -f deploy/compose.yml --env-file deploy/.env up -d --build
```

New files in `supabase/migrations/` are applied by hand:

```bash
docker exec -i -e PGPASSWORD=... supabase-db \
  psql -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 --single-transaction \
  < supabase/migrations/00xx_name.sql
```
