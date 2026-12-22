begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.mk_user(p_id uuid, p_name text) returns void language plpgsql as $$
begin
  insert into auth.users (id, email) values (p_id, p_name || '@users.invalid');
  insert into public.profiles (id, username, display_name_ar, must_change_password) values (p_id, p_name, 'مستخدم', false);
end $$;
-- Runs as the current role: total rows it can see in every public table and view except the named one.
create function pg_temp.visible_rows(p_except text default '') returns bigint language plpgsql as $$
declare r record; n bigint; total bigint := 0;
begin
  for r in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
           where s.nspname = 'public' and c.relkind in ('r', 'v') and c.relname <> p_except
             and has_table_privilege(c.oid, 'select') loop
    execute format('select count(*) from public.%I', r.relname) into n;
    total := total + n;
  end loop;
  return total;
end $$;

-- a1 manager, a2 must change password, a3 deactivated, a4 lacks settings.manage and users.manage.
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a1', 'gate_manager');
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a2', 'gate_must_change');
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a3', 'gate_inactive');
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a4', 'gate_limited');
update public.profiles set must_change_password = true where id = '00000000-0000-0000-0000-0000000000a2';
update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000a3';
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a4'
  and capability in ('settings.manage', 'users.manage');

-- Real rows, so "reads nothing" is not trivially true.
insert into public.cash_accounts (name) values ('Gate cash');
insert into public.expense_categories (name) values ('Gate category');
insert into public.partners (id, name, sort_order) values ('00000000-0000-0000-0000-0000000000b1', 'Gate partner', 901);
insert into public.partner_share_versions (partner_id, shares, effective_from)
  values ('00000000-0000-0000-0000-0000000000b1', 1, '2027-01-01');
select private.post_journal_entry('00000000-0000-0000-0000-0000000000f1', 'setup', '[
  {"account":"1200","debit":100},{"account":"3900","credit":100}]'::jsonb);
set constraints all immediate;

-- (a) must change password.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is(public.is_active_user(), false, 'must-change user is not active');
select is(public.has_capability('finance.view'), false, 'must-change user has no capability');
select is(pg_temp.visible_rows('profiles'), 0::bigint, 'must-change user sees no row in any table or view');
select results_eq('select id from public.profiles', $$values ('00000000-0000-0000-0000-0000000000a2'::uuid)$$,
  'must-change user sees only the own profile');
select is(public.get_my_session(), '{"id":"00000000-0000-0000-0000-0000000000a2","username":"gate_must_change",
  "display_name_ar":"مستخدم","is_active":true,"must_change_password":true,"capabilities":[]}'::jsonb,
  'get_my_session works and shows the flag');
select throws_ok($$select public.close_period('2026-01-01')$$, '42501', null, 'must-change user cannot close a period');
select throws_ok($$select public.reopen_period('2026-01-01', 'x')$$, '42501', null, 'must-change user cannot reopen a period');
select throws_ok($$select public.reverse_journal_entry(gen_random_uuid(), 'x', gen_random_uuid())$$, '42501', null,
  'must-change user cannot reverse');
select throws_ok($$select public.set_setting('tax.vat_enabled', 'true')$$, '42501', null, 'must-change user cannot change settings');
select throws_ok($$select public.upsert_cash_account(null, 'x', true)$$, '42501', null, 'must-change user cannot add a cash account');

-- (d) the browser role has no write path to profiles.
select throws_ok('update public.profiles set must_change_password = false', '42501', null, 'cannot clear the own flag');
select throws_ok($$insert into public.profiles (id, username, display_name_ar) values (gen_random_uuid(), 'x', 'x')$$,
  '42501', null, 'cannot insert a profile');
select throws_ok('delete from public.profiles', '42501', null, 'cannot delete a profile');
reset role;
select is((select must_change_password from public.profiles where id = '00000000-0000-0000-0000-0000000000a2'), true,
  'the flag is still set');
select is((select count(*) from information_schema.column_privileges
           where table_schema = 'public' and table_name = 'profiles' and grantee in ('authenticated', 'anon', 'PUBLIC')
             and privilege_type <> 'SELECT'), 0::bigint, 'no column of profiles is writable by a browser role');

-- (b) deactivated.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select is(pg_temp.visible_rows(), 0::bigint, 'deactivated user sees no row anywhere, own profile included');
select is(public.get_my_session() - 'id' - 'username' - 'display_name_ar',
  '{"is_active":false,"must_change_password":false,"capabilities":[]}'::jsonb, 'the session says deactivated, without capabilities');
select throws_ok($$select public.set_setting('tax.vat_enabled', 'true')$$, '42501', null, 'deactivated user cannot change settings');
reset role;

