// One encrypted file with the database, the login accounts and the confirmed files. Steps and variables: docs/DEPLOY.md
// Included: every table of public and private, auth.users and auth.identities (password hashes included), schema.sql for
// reference, and the bytes of every confirmed file, archived ones too.
// Not included: open sessions (everyone signs in again), uploads never confirmed, Edge Function secrets, project settings.
// Usage: npm run backup
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  assertPassphrase,
  countRows,
  pack,
  sha256,
} from './lib/backup-format.ts';
import { BUCKET, psql, runMain, target } from './lib/supabase-target.ts';

await runMain(async () => {
  const startedAt = new Date();
  const passphrase = process.env.BACKUP_PASSPHRASE;
  assertPassphrase(passphrase);
  const { api, host, pg } = target('BACKUP', { database: true });
  const dir = resolve(process.env.BACKUP_DIR || 'backups');
  console.log(`Backing up ${host} ...`);

  const record = async (args) => {
    const { error } = await api.rpc('record_backup_run', {
      p_started_at: startedAt.toISOString(),
      ...args,
    });
    if (error)
      throw new Error(`The run could not be recorded: ${error.message}`);
  };

  try {
    // One pg_dump, so all tables come from the same moment.
    const data = pg([
      'pg_dump',
      '--data-only',
      '--no-owner',
      '-t',
      'public.*',
      '-t',
      'private.*',
      '-t',
      'auth.users',
      '-t',
      'auth.identities',
    ]);
    const schema = pg([
      'pg_dump',
      '--schema-only',
      '--no-owner',
      '-n',
      'public',
      '-n',
      'private',
    ]);
    const version = psql(
      pg,
      'select max(version) from supabase_migrations.schema_migrations;',
    ).trim();
    // After the dump, so every file the dump mentions is in this list.
    const files = JSON.parse(
      psql(
        pg,
        `select coalesce(json_agg(json_build_object('path', storage_path, 'sha256', sha256)), '[]')
         from public.files where confirmed_at is not null;`,
      ),
    );

    const entries = { 'data.sql': data, 'schema.sql': schema };
    const bad = [];
    for (const file of files) {
      const { data: blob, error } = await api.storage
        .from(BUCKET)
        .download(file.path);
      const bytes = error ? null : Buffer.from(await blob.arrayBuffer());
      if (bytes && sha256(bytes) === file.sha256)
        entries[`files/${file.path}`] = bytes;
      else bad.push(file.path);
    }

    const { archive, manifestSha256 } = pack(
      entries,
      {
        created_at: startedAt.toISOString(),
        schema_version: version,
        row_counts: countRows(data),
        missing_files: bad,
      },
      passphrase,
    );
    mkdirSync(dir, { recursive: true });
    const name = `colorvision-${startedAt.toISOString().replace(/[:.]/g, '-')}.cvbackup`;
    const path = join(dir, name);
    // The final name appears only when the file is complete, so a half-written backup is never copied away.
    writeFileSync(`${path}.part`, archive);
    writeFileSync(`${path}.sha256`, `${sha256(archive)}  ${name}\n`);
    renameSync(`${path}.part`, path);

    await record({
      p_ok: bad.length === 0,
      p_size_bytes: archive.length,
      p_manifest_sha256: manifestSha256,
      p_note: bad.length ? `${bad.length} file(s) missing or damaged` : null,
    });
    console.log(
      `Saved ${path}\n${archive.length} bytes, ${files.length - bad.length} files, schema ${version}`,
    );
    if (bad.length)
      throw new Error(
        `The backup was saved WITHOUT ${bad.length} missing or damaged file(s):\n${bad.join('\n')}`,
      );
  } catch (error) {
    // Best effort: the first error is the one to report. A run with missing files is already recorded.
    if (!error.message.startsWith('The backup was saved'))
      await record({ p_ok: false, p_note: 'the backup did not finish' }).catch(
        () => {},
      );
    throw error;
  }
});
