# A1b notes: Edge Functions, username email, first account

Needs the lead
- vite.config.ts `include` does not cover tests/integration, so `npm run test:integration` finds no files. Change it to `tests/{unit,concurrency,integration}/**/*.test.ts`. Not my file.
- After adding a function, run `npx supabase functions serve` once or restart the stack, otherwise the gateway answers 404 "Function not found".

For the UI (A4)
- The Supabase gateway answers a missing or malformed token itself: HTTP 401 with its own body, not `{ok:false, code}`. Map any 401 to "sign in again".
- Extra codes: `internal` (HTTP 500), `P0002` with HTTP 400 (user not found), `23505` with HTTP 409 (username taken).
- A deactivated user gets `invalid_credentials` or `user_banned` from Auth at login. Show the same generic login error for both.
- `src/lib/username-email.ts` also exports `isValidUsername` and `normalizeUsername` for the create-user form.
- `update_profile`: phone left out means unchanged, empty or null clears it.

Decisions
- Email: `users.invalid` domain. a-z, 0-9 and "-" stay; every other run becomes `_<hex>_`, so two usernames never share an email. Never change the mapping: existing users would be locked out.
- Usernames: 2 to 40 letters (any script), digits, dot, underscore, hyphen. No spaces or invisible characters. Stored lowercased.
- Writes use `SUPABASE_DB_URL` (function secret, provided by default when hosted) instead of the REST API: one transaction, the real caller recorded as audit actor (closes the gap in a1a-notes), and other users' sessions can be revoked. Auth itself is changed through the admin API with the service role key.
- The caller id comes only from Auth (`getUser` on the bearer token), then `has_capability('users.manage')` runs in the database as that caller.
- Issuing a temporary password writes an audit row `issue_temporary_password` without the password.
- change-password also works for a user who is not forced to change. The contract carries only `new_password`, so it does not ask for the current one: someone holding an open session could change it. Owner choice if this should be tightened.
- change-password tests "same as current" by trying to sign in with the new password.
- If the process dies between creating the Auth user and the profile, a login without a profile remains. It can read nothing, but it blocks that username until removed by hand.

Email format, checked
- Local Auth accepts it: create and sign-in tested with ASCII and Arabic usernames.
- Hosted: the docs say "example and test domains are not supported" (`email_address_invalid`). In the current supabase/auth source, admin user creation checks only format and length (255), so `.invalid` should pass. Not tried on a hosted project: check it before the first real account.

Not tested
- `scripts/create-first-account.mjs`: prompts, hidden input and refusals ran with a simulated terminal (existing username, bad username, short or different passwords). A successful creation was not run, because a profile cannot be deleted afterwards.
