begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Overnight part 4: profit lines, closing checklist, distribution, partner figures, share correction, fixed assets.
-- u1 has every capability, u2 only finance.post.
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000e' || n)::uuid, 'close_user' || n || '@users.invalid' from generate_series(1, 2) n;
insert into public.profiles (id, username, display_name_ar, must_change_password)
select ('00000000-0000-0000-0000-0000000000e' || n)::uuid, 'close_user' || n, 'مستخدم', false from generate_series(1, 2) n;
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000e2' and capability <> 'finance.post';

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
create function pg_temp.act(p_n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000000000e' || p_n)::uuid, 'role', 'authenticated')::text, true) $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Cairo')::date $$;
create function pg_temp.m(p_back int) returns date language sql as $$
  select (date_trunc('month', pg_temp.today()) - make_interval(months => p_back))::date $$;
create function pg_temp.net(p_code text) returns bigint language sql as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code = p_code $$;
create function pg_temp.pnet(p_code text, p_partner text) returns bigint language sql as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code = p_code and partner_id = pg_temp.id(p_partner) $$;
create function pg_temp.fig(p_partner text, p_col text) returns bigint language plpgsql as $$
declare v bigint;
begin
  execute format('select %I from public.partner_figures where partner_id = $1', p_col) into v using pg_temp.id(p_partner);
  return v;
end $$;
create function pg_temp.opex(p_amount bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'operating_expense', 'expense_category_id', pg_temp.id('rent'), 'amount', p_amount)) $$;
create function pg_temp.check_code(p_month date, p_code text) returns bigint language sql as $$
  select items from public.closing_checklist(p_month) where code = p_code $$;

set local role authenticated;
select pg_temp.act(1);
insert into ids select 'cash', public.upsert_cash_account(null, 'Safe', true);
insert into ids select 'cash2', public.upsert_cash_account(null, 'Empty safe', true);
insert into ids select 'rent', public.upsert_expense_category(null, 'Rent', true);
insert into ids select 'p1', public.upsert_partner(null, 'One', 1, true, null);
insert into ids select 'p2', public.upsert_partner(null, 'Two', 2, true, null);
insert into ids select 'p3', public.upsert_partner(null, 'Three', 3, true, null);
select public.add_partner_share_version(pg_temp.id(k), 1, pg_temp.m(5)) from (values ('p1'), ('p2'), ('p3')) v(k);
-- Partner three goes to two shares part-way through month -2.
insert into ids select 'v3b', public.add_partner_share_version(pg_temp.id('p3'), 2, pg_temp.m(2) + 10);

-- Cash to work with (partner capital is not profit), then a profit in month -3 and a loss in month -2.
select public.post_partner_capital(gen_random_uuid(), pg_temp.id('p1'), 5000000, 'cash', pg_temp.id('cash'), pg_temp.m(3) + 1);
select public.post_other_income(gen_random_uuid(), 100001, 'cash', pg_temp.id('cash'), 'profit month', pg_temp.m(3) + 2);
select public.post_expense(gen_random_uuid(), pg_temp.opex(100001), 'cash', pg_temp.id('cash'), pg_temp.m(2) + 3);

-- ================================================ 1. profit lines match the summary
select is((select sum(amount)::bigint from public.profit_lines where period_month = pg_temp.m(3)),
  (select net_profit from public.profit_summary where period_month = pg_temp.m(3)), '1: the lines of a month add up to its profit');
select is((select net_profit from public.profit_summary where period_month = pg_temp.m(3)), 100001::bigint, '1: month -3 profit');
select is((select net_profit from public.profit_summary where period_month = pg_temp.m(2)), -100001::bigint, '1: month -2 loss');
select is((select is_provisional from public.profit_summary where period_month = pg_temp.m(3)), true, '1: an open month is provisional');

