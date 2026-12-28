// Edge Function files, called over HTTP. Same needs as functions.test.ts: local stack and served functions.
import { execSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { Client } from 'pg';
import { usernameToEmail } from '../../src/lib/username-email';

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL } = JSON.parse(
  execSync('npx supabase status -o json', {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
) as Record<'API_URL' | 'ANON_KEY' | 'SERVICE_ROLE_KEY' | 'DB_URL', string>;
vi.setConfig({ testTimeout: 60_000 });
const run = randomBytes(4).toString('hex');
const db = new Client({ connectionString: DB_URL });

async function post(path: string, key: string, token: string, body: unknown) {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: {
      apikey: key,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const parsed = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body: parsed };
}
async function makeUser(name: string, mustChange = false) {
  const email = usernameToEmail(`${name}-${run}`);
  const password = randomBytes(12).toString('hex');
  const created = await post(
    '/auth/v1/admin/users',
    SERVICE_ROLE_KEY,
    SERVICE_ROLE_KEY,
    { email, password, email_confirm: true },
  );
  const id = created.body.id as string;
  await db.query(
    `insert into public.profiles (id, username, display_name_ar, must_change_password)
     values ($1, $2, 'مستخدم اختبار', $3)`,
    [id, `${name}-${run}`, mustChange],
  );
  const session = await post(
    '/auth/v1/token?grant_type=password',
    ANON_KEY,
    '',
    { email, password },
  );
  return { id, token: session.body.access_token as string };
}

let user: { id: string; token: string };
const call = (body: unknown, token = user.token) =>
  post('/functions/v1/files', ANON_KEY, token, body);
const png = () =>
  Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), randomBytes(200)]);
const request = (bytes: Buffer, more: object = {}) =>
  call({
    action: 'request_upload',
    kind: 'photo',
    mime: 'image/png',
    size_bytes: bytes.length,
    ...more,
  });
const put = (url: unknown, bytes: Buffer, mime = 'image/png') =>
  fetch(new URL(url as string, API_URL), {
    method: 'PUT',
    headers: { 'Content-Type': mime },
    body: new Uint8Array(bytes),
  });
async function uploaded(bytes: Buffer): Promise<string> {
  const ticket = await request(bytes);
  expect(ticket, JSON.stringify(ticket.body)).toMatchObject({ status: 200 });
  expect((await put(ticket.body.upload_url, bytes)).status).toBe(200);
  return ticket.body.file_id as string;
}
const row = async (id: string) =>
  (await db.query('select * from public.files where id = $1', [id])).rows[0];

beforeAll(async () => {
  await db.connect();
  user = await makeUser('files');
}, 60_000);
afterAll(() => db.end());

test('401 without a user token, 403 for inactive users and temporary passwords', async () => {
  const body = { action: 'signed_url', file_id: randomUUID() };
  for (const token of ['', 'not-a-token', ANON_KEY])
    expect((await call(body, token)).status).toBe(401);

  const pending = await makeUser('files-pending', true);
  expect(await call(body, pending.token)).toMatchObject({
    status: 403,
    body: { code: 'must_change_password' },
  });
  const gone = await makeUser('files-gone');
  await db.query('update public.profiles set is_active = false where id = $1', [
    gone.id,
  ]);
  expect(await call(body, gone.token)).toMatchObject({ status: 403 });
});

