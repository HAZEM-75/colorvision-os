# Contract: access, settings, shell (batch A, part 1)

Owners: A1a (database), A1b (edge functions, scripts), A4 (browser app). Everyone codes to this file. Change it only by telling the lead.

## Error codes the UI maps to Arabic (already used by 1A)
42501 permission denied, 23514 rule violated (message says which), 23505 duplicate / already used, 55006 wrong state (closed period, frozen document...), 22023 invalid or missing parameter (e.g. reason), P0002 not found, 23502 missing required field/dimension, 23503 bad reference. Edge functions return `{ ok:false, code:<same codes or 'unauthorized'|'forbidden'|'must_change_password'|'last_manager'|'validation'>, message }` with HTTP 401/403/400/409. Raw messages are never shown to users; the UI maps `code` (and, for 23514/55006, a stable lower_snake `hint` in the message prefix where available).

## Gate (A1a)
- `public.is_active_user()` and `public.has_capability(text)` return false while `profiles.must_change_password` is true. Therefore every RLS policy and RPC that uses them is closed for such a user.
- Exceptions, always open to any authenticated user: select of own `profiles` row; `public.get_my_session()`; `public.record_login()`.
- `public.get_my_session() returns jsonb` = `{id, username, display_name_ar, is_active, must_change_password, capabilities: text[]}` (capabilities empty if inactive or must change).
- `public.record_login() returns void`: inserts into `login_events(id, user_id, logged_in_at)`; readable by `users.manage`. Failed logins are not stored and never reveal whether a username exists.
- Only the Edge Function `change-password` clears `must_change_password` (it runs with the service role). No RPC or direct update can clear it from the browser role.

## Settings RPCs (A1a). Capability `settings.manage`, security definer, search_path empty, audited
- `upsert_cash_account(p_id uuid, p_name text, p_is_active boolean) returns uuid` (p_id null = create)
- `upsert_expense_category(p_id uuid, p_name text, p_is_active boolean) returns uuid`
- `upsert_partner(p_id uuid, p_name text, p_sort_order int, p_is_active boolean, p_notes text) returns uuid`
- `add_partner_share_version(p_partner_id uuid, p_shares int, p_effective_from date) returns uuid`
- Table `app_settings(key text primary key, value jsonb, updated_at, updated_by)`, readable by any active user, written only by `set_setting(p_key text, p_value jsonb) returns void` (settings.manage). Seeded keys: `qc.photos.execution`=5, `qc.photos.printing`=2, `company.retention_percent`=0, `tax.vat_enabled`=false, `tax.withholding_enabled`=false. `set_setting` rejects unknown keys and wrongly typed values.
- Reads (cash accounts, categories, partners, share versions, periods, profiles, user_capabilities, login_events) use plain table selects with the 1A policies. View `public.activity_log` (security_invoker): `id, created_at, actor_id, actor_name, action, entity, entity_id, reason, changes`, readable by `users.manage`.
- Period close/reopen: existing `close_period(date)`, `reopen_period(date, text)` (rules change in A2's migration, same signatures).

## Edge Functions (A1b). Caller sends `Authorization: Bearer <user access token>`
Every function: verifies the token, loads the caller, refuses inactive callers; admin actions also require `users.manage`; uses the service role key only inside the function.
- `admin-users` POST `{action, ...}`
  - `create` `{username, display_name_ar, phone?}` -> `{ok:true, user_id, temporary_password}`; new profile has must_change_password = true and all capabilities.
  - `issue_temporary_password` `{user_id}` -> `{ok:true, temporary_password}`; sets must_change_password = true; revokes the user's sessions.
  - `set_active` `{user_id, active}` -> `{ok:true}`; deactivating bans the Auth user and revokes sessions; last `users.manage` holder -> 409 `last_manager`.
  - `set_capabilities` `{user_id, capabilities: string[]}` -> `{ok:true}`; same last-holder guard.
  - `update_profile` `{user_id, display_name_ar, phone?}` -> `{ok:true}`.
  - The temporary password is returned once, never logged, never written to any table or audit row.
- `change-password` POST `{new_password, current_password?}` (`current_password` is required unless must_change_password, see `part0.md`) -> `{ok:true}`; min 10 characters; clears the flag; the client signs in again afterwards.
- Login uses `supabase.auth.signInWithPassword({email: usernameToEmail(username), password})` then `record_login()`. `usernameToEmail` lives in `src/lib/username-email.ts` (pure, no imports) and an identical copy in `supabase/functions/_shared/username-email.ts`; a unit test fails if the two files differ. Format: ASCII-safe local part (lowercased username; non-ASCII characters hex-encoded) @ a non-deliverable `.invalid` domain.
- `scripts/create-first-account.mjs`: prompts (username, Arabic display name, password typed twice, hidden), reads local service key from `npx supabase status -o json`, creates the first user with all capabilities and must_change_password = true. No defaults anywhere.

## Browser app (A4)
Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` only. Route modules self-register: any file `src/features/<name>/routes.tsx` exporting `routes` (react-router RouteObject[]) and `nav` (`{group, label, path, capability?}[]`) is picked up automatically via `import.meta.glob`. Menu groups, in order: الشغل، العملاء والعروض، الحسابات، المخزون والموردين، التقارير، الإعدادات. Shared components live in `src/components/` and are documented in a header comment each: PageHeader, DataTable (server pagination), FilterBar, Field/TextInput/Select/DateField, MoneyInput, StatusBadge, ConfirmWithReason, EmptyState/Loading/ErrorState, Toast. Library code in `src/lib/`: `money.ts` (parse and format, bigint piasters, Arabic and Latin digits, no floats), `errors.ts` (code to Arabic), `supabase.ts`, `auth.tsx`, `rpc.ts` (typed wrapper that maps errors). Feature code goes in `src/features/<name>/`.
