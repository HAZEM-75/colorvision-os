begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Opening balances, called through the public functions as a normal user.
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000b' || n)::uuid, 'open_user' || n || '@users.invalid' from generate_series(1, 3) n;
insert into public.profiles (id, username, display_name_ar, must_change_password)
select ('00000000-0000-0000-0000-0000000000b' || n)::uuid, 'open_user' || n, 'مستخدم', false from generate_series(1, 3) n;

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
create function pg_temp.u(p_n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000b' || p_n)::uuid $$;
create function pg_temp.act(p_n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p_n), 'role', 'authenticated')::text, true) $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Cairo')::date $$;
create function pg_temp.month_start(p_back int) returns date language sql as $$
  select (date_trunc('month', pg_temp.today()) - make_interval(months => p_back))::date $$;
-- The go-live date is the first day of last month.
create function pg_temp.go_live() returns date language sql as $$ select pg_temp.month_start(1) $$;
create function pg_temp.net(p_code text) returns bigint language sql as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code = p_code $$;
create function pg_temp.pnet(p_code text, p_project uuid) returns bigint language sql as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code = p_code and project_id = p_project $$;
create function pg_temp.balance_project(p_k text) returns uuid language sql as $$
  select id from public.projects where opening_kind = 'client_balance' and client_id = pg_temp.id(p_k) $$;
create function pg_temp.balance_projects(p_k text) returns bigint language sql as $$
  select count(*) from public.projects where opening_kind = 'client_balance' and client_id = pg_temp.id(p_k) $$;
create function pg_temp.project(p_k text, p_quantity numeric, p_price bigint) returns void language plpgsql as $$
declare
  v_q uuid := public.create_quotation(pg_temp.id('c1'), 'execution', p_k);
begin
  perform public.save_quotation_draft(q.id, q.client_id, q.division, p_k, q.request_date, jsonb_build_array(jsonb_build_object(
    'description', 'x', 'pricing_mode', 'unit', 'expected_cost', 1, 'quantity', p_quantity, 'unit_price', p_price)), q.updated_at)
  from public.quotations q where q.id = v_q;
  perform public.send_quotation(v_q);
  perform public.accept_quotation(v_q, 'phone', 'Ali');
  insert into ids values (p_k, public.convert_quotation_to_project(v_q));
end $$;
create function pg_temp.client_debt(p_k text, p_amount bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'client_debt', 'client_id', pg_temp.id(p_k), 'amount', p_amount)) $$;
-- Every kind of line. Debits 1,600,000 and credits 1,090,000, so 3900 takes 510,000.
-- Without p_open_project the open project is new, with it the line names the project that already exists.
create function pg_temp.all_lines(p_with_open boolean, p_open_project uuid default null) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('kind', 'cash', 'cash_account_id', pg_temp.id('cash'), 'amount', 1000000),
    jsonb_build_object('kind', 'client_debt', 'client_id', pg_temp.id('c1'), 'amount', 300000),
    jsonb_build_object('kind', 'supplier', 'supplier_id', pg_temp.id('s1'), 'amount', 200000),
    jsonb_build_object('kind', 'supplier_advance', 'supplier_id', pg_temp.id('s2'), 'amount', 50000),
    jsonb_build_object('kind', 'contractor', 'contractor_id', pg_temp.id('k1'), 'amount', 120000),
    jsonb_build_object('kind', 'custody', 'employee_id', pg_temp.u(2), 'amount', 40000),
    jsonb_build_object('kind', 'partner_current', 'partner_id', pg_temp.id('pa'), 'amount', 70000),
    jsonb_build_object('kind', 'partner_capital', 'partner_id', pg_temp.id('pa'), 'amount', 500000),
    jsonb_build_object('kind', 'fixed_asset', 'description', 'Printer', 'amount', 150000))
  || case
    when not p_with_open then '[]'::jsonb
    when p_open_project is null then jsonb_build_array(jsonb_build_object('kind', 'open_project', 'client_id', pg_temp.id('c2'),
      'title', 'Open job', 'deposit', 200000, 'cost_to_date', 60000,
      'items', jsonb_build_array(jsonb_build_object('description', 'Banner', 'quantity', 10, 'unit_price', 100000, 'expected_cost', 60000))))
    else jsonb_build_array(jsonb_build_object('kind', 'open_project', 'project_id', p_open_project, 'deposit', 200000, 'cost_to_date', 60000))
  end $$;

set local role authenticated;
select pg_temp.act(1);
insert into ids select 'c1', public.create_client('Client one');
insert into ids select 'c2', public.create_client('Client two');
insert into ids select 'c3', public.create_client('Client three');
insert into ids select 'cash', public.upsert_cash_account(null, 'Safe', true);
insert into ids select 's1', public.upsert_supplier(null, 'Supplier one');
insert into ids select 's2', public.upsert_supplier(null, 'Supplier two');
insert into ids select 'k1', public.upsert_contractor(null, 'Contractor');
insert into ids select 'pa', public.upsert_partner(null, 'Partner', 1, true, null);

