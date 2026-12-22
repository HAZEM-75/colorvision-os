// Edge Functions admin-users and change-password, called over HTTP like a browser or an attacker would.
// Needs the local stack and `npx supabase functions serve`. Commits real rows with a unique name per
// run; profiles and audit rows cannot be deleted, so `npm run db:reset` is the cleanup.
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { Client } from 'pg';
import { usernameToEmail } from '../../src/lib/username-email';

const status = JSON.parse(
  execSync('npx supabase status -o json', {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
) as Record<'API_URL' | 'ANON_KEY' | 'SERVICE_ROLE_KEY' | 'DB_URL', string>;
const { API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL } = status;
vi.setConfig({ testTimeout: 60_000 });
const run = randomBytes(4).toString('hex');
const db = new Client({ connectionString: DB_URL });

type Reply = { status: number; text: string; body: Record<string, unknown> };
async function http(
  path: string,
  key: string,
  token?: string,
  body?: unknown,
): Promise<Reply> {
  const res = await fetch(`${API_URL}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      apikey: key,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  // The service key must never leave the functions.
  if (path.startsWith('/functions/'))
    expect(text).not.toContain(SERVICE_ROLE_KEY);
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    // plain-text gateway answer
  }
  return {
    status: res.status,
    text,
    body: (parsed ?? {}) as Record<string, unknown>,
  };
}
const callFn = (name: string, token: string | undefined, body: unknown) =>
  http(`/functions/v1/${name}`, ANON_KEY, token, body);
const adminUsers = (token: string | undefined, body: unknown) =>
  callFn('admin-users', token, body);
const signIn = (username: string, password: string) =>
  http('/auth/v1/token?grant_type=password', ANON_KEY, undefined, {
    email: usernameToEmail(username),
    password,
  });
async function tokenFor(username: string, password: string): Promise<string> {
  const res = await signIn(username, password);
  expect(res.status, res.text).toBe(200);
  return res.body.access_token as string;
}
// Rows of a table as the user sees them through the API.
const read = (table: string, token: string) =>
  http(`/rest/v1/${table}?select=*`, ANON_KEY, token);

type User = { id: string; username: string; password: string };
async function makeUser(name: string, mustChange = false): Promise<User> {
  const username = `${name}-${run}`;
  const password = randomBytes(12).toString('hex');
  const res = await http(
    '/auth/v1/admin/users',
    SERVICE_ROLE_KEY,
    SERVICE_ROLE_KEY,
    { email: usernameToEmail(username), password, email_confirm: true },
  );
  expect(res.status, res.text).toBe(200);
  const id = res.body.id as string;
  await db.query(
    `insert into public.profiles (id, username, display_name_ar, must_change_password)
     values ($1, $2, 'مستخدم اختبار', $3)`,
    [id, username, mustChange],
  );
  return { id, username, password };
}
const profile = async (id: string) =>
  (await db.query('select * from public.profiles where id = $1', [id])).rows[0];

let manager: User;
let managerToken: string;
beforeAll(async () => {
  await db.connect();
  manager = await makeUser('manager');
  managerToken = await tokenFor(manager.username, manager.password);
}, 60_000);
afterAll(() => db.end());

test('admin-users: 401 without a user token, 403 without users.manage', async () => {
  const body = { action: 'create', username: `x-${run}`, display_name_ar: 'س' };
  expect((await adminUsers(undefined, body)).status).toBe(401);
  expect((await adminUsers('not-a-token', body)).status).toBe(401);
  // The public key is a valid JWT but belongs to nobody.
  expect((await adminUsers(ANON_KEY, body)).status).toBe(401);

  const user = await makeUser('limited');
  await db.query(
    `delete from public.user_capabilities where user_id = $1 and capability = 'users.manage'`,
    [user.id],
  );
  const token = await tokenFor(user.username, user.password);
  for (const attempt of [
    body,
    // Naming someone else as the caller changes nothing.
    { ...body, caller_id: manager.id },
    { action: 'issue_temporary_password', user_id: manager.id },
    { action: 'set_active', user_id: manager.id, active: false },
    {
      action: 'set_capabilities',
      user_id: user.id,
      capabilities: ['users.manage'],
    },
    { action: 'update_profile', user_id: user.id, display_name_ar: 'س' },
  ]) {
    const res = await adminUsers(token, attempt);
    expect(res.status, res.text).toBe(403);
    expect(res.body).toMatchObject({ ok: false, code: 'forbidden' });
  }
  expect((await profile(manager.id)).is_active).toBe(true);
});

test('admin-users is refused for a deactivated caller and for one who must change password', async () => {
  const body = { action: 'create', username: `y-${run}`, display_name_ar: 'س' };

  const inactive = await makeUser('inactive');
  const inactiveToken = await tokenFor(inactive.username, inactive.password);
  await db.query('update public.profiles set is_active = false where id = $1', [
    inactive.id,
  ]);
  expect(await adminUsers(inactiveToken, body)).toMatchObject({
    status: 403,
    body: { ok: false, code: 'forbidden' },
  });
  expect(
    (
      await callFn('change-password', inactiveToken, {
        new_password: 'another-password',
      })
    ).status,
  ).toBe(403);

  const pending = await makeUser('pending', true);
  const pendingToken = await tokenFor(pending.username, pending.password);
  expect(await adminUsers(pendingToken, body)).toMatchObject({
    status: 403,
    body: { ok: false, code: 'must_change_password' },
  });
});

test('create, sign in with the temporary password, change it; the password is stored nowhere', async () => {
  const username = `موظف-${run}`;
  const created = await adminUsers(managerToken, {
    action: 'create',
    username,
    display_name_ar: 'موظف جديد',
  });
  expect(created.status, created.text).toBe(200);
  const id = created.body.user_id as string;
  const temporary = created.body.temporary_password as string;
  expect(temporary.length).toBeGreaterThanOrEqual(16);

  const again = await adminUsers(managerToken, {
    action: 'create',
    username,
    display_name_ar: 'مكرر',
  });
  expect(again).toMatchObject({ status: 409, body: { code: '23505' } });

  const token = await tokenFor(username, temporary);
  expect((await profile(id)).must_change_password).toBe(true);
  expect((await read('expense_categories', token)).body).toEqual([]);

  for (const refused of ['short', temporary]) {
    expect(
      await callFn('change-password', token, { new_password: refused }),
    ).toMatchObject({ status: 400, body: { code: 'validation' } });
  }
  expect((await profile(id)).must_change_password).toBe(true);

  const next = randomBytes(12).toString('hex');
  const changed = await callFn('change-password', token, {
    new_password: next,
  });
  expect(changed, changed.text).toMatchObject({
    status: 200,
    body: { ok: true },
  });
  expect((await profile(id)).must_change_password).toBe(false);
  expect((await signIn(username, temporary)).status).toBe(400);
  // Every earlier session is gone, so the old token is refused by the functions.
  expect(
    (await callFn('change-password', token, { new_password: 'yet-another-1' }))
      .status,
  ).toBe(401);
  await tokenFor(username, next);

  // A second temporary password ends the current sessions and closes data again.
  const live = await tokenFor(username, next);
  const issued = await adminUsers(managerToken, {
    action: 'issue_temporary_password',
    user_id: id,
  });
  expect(issued.status, issued.text).toBe(200);
  const second = issued.body.temporary_password as string;
  expect((await profile(id)).must_change_password).toBe(true);
  expect(
    (await callFn('change-password', live, { new_password: 'yet-another-2' }))
      .status,
  ).toBe(401);
  expect((await signIn(username, next)).status).toBe(400);
  await tokenFor(username, second);

  const { rows: audit } = await db.query(
    'select actor_id, action, changes::text from public.audit_logs where entity_id = $1',
    [id],
  );
  expect(audit.map((r) => r.action)).toContain('issue_temporary_password');
  expect(audit.some((r) => r.actor_id === manager.id)).toBe(true);
  for (const table of [
    'public.audit_logs',
    'public.login_events',
    'public.profiles',
    'auth.audit_log_entries',
    'auth.users',
  ]) {
    const { rows } = await db.query(
      `select count(*)::int as n from ${table} t
       where position($1 in t::text) > 0 or position($2 in t::text) > 0`,
      [temporary, second],
    );
    expect(rows[0].n, table).toBe(0);
  }
});

test('change-password asks for the current password unless it is temporary', async () => {
  const user = await makeUser('changer');
  const token = await tokenFor(user.username, user.password);
  const next = randomBytes(12).toString('hex');
  const wrong = randomBytes(12).toString('hex');
  const change = (body: object) =>
    callFn('change-password', token, { new_password: next, ...body });

  for (const missing of [{}, { current_password: '' }, { current_password: 1 }])
    expect(await change(missing)).toMatchObject({
      status: 400,
      body: { ok: false, code: 'validation' },
    });
  // The temporary-password path cannot be claimed from the body.
  expect(await change({ must_change_password: true })).toMatchObject({
    status: 400,
    body: { code: 'validation' },
  });
  expect(await change({ current_password: wrong })).toMatchObject({
    status: 400,
    body: { ok: false, code: 'current_password_wrong' },
  });
  expect(
    await change({
      current_password: user.password,
      new_password: user.password,
    }),
  ).toMatchObject({ status: 400, body: { code: 'validation' } });
  // Nothing changed so far and the session survived.
  expect((await signIn(user.username, next)).status).toBe(400);

  const ok = await change({ current_password: user.password });
  expect(ok, ok.text).toMatchObject({ status: 200, body: { ok: true } });
  expect((await signIn(user.username, user.password)).status).toBe(400);
  await tokenFor(user.username, next);

  const forced = await makeUser('forced', true);
  const forcedToken = await tokenFor(forced.username, forced.password);
  const changed = await callFn('change-password', forcedToken, {
    new_password: next,
  });
  expect(changed, changed.text).toMatchObject({ status: 200 });
  await tokenFor(forced.username, next);
});

test('the last active users.manage holder cannot be deactivated or lose the capability', async () => {
  const { rows: others } = await db.query(
    `delete from public.user_capabilities
     where capability = 'users.manage' and user_id <> $1 returning user_id`,
    [manager.id],
  );
  try {
    for (const attempt of [
      { action: 'set_active', user_id: manager.id, active: false },
      {
        action: 'set_capabilities',
        user_id: manager.id,
        capabilities: ['finance.view'],
      },
    ]) {
      expect(await adminUsers(managerToken, attempt)).toMatchObject({
        status: 409,
        body: { ok: false, code: 'last_manager' },
      });
    }
    expect((await profile(manager.id)).is_active).toBe(true);
    // Neither banned nor signed out by the refused attempt.
    await tokenFor(manager.username, manager.password);
  } finally {
    await db.query(
      `insert into public.user_capabilities (user_id, capability)
       select unnest($1::uuid[]), 'users.manage' on conflict do nothing`,
      [others.map((r) => r.user_id)],
    );
  }
});

test('deactivation closes data on the next request; reactivation does not revive old sessions', async () => {
  const user = await makeUser('leaver');
  const session = (await signIn(user.username, user.password)).body;
  const token = session.access_token as string;
  expect((await read('capabilities', token)).body).toHaveLength(13);

  const off = await adminUsers(managerToken, {
    action: 'set_active',
    user_id: user.id,
    active: false,
  });
  expect(off, off.text).toMatchObject({ status: 200, body: { ok: true } });
  for (const table of ['capabilities', 'profiles', 'journal_entries'])
    expect((await read(table, token)).body).toEqual([]);
  expect((await signIn(user.username, user.password)).status).toBe(400);

  const on = await adminUsers(managerToken, {
    action: 'set_active',
    user_id: user.id,
    active: true,
  });
  expect(on.status, on.text).toBe(200);
  const refreshed = await http(
    '/auth/v1/token?grant_type=refresh_token',
    ANON_KEY,
    undefined,
    { refresh_token: session.refresh_token },
  );
  expect(refreshed.status).toBe(400);
  await tokenFor(user.username, user.password);
});

test('set_capabilities replaces the set and refuses unknown codes', async () => {
  const user = await makeUser('caps');
  const set = (capabilities: string[]) =>
    adminUsers(managerToken, {
      action: 'set_capabilities',
      user_id: user.id,
      capabilities,
    });
  const held = async () =>
    (
      await db.query(
        'select capability from public.user_capabilities where user_id = $1 order by 1',
        [user.id],
      )
    ).rows.map((r) => r.capability);

  expect((await set(['finance.view', 'nope'])).status).toBe(400);
  expect(await held()).toHaveLength(13);
  expect((await set(['qc.review', 'finance.view'])).status).toBe(200);
  expect(await held()).toEqual(['finance.view', 'qc.review']);
  expect((await set(['finance.post'])).status).toBe(200);
  expect(await held()).toEqual(['finance.post']);
});
