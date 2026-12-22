begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.mk_user(p_id uuid, p_name text) returns void language plpgsql as $$
begin
  insert into auth.users (id, email) values (p_id, p_name || '@users.invalid');
  insert into public.profiles (id, username, display_name_ar, must_change_password) values (p_id, p_name, 'مستخدم', false);
end $$;
create function pg_temp.post_now(p_req uuid, p_lines jsonb, p_date date default null) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := private.post_journal_entry(p_req, 'test', p_lines, p_date);
  set constraints all immediate;
  set constraints all deferred;
  return v;
end $$;

-- 11. audit.
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a1', 'auditor_one');
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a2', 'auditor_two');
select is((select count(*) from public.audit_logs where entity = 'profiles' and action = 'insert'), 2::bigint,
  'creating profiles is audited');
select is((select actor_id from public.audit_logs where entity = 'profiles' and action = 'insert' limit 1), null,
  'no session user, no actor (never taken from a parameter)');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select public.close_period('2027-06-01');
select public.reopen_period('2027-06-01', 'owner asked');
select public.close_period('2027-06-01');
reset role;

select is((select actor_id from public.audit_logs where entity = 'accounting_periods' and action = 'update' order by id limit 1),
  '00000000-0000-0000-0000-0000000000a1'::uuid, 'the actor is the session user');
select is((select reason from public.audit_logs where entity = 'accounting_periods' and action = 'update' order by id offset 1 limit 1),
  'owner asked', 'the reopen reason is stored');
select is((select reason from public.audit_logs where entity = 'accounting_periods' and action = 'update' order by id offset 2 limit 1),
  null, 'the reason does not leak into the next change');
select is((select array_agg(k order by k) from jsonb_object_keys(
    (select changes from public.audit_logs where entity = 'accounting_periods' and action = 'update' order by id limit 1)) k),
  array['closed_at', 'closed_by', 'state'], 'only changed fields are stored');
select is(current_setting('app.audit_reason', true), '', 'the reason setting is cleared after use');

select pg_temp.post_now('00000000-0000-0000-0000-0000000000d1', '[{"account":"1200","debit":500},{"account":"3900","credit":500}]');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select public.reverse_journal_entry((select id from public.journal_entries limit 1), 'wrong amount', gen_random_uuid());
reset role;
select is((select actor_id::text || '|' || reason from public.audit_logs where action = 'reverse'),
  '00000000-0000-0000-0000-0000000000a2|wrong amount', 'reversals are audited with actor and reason');

select throws_ok('update public.audit_logs set reason = ''x''', '42501', null, 'audit rows cannot be updated');
select throws_ok('delete from public.audit_logs', '42501', null, 'audit rows cannot be deleted');

-- 12. the last holder of users.manage is protected.
select lives_ok($$update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000a2'$$,
  'deactivating one of two holders works');
select throws_ok($$update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'the last active holder cannot be deactivated');
select throws_ok($$delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a1' and capability = 'users.manage'$$,
  '23514', null, 'the last holder cannot lose the capability');
select throws_ok($$update public.user_capabilities set capability = 'finance.view'
  where user_id = '00000000-0000-0000-0000-0000000000a1' and capability = 'users.manage'$$,
  '23514', null, 'the capability cannot be swapped away either');
select lives_ok($$delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a1' and capability = 'finance.view'$$,
  'other capabilities can still be removed');
select lives_ok($$update public.profiles set is_active = true where id = '00000000-0000-0000-0000-0000000000a2'$$, 'reactivation works');
select lives_ok($$delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a1' and capability = 'users.manage'$$,
  'with a second holder the first can lose it');
select throws_ok($$delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a2' and capability = 'users.manage'$$,
  '23514', null, 'and then the second is protected');
select throws_ok($$delete from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'users are never deleted');
select throws_ok($$insert into public.profiles (id, username, display_name_ar) values (gen_random_uuid(), 'ghost_user', 'x')$$,
  '23503', null, 'a profile needs an auth user');
select throws_ok($$insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'x@users.invalid');
  insert into public.profiles (id, username, display_name_ar) values ('00000000-0000-0000-0000-0000000000a9', 'AUDITOR_TWO', 'x')$$,
  '23505', null, 'usernames are unique regardless of case');

-- numbering.
select is(private.next_document_number('CV'), 'CV-' || extract(year from now() at time zone 'Africa/Cairo')::int || '-001', 'first number is 001');
select is(private.next_document_number('CV'), 'CV-' || extract(year from now() at time zone 'Africa/Cairo')::int || '-002', 'second number is 002');
select is(private.next_document_number('Q'), 'Q-' || extract(year from now() at time zone 'Africa/Cairo')::int || '-001', 'each prefix counts on its own');
insert into public.document_counters values ('ZZ', 2027, 997);
select is(private.next_document_number('ZZ', '2027-05-05 10:00+00'), 'ZZ-2027-998', '998');
select is(private.next_document_number('ZZ', '2027-05-05 10:00+00'), 'ZZ-2027-999', '999');
select is(private.next_document_number('ZZ', '2027-05-05 10:00+00'), 'ZZ-2027-1000', 'continues past 999 without truncating');
select is(private.next_document_number('ZZ', '2027-05-05 10:00+00'), 'ZZ-2027-1001', '1001');
select is(private.next_document_number('YY', '2026-12-31 22:30+00'), 'YY-2027-001', 'Cairo is already in 2027 at 22:30 UTC on 31 December');
select is(private.next_document_number('YY', '2026-12-31 21:30+00'), 'YY-2026-001', 'and still in 2026 at 21:30 UTC');
select is(private.next_document_number('YY', '2027-01-01 00:00+00'), 'YY-2027-002', 'the counter restarts per year');

select * from finish();
rollback;
