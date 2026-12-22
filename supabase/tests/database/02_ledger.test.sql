begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.mk_user(p_id uuid, p_name text) returns void language plpgsql as $$
begin
  insert into auth.users (id, email) values (p_id, p_name || '@users.invalid');
  insert into public.profiles (id, username, display_name_ar, must_change_password) values (p_id, p_name, 'مستخدم', false);
end $$;

-- Posts, then runs the deferred balance checks now (and returns to deferred), so errors surface inside throws_ok.
create function pg_temp.post_now(p_req uuid, p_lines jsonb, p_date date default null) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := private.post_journal_entry(p_req, 'test', p_lines, p_date);
  set constraints all immediate;
  set constraints all deferred;
  return v;
end $$;

select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a1', 'finance_user');
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a3', 'no_reverse_user');
delete from public.user_capabilities
  where user_id = '00000000-0000-0000-0000-0000000000a3' and capability = 'finance.reverse';
insert into public.cash_accounts (id, name) values ('00000000-0000-0000-0000-0000000000c1', 'Main cash');
insert into public.expense_categories (id, name) values ('00000000-0000-0000-0000-0000000000e1', 'Rent');
-- The ledger foreign keys need a real client and project. The guard is off only for this fixture row and is rolled back.
insert into public.clients (id, client_number, name) values ('00000000-0000-0000-0000-00000000c001', 'C-TEST', 'test');
insert into public.quotations (id, quotation_number, client_id, division) values ('00000000-0000-0000-0000-000000009001', 'Q-TEST', '00000000-0000-0000-0000-00000000c001', 'execution');
alter table public.projects disable trigger projects_guard;
insert into public.projects (id, project_number, client_id, quotation_id, division, title)
  values ('00000000-0000-0000-0000-00000000bb01', 'CV-TEST', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-000000009001', 'execution', 'test');
alter table public.projects enable trigger projects_guard;
insert into public.suppliers (id, supplier_number, name) values ('00000000-0000-0000-0000-00000000aa01', 'SUP-TEST', 'test');
insert into public.contractors (id, contractor_number, name) values ('00000000-0000-0000-0000-00000000cc01', 'CON-TEST', 'test');

-- 3. malformed entries are rejected.
select throws_like($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1200","debit":100},{"account":"3900","credit":90}]')$$,
  'journal entry is not balanced%', 'unbalanced entry rejected');
select throws_like($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1200","debit":100}]')$$,
  'journal entry needs at least 2 lines%', 'single-line entry rejected');
select throws_like($$select pg_temp.post_now(gen_random_uuid(), '[]')$$,
  'journal entry needs at least 2 lines%', 'empty entry rejected');
select throws_ok($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1200","debit":0,"credit":0},{"account":"3900","credit":0,"debit":0}]')$$,
  '23514', null, 'zero lines rejected');
select throws_ok($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1200","debit":-100},{"account":"3900","credit":-100}]')$$,
  '23514', null, 'negative amounts rejected');
select throws_ok($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1200","debit":100,"credit":100},{"account":"3900","credit":100}]')$$,
  '23514', null, 'two-sided line rejected');
select throws_ok($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1200","debit":1.5},{"account":"3900","credit":1.5}]')$$,
  '22P02', null, 'fractional piasters rejected');
select throws_ok($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"9999","debit":100},{"account":"3900","credit":100}]')$$,
  '23503', null, 'unknown account rejected');

-- 4. required dimensions.
select throws_like($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1150","debit":100,"supplier_id":null},{"account":"3900","credit":100}]')$$,
  'account 1150 requires dimension project_id', 'WIP needs a project');
select throws_like($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1100","debit":100,"project_id":"00000000-0000-0000-0000-00000000bb01"},{"account":"3900","credit":100}]')$$,
  'account 1100 requires dimension client_id', 'receivable needs a client too');
select throws_like($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1010","debit":100},{"account":"3900","credit":100}]')$$,
  'account 1010 requires dimension cash_account_id', 'cash needs a cash account');
select throws_like($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"6000","debit":100},{"account":"3900","credit":100}]')$$,
  'account 6000 requires dimension expense_category_id', 'expense needs a category');
select throws_like($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1200","debit":100},{"account":"2000","credit":100}]')$$,
  'account 2000 requires one of%', 'payable needs a supplier or a contractor');
select lives_ok($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1200","debit":100},{"account":"2000","credit":100,"contractor_id":"00000000-0000-0000-0000-00000000cc01"}]')$$,
  'payable with a contractor is accepted');
