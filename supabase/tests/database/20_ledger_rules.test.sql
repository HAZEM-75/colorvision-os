begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.mk_user(p_id uuid, p_name text) returns void language plpgsql as $$
begin
  insert into auth.users (id, email) values (p_id, p_name || '@users.invalid');
  insert into public.profiles (id, username, display_name_ar, must_change_password) values (p_id, p_name, 'مستخدم', false);
end $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Cairo')::date $$;
create function pg_temp.month_start(p_back int) returns date language sql as $$
  select (date_trunc('month', pg_temp.today()) - make_interval(months => p_back))::date $$;
-- Posts through the checked wrapper and runs the deferred balance checks now.
create function pg_temp.post_checked(p_req uuid, p_date date, p_source_type text default null, p_source_id uuid default null)
returns uuid language plpgsql as $$
declare v uuid;
begin
  v := private.post_journal_entry_checked(p_req, 'test', '[{"account":"1200","debit":700},{"account":"3900","credit":700}]',
    p_date, p_source_type, p_source_id);
  set constraints all immediate;
  set constraints all deferred;
  return v;
end $$;
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a1', 'rules_user');

-- future dates.
select throws_like($$select pg_temp.post_checked(gen_random_uuid(), pg_temp.today() + 1)$$,
  'future_date_not_allowed%', 'an entry dated tomorrow is refused');
select throws_ok($$select private.assert_entry_date_allowed(pg_temp.today() + 1)$$, '22023', null, 'with errcode 22023');
select lives_ok($$select pg_temp.post_checked('00000000-0000-0000-0000-0000000000d1', pg_temp.today())$$, 'today is accepted');
select lives_ok($$select pg_temp.post_checked('00000000-0000-0000-0000-0000000000d2', null)$$, 'no date is accepted');
select is((select entry_date from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d2'),
  pg_temp.today(), 'and means today in Cairo');
select lives_ok($$select pg_temp.post_checked('00000000-0000-0000-0000-0000000000d3', pg_temp.month_start(3))$$, 'a past date is accepted');

-- closing. Open rows now: three months ago and the current month. The two months between have no row.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_like($$select public.close_period(pg_temp.today())$$, 'month_not_ended%', 'the current month cannot be closed');
select throws_ok($$select public.close_period(pg_temp.month_start(-1))$$, '55006', null, 'nor a future month');
select throws_like($$select public.close_period(pg_temp.month_start(1))$$, 'earlier_month_open%',
  'last month cannot close while an earlier month is open');
select throws_ok($$select public.close_period(pg_temp.month_start(1))$$, '55006', null, 'with errcode 55006');
select is((select count(*) from public.accounting_periods where state = 'closed'), 0::bigint, 'the refusals closed nothing');
select lives_ok($$select public.close_period(pg_temp.month_start(3))$$, 'the earliest open month closes');
select lives_ok($$select public.close_period(pg_temp.month_start(1))$$,
  'then last month closes: it has ended, and the month between has no row so it does not block');
select is((select array_agg(period_month order by period_month) from public.accounting_periods where state = 'closed'),
  array[pg_temp.month_start(3), pg_temp.month_start(1)], 'exactly those two months are closed');
reset role;

-- reversal and source documents.
select pg_temp.post_checked('00000000-0000-0000-0000-0000000000d4', null, 'test_document', '00000000-0000-0000-0000-00000000dd01');
select pg_temp.post_checked('00000000-0000-0000-0000-0000000000d5', null, 'test_document', null);
create temp table before_rev as select code, balance from public.trial_balance;
grant select on before_rev to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_like($$select public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d4'), 'mistake', gen_random_uuid())$$,
  'entry_has_source_document%', 'a user cannot reverse an entry that came from a document');
select throws_ok($$select public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d5'), 'mistake', gen_random_uuid())$$,
  '55006', null, 'a source type alone is enough to refuse');
select throws_ok($$select private.reverse_journal_entry_internal(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d4'), 'mistake', gen_random_uuid())$$,
  '42501', null, 'the browser role cannot call the internal reversal');
select lives_ok($$select public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d1'), 'mistake',
  '00000000-0000-0000-0000-0000000000f1')$$, 'an entry with no source document is reversed directly');
reset role;

select lives_ok($$select private.reverse_journal_entry_internal(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d4'), 'document cancelled',
  '00000000-0000-0000-0000-0000000000f2')$$, 'the internal path reverses an entry that came from a document');
set constraints all immediate;
set constraints all deferred;
select is((select b.balance - t.balance from public.trial_balance t join before_rev b using (code) where code = '1200'), 1400::bigint,
  'both reversals took their amount back');
select is((select reason from public.audit_logs where action = 'reverse' and entity_id =
    (select id::text from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000f2')),
  'document cancelled', 'the internal reversal is audited');
select is(private.reverse_journal_entry_internal(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d4'), 'document cancelled',
  '00000000-0000-0000-0000-0000000000f2'),
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000f2'),
  'repeating the internal request returns the same reversal');
select throws_ok($$select private.reverse_journal_entry_internal(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d4'), 'again', gen_random_uuid())$$,
  '23505', null, 'the internal path allows one reversal per entry');
select throws_ok($$select private.reverse_journal_entry_internal(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000f2'), 'undo', gen_random_uuid())$$,
  '23514', null, 'the internal path cannot reverse a reversal');
select throws_ok($$select private.reverse_journal_entry_internal(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d5'), ' ', gen_random_uuid())$$,
  '22023', null, 'the internal path needs a reason');

select * from finish();
rollback;