test('a page of another address is refused', async () => {
  const from = (Origin: string) =>
    fetch(`${API_URL}/functions/v1/files`, {
      method: 'POST',
      headers: {
        Origin,
        apikey: ANON_KEY,
        Authorization: `Bearer ${user.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'signed_url', file_id: randomUUID() }),
    });
  const refused = await from('https://evil.example');
  expect(refused.status).toBe(403);
  expect(await refused.json()).toMatchObject({ code: 'origin_not_allowed' });
  // Past the origin check: the file does not exist.
  expect((await from('http://127.0.0.1:5400')).status).toBe(404);
});

test('upload, confirm, open through a signed URL; no other way in', async () => {
  const bytes = png();
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const ticket = await request(bytes, { name: 'صورة.png' });
  expect(ticket).toMatchObject({ status: 200, body: { usage_level: 'ok' } });
  const file_id = ticket.body.file_id as string;

  expect(await call({ action: 'confirm_upload', file_id })).toMatchObject({
    status: 409,
    body: { code: 'upload_missing' },
  });
  expect(await call({ action: 'signed_url', file_id })).toMatchObject({
    status: 409,
    body: { code: 'file_not_ready' },
  });
  expect((await put(ticket.body.upload_url, bytes)).status).toBe(200);
  // The upload URL works once, so confirmed bytes cannot be replaced.
  expect((await put(ticket.body.upload_url, png())).ok).toBe(false);

  for (let i = 0; i < 2; i++)
    expect(
      await call({ action: 'confirm_upload', file_id, sha256 }),
    ).toMatchObject({
      status: 200,
      body: { file: { id: file_id, state: 'confirmed', size_bytes: 208 } },
    });
  expect(await row(file_id)).toMatchObject({ sha256, uploaded_by: user.id });
  const { rows: audit } = await db.query(
    `select actor_id from public.audit_logs where entity = 'files' and entity_id = $1`,
    [file_id],
  );
  expect(audit.map((r) => r.actor_id)).toEqual([user.id, user.id]);

  const signed = await call({ action: 'signed_url', file_id });
  expect(signed).toMatchObject({ status: 200, body: { expires_in: 300 } });
  const opened = await fetch(new URL(signed.body.url as string, API_URL));
  expect(opened.status).toBe(200);
  expect(Buffer.from(await opened.arrayBuffer()).equals(bytes)).toBe(true);

  const path = `files/${(await row(file_id)).storage_path}`;
  for (const [route, token] of [
    ['public', ''],
    ['authenticated', ANON_KEY],
    ['authenticated', user.token],
  ]) {
    const res = await fetch(`${API_URL}/storage/v1/object/${route}/${path}`, {
      headers: {
        apikey: ANON_KEY,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    expect(res.ok, `${route} read`).toBe(false);
  }
});

test('type, size and content are checked', async () => {
  const bytes = png();
  for (const [more, code] of [
    [{ mime: 'image/svg+xml' }, 'file_type_not_allowed'],
    [{ size_bytes: 10485761 }, 'file_too_large'],
    [{ size_bytes: -1 }, 'validation'],
    [{ mime: 'application/pdf' }, 'validation'], // a photo is an image
    [{ kind: 'thumbnail' }, 'validation'], // without its parent
  ] as const)
    expect(await request(bytes, more)).toMatchObject({
      status: 400,
      body: { ok: false, code },
    });

  // The name and the header say PNG, the bytes do not.
  const fake = await uploaded(Buffer.from('<script>alert(1)</script>'));
  expect(await call({ action: 'confirm_upload', file_id: fake })).toMatchObject(
    { status: 400, body: { code: 'file_type_mismatch' } },
  );
  expect(await row(fake)).toMatchObject({ state: 'archived', sha256: null });

  const small = await request(bytes);
  await put(small.body.upload_url, Buffer.concat([bytes, bytes]));
  expect(
    await call({ action: 'confirm_upload', file_id: small.body.file_id }),
  ).toMatchObject({ status: 400, body: { code: 'size_mismatch' } });

  const damaged = await uploaded(bytes);
  expect(
    await call({
      action: 'confirm_upload',
      file_id: damaged,
      sha256: '0'.repeat(64),
    }),
  ).toMatchObject({ status: 400, body: { code: 'hash_mismatch' } });
});

test('archive needs a reason and closes the file', async () => {
  const file_id = await uploaded(png());
  await call({ action: 'confirm_upload', file_id });
  expect(await call({ action: 'archive', file_id })).toMatchObject({
    status: 400,
    body: { code: 'reason_required' },
  });
  expect(
    await call({ action: 'archive', file_id, reason: 'صورة غلط' }),
  ).toMatchObject({ status: 200, body: { ok: true } });
  expect(await call({ action: 'signed_url', file_id })).toMatchObject({
    status: 409,
  });
});

test('uploads warn at 70% of the limit and stop at 90%', async () => {
  const { rows } = await db.query(
    `select value from public.app_settings where key = 'files.limit_bytes'`,
  );
  const limit = (bytes: number) =>
    db.query(
      `update public.app_settings set value = to_jsonb($1::bigint) where key = 'files.limit_bytes'`,
      [bytes],
    );
  const used = async () =>
    Number(
      (await db.query('select used_bytes from public.files_usage')).rows[0]
        .used_bytes,
    );
  try {
    await limit(Math.ceil(((await used()) + 208) / 0.8));
    expect(await request(png())).toMatchObject({
      status: 200,
      body: { usage_level: 'warning' },
    });
    await limit(Math.ceil((await used()) / 0.9));
    const before = await used();
    expect(await request(png())).toMatchObject({
      status: 409,
      body: { ok: false, code: 'storage_full' },
    });
    expect(await used()).toBe(before);
  } finally {
    await limit(Number(rows[0].value));
  }
});