-- ================================================ 2. closing checklist
select is(pg_temp.check_code(pg_temp.m(2), 'open_custody'), 0::bigint, '2: no custody open');
select public.give_custody(gen_random_uuid(), '00000000-0000-0000-0000-0000000000e1', 50000, 'cash', pg_temp.id('cash'));
select is(pg_temp.check_code(pg_temp.m(2), 'open_custody'), 1::bigint, '2: one open custody');
select public.post_expense(gen_random_uuid(), pg_temp.opex(1000), 'cash', pg_temp.id('cash2'), null, null, null, 'testing a negative safe');
select is(pg_temp.check_code(pg_temp.m(2), 'negative_cash'), 1::bigint, '2: one safe below zero');
select is(pg_temp.check_code(pg_temp.m(2), 'stock_difference'), 0::bigint, '2: stock agrees with the ledger');
select is(pg_temp.check_code(pg_temp.m(2), 'pending_cheques'), 0::bigint, '2: no pending cheques');
select pg_temp.act(2);
select throws_ok($$select * from public.closing_checklist(pg_temp.m(2))$$, '42501', null, '2: the checklist needs finance.view');
select pg_temp.act(1);

-- ================================================ 3. distribution
select throws_like($$select public.finalise_distribution(gen_random_uuid(), pg_temp.m(3))$$, 'period_not_closed%', '3: only a closed month');
select public.close_period(pg_temp.m(3));
select public.close_period(pg_temp.m(2));
select is((select is_provisional from public.profit_summary where period_month = pg_temp.m(3)), false, '3: a closed month is final');
select throws_like($$select public.finalise_distribution(gen_random_uuid(), pg_temp.m(2))$$, 'earlier_not_distributed%', '3: in order, oldest first');
select pg_temp.act(2);
select throws_ok($$select public.finalise_distribution(gen_random_uuid(), pg_temp.m(3))$$, '42501', null, '3: closing a month is not for every finance user');
select pg_temp.act(1);
select public.set_setting('company.retention_percent', '10'::jsonb);
insert into ids select 'd3', public.finalise_distribution('00000000-0000-0000-0000-0000000000a3', pg_temp.m(3));
select is(public.finalise_distribution('00000000-0000-0000-0000-0000000000a3', pg_temp.m(3)), pg_temp.id('d3'), '3: the same request id gives the same distribution');
select results_eq($$select net_profit, retention_amount, distributable from public.distributions where id = pg_temp.id('d3')$$,
  $$values (100001::bigint, 10000::bigint, 90001::bigint)$$, '3: 10% stays in the company, the rest is distributed');
select results_eq($$select s.amount from public.distribution_shares s join public.partners p on p.id = s.partner_id
  where s.distribution_id = pg_temp.id('d3') order by p.sort_order$$, $$values (30001::bigint), (30000::bigint), (30000::bigint)$$,
  '3: largest remainder, the tie goes to the first partner');
select is((select sum(shares)::int from public.distribution_shares where distribution_id = pg_temp.id('d3')), 3, '3: the snapshot keeps the shares used');
select results_eq($$select e.entry_date, e.relates_to_month from public.journal_entries e where e.source_type = 'distribution' and e.source_id = pg_temp.id('d3')$$,
  $$select pg_temp.today(), pg_temp.m(3)$$, '3: posted today, tagged with the month it belongs to');
select is(pg_temp.pnet('3100', 'p1'), -30001::bigint, '3: credited to the partner current account');
select is(pg_temp.net('3200'), 90001::bigint, '3: debited to retained earnings');
select throws_like($$select public.finalise_distribution(gen_random_uuid(), pg_temp.m(3))$$, 'distribution_exists%', '3: not twice');

-- The loss month, with partner three at two shares: 1, 1, 2.
insert into ids select 'd2', public.finalise_distribution(gen_random_uuid(), pg_temp.m(2));
select results_eq($$select s.amount from public.distribution_shares s join public.partners p on p.id = s.partner_id
  where s.distribution_id = pg_temp.id('d2') order by p.sort_order$$, $$values (-25000::bigint), (-25000::bigint), (-50001::bigint)$$,
  '3: a loss splits the same way, by the share version at month end');