-- ================================================ 1. no project exists yet
select is((select count(*) from public.projects), 0::bigint, '1: the database holds no project');
select lives_ok($$select public.post_opening_balances(gen_random_uuid(), pg_temp.go_live(), pg_temp.client_debt('c1', 500000))$$,
  '1: a client debt is posted with no project in the database');
select is(pg_temp.balance_projects('c1'), 1::bigint, '1: and the client gets exactly one balance project');
select is(pg_temp.pnet('1100', pg_temp.balance_project('c1')), 500000::bigint, '1: carrying the whole debt');
insert into ids select 'ob1', id from public.opening_balances where state = 'posted';
select lives_ok($$select public.reverse_opening_balances(pg_temp.id('ob1'), 'wrong figure', gen_random_uuid())$$, '1: reversed with a reason');
select is(pg_temp.pnet('1100', pg_temp.balance_project('c1')), 0::bigint, '1: the debt is gone again');

-- ================================================ 2. one project exists
select pg_temp.project('p1', 10, 1000);
select is((select count(*) from public.projects), 2::bigint, '2: one normal project and the balance project of client one');
select lives_ok($$select public.post_opening_balances(gen_random_uuid(), pg_temp.go_live(),
  pg_temp.client_debt('c1', 500000) || pg_temp.client_debt('c2', 250000))$$, '2: two client debts next to an existing project');
select is(pg_temp.balance_projects('c1'), 1::bigint, '2: the balance project of client one is reused');
select is(pg_temp.balance_projects('c2'), 1::bigint, '2: client two gets one');
select is((select count(*) from public.projects), 3::bigint, '2: and nothing else was created');
select is(pg_temp.pnet('1100', pg_temp.balance_project('c2')), 250000::bigint, '2: client two owes 250,000');
select public.reverse_opening_balances(id, 'again', gen_random_uuid()) from public.opening_balances where state = 'posted';

-- ================================================ 3. several projects exist
select pg_temp.project('p2', 10, 1000);
select pg_temp.project('p3', 10, 1000);
select is((select count(*) from public.projects), 5::bigint, '3: five projects');
select lives_ok($$select public.post_opening_balances(gen_random_uuid(), pg_temp.go_live(),
  pg_temp.client_debt('c1', 500000) || pg_temp.client_debt('c3', 100000))$$, '3: a debt is posted with several projects around');
select is(pg_temp.balance_projects('c3'), 1::bigint, '3: one balance project for client three, not one per existing project');
select is(pg_temp.balance_projects('c1'), 1::bigint, '3: still one for client one');
select is((select count(*) from public.projects), 6::bigint, '3: only client three added a project');
select is(pg_temp.pnet('1100', pg_temp.balance_project('c3')), 100000::bigint, '3: carrying its debt');
select public.reverse_opening_balances(id, 'again', gen_random_uuid()) from public.opening_balances where state = 'posted';

-- ================================================ 4. every kind of line
create temp table snap as select (select count(*) from public.journal_entries) as entries, (select count(*) from public.projects) as projects,
  (select count(*) from public.opening_balances) as docs, (select count(*) from public.contractor_agreements) as agreements;
grant all on snap to authenticated;
select is((public.preview_opening_balances(pg_temp.go_live(), pg_temp.all_lines(true)) ->> 'difference')::bigint, 510000::bigint,
  '4: the preview shows the difference that goes to 3900');
select results_eq($$select (select count(*) from public.journal_entries), (select count(*) from public.projects),
  (select count(*) from public.opening_balances), (select count(*) from public.contractor_agreements)$$,
  $$select entries, projects, docs, agreements from snap$$, '4: the preview wrote nothing, not even the new project or agreement');
select lives_ok($$select public.post_opening_balances(gen_random_uuid(), pg_temp.go_live(), pg_temp.all_lines(true), 'go live')$$, '4: every kind posts');
insert into ids select 'ob4', id from public.opening_balances where state = 'posted';
insert into ids select 'op', id from public.projects where opening_kind = 'open_project';
select is((select difference from public.opening_balances where id = pg_temp.id('ob4')), 510000::bigint, '4: the difference is stored on the document');
select is(pg_temp.net('3900'), -510000::bigint, '4: and visible in 3900');
select is((select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines), 0::bigint, '4: the ledger balances');
select results_eq($$select pg_temp.net('1010'), pg_temp.net('1100'), pg_temp.net('2000'), pg_temp.net('1310'), pg_temp.net('1300'),
  pg_temp.net('3100'), pg_temp.net('3000'), pg_temp.net('1500'), pg_temp.net('2100'), pg_temp.net('1150')$$,
  $$values (1000000::bigint, 300000::bigint, -320000::bigint, 50000::bigint, 40000::bigint, -70000::bigint, -500000::bigint,
    150000::bigint, -200000::bigint, 60000::bigint)$$, '4: every account carries its line');
