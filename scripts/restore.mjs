// Loads a backup into an EMPTY project that already has the migrations of this repository. Steps: docs/DEPLOY.md
// Files go up first and the database is one transaction, so a run that fails leaves the database empty and can be repeated.
// Usage: npm run restore -- <file.cvbackup> [--check]     --check opens and verifies the backup, and touches no project.
import { readFileSync } from 'node:fs';
import { unpack } from './lib/backup-format.ts';
import { restoreSql } from './lib/restore-sql.ts';
import { BUCKET, psql, runMain, target } from './lib/supabase-target.ts';

await runMain(async () => {
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const [path, ...rest] = args.filter((arg) => arg !== '--check');
  if (!path || rest.length)
    throw new Error(
      'Usage: npm run restore -- <backup file> [--check], nothing else.',
    );

  const { manifest, entries } = unpack(
    readFileSync(path),
    process.env.BACKUP_PASSPHRASE,
  );
  const files = Object.keys(entries).filter((name) =>
    name.startsWith('files/'),
  );
  console.log(
    `Backup of ${manifest.created_at}, schema ${manifest.schema_version}, ${files.length} files: every hash is right.`,
  );
  if (manifest.missing_files.length)
    console.warn(
      `This backup was made without ${manifest.missing_files.length} file(s).`,
    );
  if (checkOnly) return;

  const { api, host, pg } = target('RESTORE', { database: true });
  const sql = restoreSql(manifest);
  psql(pg, sql.check);

  console.log(`Restoring into ${host} ...`);
  const { data: bucket } = await api.storage.getBucket(BUCKET);
  if (!bucket) {
    // Same settings as the Edge Function "files".
    const { error } = await api.storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: 52428800,
      allowedMimeTypes: [
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf',
      ],
    });
    if (error) throw new Error(`Bucket: ${error.message}`);
  } else if (bucket.public) throw new Error('Refused: the bucket is public.');
  for (const name of files) {
    const { error } = await api.storage
      .from(BUCKET)
      .upload(name.slice('files/'.length), entries[name], {
        contentType: contentType(entries[name]),
        upsert: true, // a repeated run after a failure
      });
    if (error) throw new Error(`${name}: ${error.message}`);
  }

  psql(
    pg,
    Buffer.concat([
      Buffer.from(sql.before),
      Buffer.from(entries['data.sql']),
      Buffer.from(sql.after),
    ]),
  );
  console.log(
    'Restored. Row counts match and every journal entry is balanced.',
  );
});

// Only the four types the bucket accepts, told apart by their first byte.
function contentType(bytes) {
  return (
    { 0xff: 'image/jpeg', 0x89: 'image/png', 0x52: 'image/webp' }[bytes[0]] ??
    'application/pdf'
  );
}
