import {
  admin,
  asCaller,
  type Caller,
  HttpError,
  invalid,
  revokeSessions,
  serve,
  type Tx,
} from '../_shared/server.ts';
import { temporaryPassword } from '../_shared/temporary-password.ts';
import { isValidUsername, normalizeUsername, usernameToEmail } from '../_shared/username-email.ts';

type Body = Record<string, unknown>;
const dbCode = (e: unknown) => (e as { code?: string } | null)?.code;

function text(value: unknown, field: string, max: number): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || trimmed.length > max) throw invalid(`${field} is required, up to ${max} characters`);
  return trimmed;
}
const optionalPhone = (value: unknown): string | null =>
  value == null || value === '' ? null : text(value, 'phone', 30);

function targetId(body: Body): string {
  const id = body.user_id;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    throw invalid('user_id must be a uuid');
  }
  return id;
}

// Row lock first: account changes to one user run one after the other.
async function changeUser<T>(caller: Caller, id: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await asCaller(caller, async (tx) => {
      const found = await tx`select 1 from public.profiles where id = ${id} for update`;
      if (!found.length) throw new HttpError(400, 'P0002', 'user not found');
      return await work(tx);
    });
  } catch (e) {
    if (dbCode(e) === '23514') {
      throw new HttpError(409, 'last_manager', 'the last active holder of users.manage must stay');
    }
    throw e;
  }
}

async function create(caller: Caller, body: Body): Promise<Body> {
  if (typeof body.username !== 'string' || !isValidUsername(body.username)) {
    throw invalid('username: 2 to 40 letters, digits, dot, underscore or hyphen');
  }
  const username = normalizeUsername(body.username);
  const displayName = text(body.display_name_ar, 'display_name_ar', 100);
  const phone = optionalPhone(body.phone);
  const password = temporaryPassword();
  const taken = new HttpError(409, '23505', 'username taken');

  const { data, error } = await admin.createUser({
    email: usernameToEmail(username),
    password,
    email_confirm: true,
  });
  if (error?.code === 'email_exists') throw taken;
  if (error) throw error;
  const id = data.user.id;
  try {
    await asCaller(caller, (tx) =>
      tx`insert into public.profiles (id, username, display_name_ar, phone, must_change_password)
         values (${id}, ${username}, ${displayName}, ${phone}, true)`);
  } catch (e) {
    const { error: orphan } = await admin.deleteUser(id);
    if (orphan) console.error(`admin-users: auth user ${id} has no profile and was not removed`);
    throw dbCode(e) === '23505' ? taken : e;
  }
  return { user_id: id, temporary_password: password };
}

async function issueTemporaryPassword(caller: Caller, body: Body): Promise<Body> {
  const id = targetId(body);
  const password = temporaryPassword();
  await changeUser(caller, id, async (tx) => {
    await tx`update public.profiles set must_change_password = true where id = ${id}`;
    await tx`select private.write_audit('issue_temporary_password', 'profiles', ${id}, null, '{}'::jsonb)`;
    const { error } = await admin.updateUserById(id, { password });
    if (error) throw error;
    await revokeSessions(tx, id);
  });
  return { temporary_password: password };
}

async function setActive(caller: Caller, body: Body): Promise<Body> {
  const id = targetId(body);
  const active = body.active;
  if (typeof active !== 'boolean') throw invalid('active must be true or false');
  await changeUser(caller, id, async (tx) => {
    // First, so the last-manager guard refuses before Auth is touched.
    await tx`update public.profiles set is_active = ${active} where id = ${id}`;
    const { error } = await admin.updateUserById(id, { ban_duration: active ? 'none' : '876000h' });
    if (error) throw error;
    if (!active) await revokeSessions(tx, id);
  });
  return {};
}

async function setCapabilities(caller: Caller, body: Body): Promise<Body> {
  const id = targetId(body);
  const wanted = body.capabilities;
  if (!Array.isArray(wanted) || !wanted.every((c) => typeof c === 'string')) {
    throw invalid('capabilities must be a list of codes');
  }
  const codes = [...new Set(wanted as string[])];
  await changeUser(caller, id, async (tx) => {
    const known = await tx`select code from public.capabilities where code = any(${codes}::text[])`;
    if (known.length !== codes.length) throw invalid('unknown capability');
    await tx`delete from public.user_capabilities
             where user_id = ${id} and capability <> all(${codes}::text[])`;
    await tx`insert into public.user_capabilities (user_id, capability)
             select ${id}::uuid, code from unnest(${codes}::text[]) as code
             on conflict do nothing`;
  });
  return {};
}

async function updateProfile(caller: Caller, body: Body): Promise<Body> {
  const id = targetId(body);
  const displayName = text(body.display_name_ar, 'display_name_ar', 100);
  await changeUser(caller, id, async (tx) => {
    await tx`update public.profiles set display_name_ar = ${displayName} where id = ${id}`;
    // Phone left out means unchanged; empty or null clears it.
    if ('phone' in body) {
      await tx`update public.profiles set phone = ${optionalPhone(body.phone)} where id = ${id}`;
    }
  });
  return {};
}

serve('admin-users', { manager: true }, (caller, body) => {
  switch (body.action) {
    case 'create':
      return create(caller, body);
    case 'issue_temporary_password':
      return issueTemporaryPassword(caller, body);
    case 'set_active':
      return setActive(caller, body);
    case 'set_capabilities':
      return setCapabilities(caller, body);
    case 'update_profile':
      return updateProfile(caller, body);
    default:
      throw invalid('unknown action');
  }
});