select is((select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code ~ '^[456]'), 0::bigint,
  '4: no revenue or expense, so the profit is unchanged');
select is((select count(*) from public.projects where opening_kind = 'open_project'), 1::bigint, '4: one open project');
select is((select sum(net_value)::bigint from public.project_deliverables where project_id = pg_temp.id('op')), 1000000::bigint,
  '4: its contract is the undelivered remainder');
select throws_like($$select public.post_opening_balances(gen_random_uuid(), pg_temp.go_live(), pg_temp.client_debt('c3', 1))$$,
  'opening_already_posted%', '4: a second document is refused while one is posted');

-- ================================================ 5. the remainder of the open project is delivered
select public.waive_deliverable_qc(id, 'opening remainder') from public.project_deliverables where project_id = pg_temp.id('op');
select lives_ok($$select public.confirm_delivery(gen_random_uuid(), pg_temp.id('op'), jsonb_build_array(jsonb_build_object(
  'deliverable_id', (select id from public.project_deliverables where project_id = pg_temp.id('op')), 'quantity', 4)), 'Ali')$$,
  '5: four of ten pieces are delivered');
select is(pg_temp.pnet('4000', pg_temp.id('op')), -400000::bigint, '5: only the delivered part is revenue');
select is(pg_temp.net('4000'), -400000::bigint, '5: earlier deliveries never became revenue');
select is(pg_temp.pnet('5000', pg_temp.id('op')), 24000::bigint, '5: the cost to date follows the delivered share');
select is(pg_temp.pnet('1150', pg_temp.id('op')), 36000::bigint, '5: the rest stays in work in progress');
select is(pg_temp.pnet('2100', pg_temp.id('op')), 0::bigint, '5: the deposit is used');
select is(pg_temp.pnet('1100', pg_temp.id('op')), 200000::bigint, '5: and the client owes the difference');

-- ================================================ 6. an old debt is paid
select lives_ok($$select public.post_client_receipt(gen_random_uuid(), jsonb_build_array(jsonb_build_object(
  'project_id', pg_temp.balance_project('c1'), 'amount', 100000)), 'cash', pg_temp.id('cash'), p_warning_reason => 'test')$$, '6: a receipt for the old debt');
select is(pg_temp.pnet('1100', pg_temp.balance_project('c1')), 200000::bigint, '6: the debt falls to 200,000');
select is(pg_temp.net('1010'), 1100000::bigint, '6: and the safe holds the opening cash and the receipt');
select is(pg_temp.net('4000'), -400000::bigint, '6: a receipt is not revenue');

-- ================================================ 7. reverse and post again after deliveries
select lives_ok($$select public.reverse_opening_balances(pg_temp.id('ob4'), 'wrong cash figure', gen_random_uuid())$$, '7: reversed after a delivery and a receipt');
select is((select state from public.opening_balances where id = pg_temp.id('ob4')), 'reversed', '7: the document is reversed');
select throws_like($$select public.reverse_opening_balances(pg_temp.id('ob4'), 'again', gen_random_uuid())$$, 'already_reversed%', '7: not twice');
select throws_like($$select public.post_opening_balances(gen_random_uuid(), pg_temp.go_live(), pg_temp.all_lines(false))$$,
  'open_project_left_out%', '7: a correction must name the open project of the reversed document');
select lives_ok($$select public.post_opening_balances(gen_random_uuid(), pg_temp.go_live(), pg_temp.all_lines(true, pg_temp.id('op')), 'corrected')$$,
  '7: the corrected document names it and posts');
select is((select count(*) from public.projects where opening_kind = 'open_project'), 1::bigint, '7: still one open project');
select is((select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines), 0::bigint, '7: the ledger balances');
select is(pg_temp.net('4000'), -400000::bigint, '7: revenue is not doubled');
select is(pg_temp.pnet('5000', pg_temp.id('op')) + pg_temp.pnet('1150', pg_temp.id('op')), 60000::bigint, '7: the cost to date is counted once');
select is(pg_temp.pnet('1100', pg_temp.id('op')), 200000::bigint, '7: the open project owes what it owed');
select is(pg_temp.pnet('1100', pg_temp.balance_project('c1')), 200000::bigint, '7: and so does the old debt after its receipt');
insert into ids select 'ob7', id from public.opening_balances where state = 'posted';

-- ================================================ 8. once the month is closed
select lives_ok($$select public.close_period(pg_temp.go_live())$$, '8: the month of the go-live date is closed');
select throws_like($$select public.reverse_opening_balances(pg_temp.id('ob7'), 'late', gen_random_uuid())$$, 'opening_locked%',
  '8: the opening balances can no longer be reversed');
select is((select state from public.opening_balances where id = pg_temp.id('ob7')), 'posted', '8: and stay posted');

select * from finish();
rollback;
