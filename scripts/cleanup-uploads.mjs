// Uploads that were started more than a day ago and never confirmed: archives their rows and deletes their bytes.
// Confirmed files are never touched. Uses the BACKUP_* variables of docs/DEPLOY.md, without the database URL.
// Usage: npm run cleanup:uploads            only shows what it would do
//        npm run cleanup:uploads -- --apply
import { BUCKET, runMain, target } from './lib/supabase-target.ts';

await runMain(async () => {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--apply'))
    throw new Error('The only option is --apply.');
  const { api, host } = target('BACKUP', { database: false });
  const call = async (name) => {
    const { data, error } = await api.rpc(name);
    if (error) throw new Error(`${name}: ${error.message}`);
    return data;
  };

  // The API answers with at most 1000 rows, so a very long list takes more than one run.
  const found = await call('abandoned_uploads');
  console.log(`${host}: ${found.length} abandoned upload(s)`);
  if (!args.length) {
    for (const f of found)
      console.log(`${f.created_at}  ${f.file_id}  ${f.state}`);
    if (found.length) console.log('Nothing was changed. Run with --apply.');
    return;
  }

  console.log(`Archived: ${await call('archive_abandoned_uploads')}`);
  // Read again: only rows that are archived now may lose their bytes.
  const paths = (await call('abandoned_uploads'))
    .filter((f) => f.state === 'archived' && f.has_bytes)
    .map((f) => f.storage_path);
  if (paths.length) {
    const { data, error } = await api.storage.from(BUCKET).remove(paths);
    if (error) throw new Error(`Delete: ${error.message}`);
    console.log(`Deleted from storage: ${data.length}`);
  }
});