select is((select retention_amount from public.distributions where id = pg_temp.id('d2')), 0::bigint, '3: nothing is held back from a loss');
select is((select sum(amount)::bigint from public.distribution_shares where distribution_id = pg_temp.id('d2')), -100001::bigint, '3: the parts add up to the loss');
select is((select count(*) from public.distribution_shares where distribution_id = pg_temp.id('d3') and share_version_id is not null), 3::bigint, '3: each part names its share version');

select throws_like($$select public.reopen_period(pg_temp.m(2), 'x')$$, '%distribution is finalised%', '3: a distributed month stays closed');

-- ================================================ 4. four separate figures
select is(pg_temp.fig('p1', 'entitlement'), 5001::bigint, '4: entitlement of partner one');
select is(pg_temp.fig('p1', 'balance'), 5001::bigint, '4: balance of partner one');
select is(pg_temp.fig('p3', 'balance'), -20001::bigint, '4: partner three owes the company');
create temp table before_profit as select coalesce(sum(net_profit), 0)::bigint v from public.profit_summary;
grant all on before_profit to authenticated;
select public.post_partner_withdrawal(gen_random_uuid(), pg_temp.id('p1'), 12000, 'cash', pg_temp.id('cash'));
select is(pg_temp.fig('p1', 'withdrawals'), 12000::bigint, '4: withdrawals are their own figure');
select is(pg_temp.fig('p1', 'balance'), -6999::bigint, '4: and lower the balance');
select is(pg_temp.fig('p1', 'entitlement'), 5001::bigint, '4: not the entitlement');
select is((select coalesce(sum(net_profit), 0)::bigint from public.profit_summary), (select v from before_profit), '4: and never the profit');
select is(pg_temp.fig('p1', 'available_cash'), 0::bigint, '4: nothing to take when the balance is negative');
select is(pg_temp.fig('p2', 'available_cash'), 5000::bigint, '4: the balance, while the company has the cash');
select is(pg_temp.fig('p2', 'company_cash'), pg_temp.net('1010'), '4: against the real cash of the company');

-- ================================================ 5. reversing, latest only
select throws_like($$select public.reverse_distribution(gen_random_uuid(), pg_temp.id('d3'), 'x')$$, 'not_latest_distribution%', '5: only the latest');
select throws_like($$select public.reverse_distribution(gen_random_uuid(), pg_temp.id('d2'), ' ')$$, 'reason_required%', '5: with a reason');
-- Share correction while the distribution stands.
select throws_like($$select public.correct_partner_share(pg_temp.id('p3'), pg_temp.m(2) + 10, 3, 'typo')$$, 'share_in_use%', '5: a share a distribution used cannot be corrected');
select public.reverse_distribution(gen_random_uuid(), pg_temp.id('d2'), 'wrong month');
select is((select state from public.distributions where id = pg_temp.id('d2')), 'reversed', '5: reversed');
select is(pg_temp.fig('p3', 'balance'), 30000::bigint, '5: figures come back');
select is((select distribution_finalised from public.accounting_periods where period_month = pg_temp.m(2)), false, '5: the month is not finalised any more');
select throws_like($$select public.reverse_distribution(gen_random_uuid(), pg_temp.id('d2'), 'again')$$, 'already_reversed%', '5: not twice');
select lives_ok($$select public.correct_partner_share(pg_temp.id('p3'), pg_temp.m(2) + 10, 3, 'typed 2, meant 3')$$, '5: once no distribution stands, the same date can be corrected');
select is((select shares from public.partner_share_versions where id = pg_temp.id('v3b')), 3, '5: the new number');
select throws_like($$select public.correct_partner_share(pg_temp.id('p3'), pg_temp.m(2) + 10, 4, ' ')$$, 'reason_required%', '5: a reason is needed');
select throws_like($$select public.correct_partner_share(pg_temp.id('p3'), pg_temp.m(2) + 11, 4, 'x')$$, '%not found%', '5: only an existing date');
select throws_like($$select public.correct_partner_share(pg_temp.id('p1'), pg_temp.m(5), 9, 'typo')$$, 'share_in_use%', '5: the share month -3 used stays');
select throws_ok($$update public.partner_share_versions set shares = 9$$, '42501', null, '5: no direct edits');
select throws_ok($$delete from public.distributions$$, '42501', null, '5: no deleting distributions');
select lives_ok($$select public.finalise_distribution(gen_random_uuid(), pg_temp.m(2))$$, '5: the month can be distributed again');
select results_eq($$select s.amount from public.distribution_shares s join public.distributions d on d.id = s.distribution_id join public.partners p on p.id = s.partner_id
  where d.state = 'posted' and d.period_month = pg_temp.m(2) order by p.sort_order$$,
  $$values (-20000::bigint), (-20000::bigint), (-60001::bigint)$$, '5: with the corrected shares 1, 1, 3');