select lives_ok($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1010","debit":100,"cash_account_id":"00000000-0000-0000-0000-0000000000c1"},{"account":"3900","credit":100}]')$$,
  'cash with a cash account is accepted');

-- 6. request_id.
select pg_temp.post_now('00000000-0000-0000-0000-0000000000d1', '[{"account":"1200","debit":500},{"account":"3900","credit":500}]');
select is(pg_temp.post_now('00000000-0000-0000-0000-0000000000d1', '[{"account":"1200","debit":500},{"account":"3900","credit":500}]'),
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d1'),
  'same request_id and payload returns the original entry');
select is((select count(*) from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d1'), 1::bigint,
  'and writes nothing new');
select throws_ok($$select pg_temp.post_now('00000000-0000-0000-0000-0000000000d1', '[{"account":"1200","debit":501},{"account":"3900","credit":501}]')$$,
  '23505', null, 'same request_id with a different payload is an error');

-- 7. reversal.
create temp table before_post as select code, balance from public.trial_balance;
create temp table before_post_dims as
  select account_code, project_id, sum(debit - credit) net from public.journal_lines group by 1, 2;
select pg_temp.post_now('00000000-0000-0000-0000-0000000000d2', '[
  {"account":"1150","debit":7000,"project_id":"00000000-0000-0000-0000-00000000bb01"},
  {"account":"2000","credit":7000,"supplier_id":"00000000-0000-0000-0000-00000000aa01"}]');
select isnt((select balance from public.trial_balance where code = '1150'),
  (select balance from before_post where code = '1150'), 'posting changed the WIP balance');

grant select on before_post, before_post_dims to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d2'),
  'posted by mistake', '00000000-0000-0000-0000-0000000000d3')$$, 'reversal succeeds');
select is((select count(*) from public.trial_balance t join before_post b using (code) where t.balance is distinct from b.balance),
  0::bigint, 'every account balance is back to its earlier value');
select is((select count(*) from (
    select account_code, project_id, sum(debit - credit) net from public.journal_lines group by 1, 2) a
  full join before_post_dims b on a.account_code = b.account_code and a.project_id is not distinct from b.project_id
  where coalesce(a.net, 0) <> coalesce(b.net, 0)), 0::bigint, 'every account and project balance is back to its earlier value');
select is(public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d2'),
  'posted by mistake', '00000000-0000-0000-0000-0000000000d3'),
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d3'),
  'repeating the reversal request returns the same reversal');
select throws_ok($$select public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d2'),
  'again', gen_random_uuid())$$, '23505', null, 'a second reversal fails');
select throws_ok($$select public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d3'),
  'undo the undo', gen_random_uuid())$$, '23514', null, 'a reversal cannot be reversed');
select throws_ok($$select public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d1'),
  null, gen_random_uuid())$$, '22023', null, 'a missing reason fails');
select throws_ok($$select public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d1'),
  '   ', gen_random_uuid())$$, '22023', null, 'a blank reason fails');
select is((select reason from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d3'),
  'posted by mistake', 'the reversal keeps its reason');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d1'),
  'no right', gen_random_uuid())$$, '42501', null, 'reversal needs finance.reverse');
reset role;

-- 8. closed periods.
select pg_temp.post_now('00000000-0000-0000-0000-0000000000d4', '[{"account":"1200","debit":300},{"account":"3900","credit":300}]', '2025-02-10');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.close_period('2025-02-17')$$, 'user with periods.close closes February 2025');
reset role;
select throws_ok($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1200","debit":1},{"account":"3900","credit":1}]', '2025-02-11')$$,
  '55006', null, 'posting into a closed period fails');
select lives_ok($$select pg_temp.post_now(gen_random_uuid(), '[{"account":"1200","debit":1},{"account":"3900","credit":1}]', '2025-03-11')$$,
  'posting into the next open period works');
select is(pg_temp.post_now('00000000-0000-0000-0000-0000000000d4', '[{"account":"1200","debit":300},{"account":"3900","credit":300}]', '2025-02-10'),
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d4'),
  'replaying a request that was posted before the close still returns the original');

-- the reversal posts to the current open period, so it fails when that period is closed.
-- close_period refuses a month that has not ended, so the closed state is set here by the table owner.
select lives_ok($$update public.accounting_periods set state = 'closed', closed_at = now()
  where period_month = date_trunc('month', now() at time zone 'Africa/Cairo')::date$$, 'current month closed');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.reverse_journal_entry(
  (select id from public.journal_entries where request_id = '00000000-0000-0000-0000-0000000000d1'),
  'late', gen_random_uuid())$$, '55006', null, 'reversal into a closed current period fails');
reset role;

select * from finish();
rollback;
