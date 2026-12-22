import {
  admin,
  asCaller,
  HttpError,
  invalid,
  publicClient,
  revokeSessions,
  serve,
} from '../_shared/server.ts';

serve('change-password', { manager: false }, async (caller, body) => {
  const password = body.new_password;
  // 72 bytes is the bcrypt limit.
  if (
    typeof password !== 'string' || [...password].length < 10 ||
    new TextEncoder().encode(password).length > 72
  ) {
    throw invalid('new_password: at least 10 characters, at most 72 bytes');
  }

  // Signing in with the new password works only if it equals the current one.
  // The session it may create is dropped at once.
  const probe = publicClient();
  const { error: probeError } = await probe.auth.signInWithPassword({ email: caller.email, password });
  if (!probeError) {
    await probe.auth.signOut({ scope: 'local' });
    throw invalid('the new password must differ from the current one');
  }
  if (probeError.code !== 'invalid_credentials') throw probeError;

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
