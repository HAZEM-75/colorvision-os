begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- SPEC section 5 worked example, posted as raw entries (automatic posting rules arrive in phase 5).
-- All amounts are piasters. Dimension ids are throwaway test values.
create function pg_temp.post_now(p_lines jsonb) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := private.post_journal_entry(gen_random_uuid(), 'worked example', p_lines);
  set constraints all immediate;
  set constraints all deferred;
  return v;
end $$;
create function pg_temp.bal(p_code text) returns bigint language sql as
  $$select balance from public.trial_balance where code = p_code$$;
create function pg_temp.net_profit() returns bigint language sql as $$
  select coalesce(sum(balance) filter (where account_type = 'revenue'), 0)
       - coalesce(sum(balance) filter (where account_type = 'expense'), 0) from public.trial_balance $$;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'viewer@users.invalid');
insert into public.profiles (id, username, display_name_ar, must_change_password) values ('00000000-0000-0000-0000-0000000000a1', 'viewer', 'مستخدم', false);
insert into public.cash_accounts (id, name) values ('00000000-0000-0000-0000-0000000000c1', 'Main cash');
insert into public.expense_categories (id, name) values ('00000000-0000-0000-0000-0000000000e1', 'Rent');
-- The ledger foreign keys need a real client and project. The guard is off only for this fixture row and is rolled back.
insert into public.clients (id, client_number, name) values ('00000000-0000-0000-0000-00000000c001', 'C-TEST', 'test');
insert into public.quotations (id, quotation_number, client_id, division) values ('00000000-0000-0000-0000-000000009001', 'Q-TEST', '00000000-0000-0000-0000-00000000c001', 'execution');
alter table public.projects disable trigger projects_guard;
insert into public.projects (id, project_number, client_id, quotation_id, division, title)
  values ('00000000-0000-0000-0000-00000000f001', 'CV-TEST', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-000000009001', 'execution', 'test');
alter table public.projects enable trigger projects_guard;
insert into public.suppliers (id, supplier_number, name) values ('00000000-0000-0000-0000-00000000a001', 'SUP-TEST', 'test');
insert into public.partners (id, name, sort_order) values
  ('00000000-0000-0000-0000-0000000000b1', 'Partner 1', 1),
  ('00000000-0000-0000-0000-0000000000b2', 'Partner 2', 2),
  ('00000000-0000-0000-0000-0000000000b3', 'Partner 3', 3);
insert into public.partner_share_versions (partner_id, shares, effective_from)
  select id, 1, '2027-01-01' from public.partners;

-- Step 1: contract 100,000, deposit 40,000.
select pg_temp.post_now('[
  {"account":"1010","debit":4000000,"cash_account_id":"00000000-0000-0000-0000-0000000000c1"},
  {"account":"2100","credit":4000000,"client_id":"00000000-0000-0000-0000-00000000c001","project_id":"00000000-0000-0000-0000-00000000f001"}]');
select is(pg_temp.bal('2100'), 4000000::bigint, 'deposits 40,000');
select is(pg_temp.bal('4000'), 0::bigint, 'revenue 0');

-- Step 2: costs 55,000.
select pg_temp.post_now('[
  {"account":"1150","debit":5500000,"project_id":"00000000-0000-0000-0000-00000000f001"},
  {"account":"2000","credit":5500000,"supplier_id":"00000000-0000-0000-0000-00000000a001"}]');
select is(pg_temp.bal('1150'), 5500000::bigint, 'WIP 55,000');
select is(pg_temp.net_profit(), 0::bigint, 'profit 0');

-- Step 3: deliver 50%. Revenue 50,000, cost of sales 27,500.
select pg_temp.post_now('[
  {"account":"2100","debit":4000000,"client_id":"00000000-0000-0000-0000-00000000c001","project_id":"00000000-0000-0000-0000-00000000f001"},
  {"account":"1100","debit":1000000,"client_id":"00000000-0000-0000-0000-00000000c001","project_id":"00000000-0000-0000-0000-00000000f001"},
  {"account":"4000","credit":5000000,"client_id":"00000000-0000-0000-0000-00000000c001","project_id":"00000000-0000-0000-0000-00000000f001"}]');
select pg_temp.post_now('[
  {"account":"5000","debit":2750000,"project_id":"00000000-0000-0000-0000-00000000f001"},
  {"account":"1150","credit":2750000,"project_id":"00000000-0000-0000-0000-00000000f001"}]');
select is(pg_temp.bal('4000'), 5000000::bigint, '50%: revenue 50,000');
select is(pg_temp.bal('5000'), 2750000::bigint, '50%: cost of sales 27,500');
select is(pg_temp.bal('1150'), 2750000::bigint, '50%: WIP 27,500');
select is(pg_temp.bal('2100'), 0::bigint, '50%: deposits 0');
select is(pg_temp.bal('1100'), 1000000::bigint, '50%: receivable 10,000');

-- Step 4: extra cost 5,000. Total cost 60,000, cost of sales 30,000 (true-up 2,500).
select pg_temp.post_now('[
  {"account":"1150","debit":500000,"project_id":"00000000-0000-0000-0000-00000000f001"},
  {"account":"2000","credit":500000,"supplier_id":"00000000-0000-0000-0000-00000000a001"}]');
select pg_temp.post_now('[
  {"account":"5000","debit":250000,"project_id":"00000000-0000-0000-0000-00000000f001"},
  {"account":"1150","credit":250000,"project_id":"00000000-0000-0000-0000-00000000f001"}]');
select is(pg_temp.bal('5000'), 3000000::bigint, 'extra cost: cost of sales 30,000');
select is(pg_temp.bal('1150'), 3000000::bigint, 'extra cost: WIP 30,000');

-- Step 5: deliver the rest. Revenue 100,000, cost of sales 60,000, WIP 0, receivable 60,000.
select pg_temp.post_now('[
  {"account":"1100","debit":5000000,"client_id":"00000000-0000-0000-0000-00000000c001","project_id":"00000000-0000-0000-0000-00000000f001"},
  {"account":"4000","credit":5000000,"client_id":"00000000-0000-0000-0000-00000000c001","project_id":"00000000-0000-0000-0000-00000000f001"}]');
select pg_temp.post_now('[
  {"account":"5000","debit":3000000,"project_id":"00000000-0000-0000-0000-00000000f001"},
  {"account":"1150","credit":3000000,"project_id":"00000000-0000-0000-0000-00000000f001"}]');
select is(pg_temp.bal('4000'), 10000000::bigint, 'full delivery: revenue 100,000');
select is(pg_temp.bal('5000'), 6000000::bigint, 'full delivery: cost of sales 60,000');
select is(pg_temp.bal('1150'), 0::bigint, 'full delivery: WIP exactly 0');
select is(pg_temp.bal('1100'), 6000000::bigint, 'full delivery: receivable 60,000');

-- Step 6: client pays 60,000.
select pg_temp.post_now('[
  {"account":"1010","debit":6000000,"cash_account_id":"00000000-0000-0000-0000-0000000000c1"},
  {"account":"1100","credit":6000000,"client_id":"00000000-0000-0000-0000-00000000c001","project_id":"00000000-0000-0000-0000-00000000f001"}]');
select is(pg_temp.bal('1100'), 0::bigint, 'receivable 0');

-- Step 7: operating expenses 10,000. Net profit 30,000.
select pg_temp.post_now('[
  {"account":"6000","debit":1000000,"expense_category_id":"00000000-0000-0000-0000-0000000000e1"},
  {"account":"1010","credit":1000000,"cash_account_id":"00000000-0000-0000-0000-0000000000c1"}]');
select is(pg_temp.net_profit(), 3000000::bigint, 'net profit 30,000');

-- Step 8: partner 1 withdraws 12,000. Profit is unchanged.
select pg_temp.post_now('[
  {"account":"3100","debit":1200000,"partner_id":"00000000-0000-0000-0000-0000000000b1"},
  {"account":"1010","credit":1200000,"cash_account_id":"00000000-0000-0000-0000-0000000000c1"}]');
select is(pg_temp.net_profit(), 3000000::bigint, 'net profit still 30,000');

-- Step 9: distribute equally, using the stored shares.
select pg_temp.post_now((
  select jsonb_build_array(jsonb_build_object('account', '3200', 'debit', 3000000)) || jsonb_agg(jsonb_build_object(
    'account', '3100', 'credit', part, 'partner_id', partner_id) order by sort_order)
  from (
    select p.id partner_id, p.sort_order, s.part
    from public.partners p
    join lateral (select (public.split_by_shares(pg_temp.net_profit(),
      (select array_agg(v.shares order by q.sort_order) from public.partner_share_versions v join public.partners q on q.id = v.partner_id)))[p.sort_order] part) s on true
  ) d));
select is(pg_temp.net_profit(), 3000000::bigint, 'net profit unchanged by distribution');
select is((select balance from public.trial_balance where code = '3100'), 1800000::bigint, 'partner accounts together owed 18,000 (30,000 earned minus 12,000 drawn)');
select is((select sum(credit - debit) from public.journal_lines where account_code = '3100' and partner_id = '00000000-0000-0000-0000-0000000000b1'),
  -200000::numeric, 'partner 1 balance -2,000');
select is((select sum(credit - debit) from public.journal_lines where account_code = '3100' and partner_id = '00000000-0000-0000-0000-0000000000b2'),
  1000000::numeric, 'partner 2 balance +10,000');
select is((select sum(credit - debit) from public.journal_lines where account_code = '3100' and partner_id = '00000000-0000-0000-0000-0000000000b3'),
  1000000::numeric, 'partner 3 balance +10,000');
select is((select sum(total_debit) - sum(total_credit) from public.trial_balance), 0::numeric, 'the trial balance balances');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select balance from public.trial_balance where code = '4000'), 10000000::bigint, 'a normal user reads the trial balance');
reset role;

select * from finish();
rollback;
