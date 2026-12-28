# Contract: backup, restore, abandoned uploads, hosting headers

Migration `20261226000100`, test `95_backup_status`. Owner steps: `docs/DEPLOY.md`.

- **`backup_runs`**: append-only, no API role can touch it. `record_backup_run(started_at, ok, size, manifest_sha256, note)`: service role only. `last_backup()`: `settings.manage`, always one row; `is_stale` = no successful run in 2 days. `finished_at` is the database clock.
- **Archive** (`scripts/lib/backup-format.ts`): `CVBACKUP1\n | salt 16 | iv 12 | tag 16 | AES-256-GCM(zip)`, key by scrypt N=2^17 r=8 p=1, header authenticated. Zip: `manifest.json`, `data.sql`, `schema.sql`, `files/<storage_path>`. Built in memory (limit about 2 GB). Beside it `<name>.sha256`, hash of the encrypted file.
- **Included**: all tables of `public` and `private`, `auth.users`, `auth.identities`, bytes of confirmed files (also archived), each checked against `files.sha256`. A missing file: backup is kept, run recorded `ok = false`, exit 1. **Not included**: sessions, unconfirmed uploads, secrets, project settings.
- **Schema comes from the migrations**, not from the dump (`schema.sql` is for reference). Restore needs a target with exactly the same latest migration.
- **Restore** refuses a target with rows. Tables that migrations seed are listed in `SEEDED` in `scripts/lib/restore-sql.ts`: **a new migration that seeds another table must be added there**. Files first (repeatable), then one transaction: check, `session_replication_role = replica`, truncate seeds, load, compare row counts, journal balanced, commit.
- **Host guard**: `*_EXPECTED_HOST` must equal the API host, and the database URL must belong to the same project. pg_dump and psql run in Docker, credentials pass as environment variables.
- **Cleanup**: `abandoned_uploads()` lists unconfirmed files older than a day, `archive_abandoned_uploads()` archives the pending ones; both service role only. The script deletes bytes only of rows already archived.
- **CORS**: `_shared/cors.ts`, secret `APP_ORIGIN` (comma separated). Not set = local addresses only. Another origin gets 403 `origin_not_allowed`; calls without `Origin` rely on the token. The local gateway overwrites the header with `*`, the 403 still applies. Storage uploads use Supabase's own CORS.
- **Pages**: every `routes.tsx` uses `lazyPage(() => import('./XPage'), 'XPage')`; `PageBoundary` shows loading and load errors.