-- ================================================ 6. fixed assets
insert into ids select 'a1', public.create_fixed_asset('Printer', 1200000, pg_temp.m(4));
select is(public.run_depreciation(gen_random_uuid(), pg_temp.m(1)), null, '6: with no useful life, nothing is depreciated');
select throws_like($$select public.set_asset_useful_life(pg_temp.id('a1'), 12, pg_temp.m(2))$$, 'period_closed%', '6: depreciation cannot start in a closed month');
select public.set_asset_useful_life(pg_temp.id('a1'), 12, pg_temp.m(1));
select throws_like($$select public.run_depreciation(gen_random_uuid(), pg_temp.m(0))$$, 'month_not_ended%', '6: only after the month ends');
insert into ids select 'r1', public.run_depreciation('00000000-0000-0000-0000-0000000000b1', pg_temp.m(1));
select is(public.run_depreciation('00000000-0000-0000-0000-0000000000b1', pg_temp.m(1)), pg_temp.id('r1'), '6: the same request id, the same run');
select is(pg_temp.net('6100'), 100000::bigint, '6: a twelfth of the cost');
select is(pg_temp.net('1590'), -100000::bigint, '6: into accumulated depreciation');
select is((select book_value from public.fixed_asset_register where id = pg_temp.id('a1')), 1100000::bigint, '6: book value');
select lives_ok($$select * from public.fixed_asset_register$$, '6: every column of the register is readable by a normal user');
select is((select monthly_depreciation from public.fixed_asset_register where id = pg_temp.id('a1')), 100000::bigint, '6: the monthly amount is shown');
select throws_like($$select public.run_depreciation(gen_random_uuid(), pg_temp.m(1))$$, 'depreciation_exists%', '6: a month runs once');
select throws_like($$select public.set_asset_useful_life(pg_temp.id('a1'), 6, pg_temp.m(1))$$, 'depreciation_started%', '6: the life is fixed once depreciation was posted');
select is((select (net_profit) from public.profit_summary where period_month = pg_temp.m(1)), -100000::bigint, '6: depreciation lowers that month profit');
select is(pg_temp.check_code(pg_temp.m(1), 'asset_register_difference'), 1::bigint, '6: the register cost is not in 1500 yet: shown, not hidden');
select public.reverse_depreciation(gen_random_uuid(), pg_temp.id('r1'), 'wrong life');
select is(pg_temp.net('6100') + pg_temp.net('1590'), 0::bigint, '6: reversed');
select is(pg_temp.net('6100'), 0::bigint, '6: the month shows no depreciation after a reversal');
select lives_ok($$select public.run_depreciation(gen_random_uuid(), pg_temp.m(1))$$, '6: and can run again');
select is((select sum(x.a)::bigint from (select round(1000 * k::numeric / 3) - round(1000 * (k - 1)::numeric / 3) a from generate_series(1, 3) k) x), 1000::bigint,
  '6: cumulative rounding: the parts add up to the cost');

-- ================================================ 7. access
select pg_temp.act(2);
select throws_ok($$select public.reverse_distribution(gen_random_uuid(), pg_temp.id('d3'), 'x')$$, '42501', null, '7: reversing a distribution needs periods.close');
select is((select count(*) from public.partner_figures), 0::bigint, '7: partner figures need partners.view');
select pg_temp.act(1);

select * from finish();
rollback;