-- (c) settings without the capability.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select set_has('select key from public.app_settings', $$values ('qc.photos.execution'), ('qc.photos.printing'),
  ('company.retention_percent'), ('tax.vat_enabled'), ('tax.withholding_enabled')$$, 'any active user reads settings');
select throws_ok($$select public.set_setting('tax.vat_enabled', 'true')$$, '42501', null, 'set_setting needs settings.manage');
select throws_ok($$select public.upsert_cash_account(null, 'x', true)$$, '42501', null, 'upsert_cash_account needs settings.manage');
select throws_ok($$select public.upsert_expense_category(null, 'x', true)$$, '42501', null, 'upsert_expense_category needs settings.manage');
select throws_ok($$select public.upsert_partner(null, 'x', 902, true, null)$$, '42501', null, 'upsert_partner needs settings.manage');
select throws_ok($$select public.add_partner_share_version('00000000-0000-0000-0000-0000000000b1', 2, '2027-02-01')$$,
  '42501', null, 'add_partner_share_version needs settings.manage');
select is((select count(*) from public.activity_log), 0::bigint, 'activity log needs users.manage');
reset role;

-- (c) settings with the capability.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(jsonb_array_length(public.get_my_session() -> 'capabilities'), (select count(*)::int from public.capabilities),
  'an active user sees the own capabilities');
select lives_ok($$select public.upsert_cash_account(null, 'Gate cash 2', true)$$, 'creates a cash account');
select lives_ok($$select public.upsert_expense_category(null, 'Gate category 2', true)$$, 'creates an expense category');
select lives_ok($$select public.upsert_partner(null, 'Gate partner 2', 902, true, null)$$, 'creates a partner');
select lives_ok($$select public.add_partner_share_version('00000000-0000-0000-0000-0000000000b1', 2, '2027-02-01')$$, 'adds a share version');
select throws_ok($$select public.add_partner_share_version('00000000-0000-0000-0000-0000000000b1', 3, '2027-02-01')$$,
  '23505', null, 'one share version per partner and date');
select throws_ok($$select public.upsert_partner(gen_random_uuid(), 'x', 903, true, null)$$, 'P0002', null, 'updating an unknown partner fails');
select throws_ok($$insert into public.app_settings (key, value) values ('x', '1')$$, '42501', null, 'settings are not directly writable');
select throws_ok($$update public.app_settings set value = '1'$$, '42501', null, 'settings are not directly updatable');

select lives_ok($$select public.set_setting('qc.photos.execution', '6')$$, 'set_setting works');
select is((select value from public.app_settings where key = 'qc.photos.execution'), '6'::jsonb, 'the value is stored');
select throws_ok($$select public.set_setting('no.such.key', '1')$$, '22023', null, 'unknown key');
select throws_ok($$select public.set_setting('qc.photos.execution', '"5"')$$, '22023', null, 'photo count must be a number');
select throws_ok($$select public.set_setting('qc.photos.execution', '2.5')$$, '22023', null, 'photo count must be whole');
select throws_ok($$select public.set_setting('qc.photos.printing', '0')$$, '22023', null, 'photo count cannot be zero');
select throws_ok($$select public.set_setting('company.retention_percent', '101')$$, '22023', null, 'percent is at most 100');
select throws_ok($$select public.set_setting('company.retention_percent', '-1')$$, '22023', null, 'percent is not negative');
select throws_ok($$select public.set_setting('tax.vat_enabled', '1')$$, '22023', null, 'a switch must be boolean');
select throws_ok($$select public.set_setting('tax.vat_enabled', 'null')$$, '22023', null, 'json null is rejected');
select throws_ok($$select public.set_setting('tax.vat_enabled', null)$$, '22023', null, 'sql null is rejected');
select is((select actor_id::text || '|' || actor_name from public.activity_log
           where entity = 'app_settings' and entity_id = 'qc.photos.execution' and action = 'update'),
  '00000000-0000-0000-0000-0000000000a1|مستخدم', 'the change is audited once with its actor');
reset role;

select throws_ok($$delete from public.partners where id = '00000000-0000-0000-0000-0000000000b1'$$, '42501', null, 'partners are never deleted');
select throws_ok('update public.partner_share_versions set shares = 9', '42501', null, 'share history is never rewritten');

-- (e) record_login writes one row, also while the password must be changed.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select lives_ok('select public.record_login()', 'record_login works');
select is((select count(*) from public.login_events), 0::bigint, 'but the user cannot read login events');
select throws_ok($$insert into public.login_events (user_id) values ('00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'login events cannot be forged');
reset role;
select results_eq('select user_id from public.login_events', $$values ('00000000-0000-0000-0000-0000000000a2'::uuid)$$,
  'exactly one row, for the caller');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*) from public.login_events), 1::bigint, 'users.manage reads login events');
reset role;

select * from finish();
rollback;
