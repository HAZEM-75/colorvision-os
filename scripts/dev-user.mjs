// LOCAL DEVELOPMENT ONLY. Creates (or resets) a throwaway test account in the local Supabase database.
// Refuses to run against anything but 127.0.0.1. Never use these values anywhere else.
// Usage: node scripts/dev-user.mjs [username]   (default username: dev, password: Dev-Password-12345)
import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { usernameToEmail } from '../src/lib/username-email.ts';

const status = JSON.parse(
  execSync('npx supabase status -o json', { encoding: 'utf8' }),
);
if (!String(status.API_URL).includes('127.0.0.1'))
  throw new Error('local only');
const username = (process.argv[2] ?? 'dev').toLowerCase();
const password = 'Dev-Password-12345';
const email = usernameToEmail(username);
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const db = new pg.Client({ connectionString: status.DB_URL });
await db.connect();

const { data: existing } = await db
  .query('select id from public.profiles where lower(username) = $1', [
    username,
  ])
  .then((r) => ({ data: r.rows[0] }));
let id = existing?.id;
if (id) {
  await admin.auth.admin.updateUserById(id, { password });
} else {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  id = data.user.id;
  await db.query(
    `insert into public.profiles (id, username, display_name_ar, must_change_password) values ($1, $2, 'مستخدم تجريبي', false)`,
    [id, username],
  );
}
await db.query(
  'update public.profiles set must_change_password = false, is_active = true where id = $1',
  [id],
);
await db.end();
console.log(
  `local test user ready: username "${username}", password "${password}"`,
);
