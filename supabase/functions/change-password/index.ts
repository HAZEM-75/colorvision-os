import {
  admin,
  asCaller,
  HttpError,
  invalid,
  publicClient,
  revokeSessions,
  serve,
} from '../_shared/server.ts';

// Tries a sign-in. The session it may create is dropped at once.
async function isPassword(email: string, password: string): Promise<boolean> {
  const probe = publicClient();
  const { error } = await probe.auth.signInWithPassword({ email, password });
  if (!error) {
    await probe.auth.signOut({ scope: 'local' });
    return true;
  }
  if (error.code !== 'invalid_credentials') throw error;
  return false;
}

serve('change-password', { manager: false }, async (caller, body) => {
  const password = body.new_password;
  // 72 bytes is the bcrypt limit.
  if (
    typeof password !== 'string' || [...password].length < 10 ||
    new TextEncoder().encode(password).length > 72
  ) {
    throw invalid('new_password: at least 10 characters, at most 72 bytes');
  }

  // A temporary password was just typed at sign-in, so it is not asked for again.
  if (!caller.mustChangePassword) {
    const current = body.current_password;
    if (typeof current !== 'string' || !current) throw invalid('current_password is required');
    if (!(await isPassword(caller.email, current))) {
      throw new HttpError(400, 'current_password_wrong', 'the current password is wrong');
    }
  }
  if (await isPassword(caller.email, password)) {
    throw invalid('the new password must differ from the current one');
  }

  await asCaller(caller, async (tx) => {
    const active = await tx`select 1 from public.profiles
                            where id = ${caller.id} and is_active for update`;
    if (!active.length) throw new HttpError(403, 'forbidden', 'account is not active');
    await tx`update public.profiles set must_change_password = false where id = ${caller.id}`;
    const { error } = await admin.updateUserById(caller.id, { password });
    if (error?.code === 'weak_password') throw invalid('password refused as too weak');
    if (error) throw error;
    await revokeSessions(tx, caller.id);
  });
  return {};
});
