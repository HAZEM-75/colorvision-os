begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Everything goes through the public functions as a normal user.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'delivery_user@users.invalid'),
  ('00000000-0000-0000-0000-0000000000a2', 'delivery_reader@users.invalid'),
  ('00000000-0000-0000-0000-0000000000a3', 'delivery_blind@users.invalid');
insert into public.profiles (id, username, display_name_ar, must_change_password) values
  ('00000000-0000-0000-0000-0000000000a1', 'delivery_user', 'مستخدم', false),
  ('00000000-0000-0000-0000-0000000000a2', 'delivery_reader', 'مستخدم', false),
  ('00000000-0000-0000-0000-0000000000a3', 'delivery_blind', 'مستخدم', false);
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a2' and capability in ('delivery.confirm', 'finance.post');
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a3' and capability like 'finance.%';

create temp table ids (k text primary key, id uuid);
create temp table snaps (k text primary key, v jsonb);
grant all on ids, snaps to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
create function pg_temp.act(p_n int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-0000-0000-0000000000a' || p_n, 'role', 'authenticated')::text, true) $$;
create function pg_temp.net(p_code text, p_k text default null) returns bigint language sql as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code = p_code
    and (p_k is null or pg_temp.id(p_k) in (project_id, supplier_id, contractor_id, employee_id, partner_id, cash_account_id)) $$;
create function pg_temp.profit() returns bigint language sql as $$ select coalesce(sum(net_profit), 0)::bigint from public.profit_summary $$;
-- Revenue, cost of sales, WIP, deposit, receivable.
create function pg_temp.state(p_k text) returns bigint[] language sql as $$
  select array[-pg_temp.net('4000', p_k), pg_temp.net('5000', p_k), pg_temp.net('1150', p_k), -pg_temp.net('2100', p_k), pg_temp.net('1100', p_k)] $$;
create function pg_temp.snap() returns jsonb language sql as $$
  select jsonb_object_agg(k, v) from (
    select concat_ws('/', account_code, project_id, client_id, supplier_id, contractor_id, employee_id, partner_id, cash_account_id,
      expense_category_id) k, sum(debit - credit) v from public.journal_lines group by 1 having sum(debit - credit) <> 0) s $$;
create function pg_temp.finance(p_k text) returns text language sql as $$ select finance_state from public.project_finance_state where project_id = pg_temp.id(p_k) $$;
create function pg_temp.production(p_k text) returns text language sql as $$
  select production_state from public.project_production_state where project_id = pg_temp.id(p_k) $$;
-- Owner rule (overnight, part 1.1): without a work item a deliverable needs a written waiver. This file tests the money.
create function pg_temp.waive(p_k text) returns void language sql as $$
  select public.waive_deliverable_qc(id, 'test') from public.project_deliverables where project_id = pg_temp.id(p_k) and qc_waived_at is null $$;
create function pg_temp.project(p_k text, p_lines jsonb, p_discount numeric default null) returns void language plpgsql as $$
declare
  v_q uuid := public.create_quotation(pg_temp.id('c1'), 'execution', p_k);
begin
  perform public.save_quotation_draft(q.id, q.client_id, q.division, p_k, q.request_date, (
    select jsonb_agg('{"description":"x","pricing_mode":"unit","expected_cost":1}'::jsonb || l) from jsonb_array_elements(p_lines) l), q.updated_at,
    p_discount_percent => p_discount)
  from public.quotations q where q.id = v_q;
  perform public.send_quotation(v_q, 'test');
  perform public.accept_quotation(v_q, 'phone', 'Ali');
  insert into ids values (p_k, public.convert_quotation_to_project(v_q));
  perform pg_temp.waive(p_k);
end $$;
create function pg_temp.item(p_k text, p_no int) returns uuid language sql as $$
  select id from public.project_deliverables where project_id = pg_temp.id(p_k) and deliverable_no = p_no $$;
-- p_quantities: {"deliverable_no": quantity}
create function pg_temp.lines(p_k text, p_quantities jsonb) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('deliverable_id', pg_temp.item(p_k, key::int), 'quantity', value)) from jsonb_each(p_quantities) $$;
create function pg_temp.deliver(p_k text, p_quantities jsonb) returns uuid language sql as $$
  select public.confirm_delivery(gen_random_uuid(), pg_temp.id(p_k), pg_temp.lines(p_k, p_quantities), 'Ali') $$;
create function pg_temp.bill(p_k text, p_amount bigint, p_supplier text default 's1') returns uuid language sql as $$
  select public.post_supplier_bill(gen_random_uuid(), pg_temp.id(p_supplier), jsonb_build_array(jsonb_build_object(
    'kind', 'project_cost', 'project_id', pg_temp.id(p_k), 'amount', p_amount)), p_warning_reason => 'test') $$;
create function pg_temp.receive(p_k text, p_amount bigint) returns uuid language sql as $$
  select public.post_client_receipt(gen_random_uuid(), jsonb_build_array(jsonb_build_object('project_id', pg_temp.id(p_k), 'amount', p_amount)),
    'cash', pg_temp.id('cash'), p_warning_reason => 'test') $$;
create function pg_temp.cheque(p_k text, p_amount bigint, p_number text) returns uuid language sql as $$
  select public.post_client_receipt(gen_random_uuid(), jsonb_build_array(jsonb_build_object('project_id', pg_temp.id(p_k), 'amount', p_amount)),
    'cheque', p_reference => p_number, p_cheque_bank => 'CIB', p_due_date => current_date, p_warning_reason => 'test') $$;
create function pg_temp.change(p_k text, p_line jsonb) returns void language plpgsql as $$
begin
  perform public.approve_change_order(public.create_change_order(pg_temp.id(p_k), 'x', jsonb_build_array(p_line)), 'phone', 'Ali');
  perform pg_temp.waive(p_k);
end $$;
create function pg_temp.complete(p_k text) returns void language sql as $$ select public.set_project_lifecycle(pg_temp.id(p_k), 'completed') $$;

set local role authenticated;
select pg_temp.act(1);
insert into ids values ('emp', '00000000-0000-0000-0000-0000000000a3');
insert into ids select 'cash', public.upsert_cash_account(null, 'Safe', true);
insert into ids select 'rent', public.upsert_expense_category(null, 'Rent', true);
insert into ids select 'par' || n, public.upsert_partner(null, 'Partner ' || n, n, true, null) from generate_series(1, 3) n;
insert into ids select 'c1', public.create_client('Client');
insert into ids select 's' || n, public.upsert_supplier(null, 'Supplier ' || n) from generate_series(1, 3) n;
insert into ids select 'k1', public.upsert_contractor(null, 'Contractor');

-- ================================================ 1. SPEC 5, the worked example
select pg_temp.project('p1', '[{"quantity":10,"unit_price":1000000}]');
select is(array[pg_temp.finance('p1'), pg_temp.production('p1')], array['unpaid', 'not_started'], 'a new project');
select pg_temp.receive('p1', 4000000);
select is(pg_temp.state('p1'), '{0,0,0,4000000,0}'::bigint[], 'deposit 40,000: revenue 0');
insert into ids select 'b1', pg_temp.bill('p1', 5500000);
select is(array[pg_temp.net('1150', 'p1'), pg_temp.profit()], '{5500000,0}'::bigint[], 'costs 55,000: WIP 55,000, profit 0');
insert into ids select 'd1', public.confirm_delivery('00000000-0000-0000-0000-0000000000d1', pg_temp.id('p1'), pg_temp.lines('p1', '{"1":5}'), 'Ali');
select is(pg_temp.state('p1'), '{5000000,2750000,2750000,0,1000000}'::bigint[], 'half delivered');
select is(public.confirm_delivery('00000000-0000-0000-0000-0000000000d1', pg_temp.id('p1'), pg_temp.lines('p1', '{"1":5}'), 'Ali'), pg_temp.id('d1'),
  'the same request returns the same delivery');
select throws_like($$select public.confirm_delivery('00000000-0000-0000-0000-0000000000d1', pg_temp.id('p1'), pg_temp.lines('p1', '{"1":4}'), 'Ali')$$,
  'request_id_reused%', 'with other content it is an error');
select results_eq($$select delivered_quantity, (select count(*) from public.project_deliveries) from public.project_deliverables where id = pg_temp.item('p1', 1)$$,
  $$values (5::numeric, 1::bigint)$$, 'and it was delivered once');
select is(array[pg_temp.finance('p1'), pg_temp.production('p1')], array['partially_paid', 'partially_delivered'], 'both states moved');
select pg_temp.bill('p1', 500000);
select is(pg_temp.state('p1'), '{5000000,3000000,3000000,0,1000000}'::bigint[], 'extra cost 5,000');
select pg_temp.deliver('p1', '{"1":5}');
select is(pg_temp.state('p1'), '{10000000,6000000,0,0,6000000}'::bigint[], 'the rest delivered: WIP 0, receivable 60,000');
select pg_temp.receive('p1', 6000000);
select is(pg_temp.net('1100', 'p1'), 0::bigint, 'the client paid 60,000: receivable 0');
select public.post_expense(gen_random_uuid(), jsonb_build_array(jsonb_build_object('kind', 'operating_expense', 'expense_category_id', pg_temp.id('rent'),
  'amount', 1000000)), 'cash', pg_temp.id('cash'));
select is(pg_temp.profit(), 3000000::bigint, 'operating expenses 10,000: net profit 30,000');
select public.post_partner_withdrawal(gen_random_uuid(), pg_temp.id('par1'), 1200000, 'cash', pg_temp.id('cash'));
select is(pg_temp.profit(), 3000000::bigint, 'partner 1 withdraws 12,000: net profit still 30,000');
select is(public.split_by_shares(pg_temp.profit(), '{1,1,1}'), '{1000000,1000000,1000000}'::bigint[], 'the split is 10,000 each');
select results_eq($$select s.share - pg_temp.net('3100', 'par' || s.n) from unnest(public.split_by_shares(pg_temp.profit(), '{1,1,1}')) with ordinality s(share, n) order by s.n$$,
  $$values (-200000::bigint), (1000000), (1000000)$$, 'after it partner 1 would stand at -2,000, the others at +10,000');
select results_eq($$select contract_value, received, outstanding, cheques_pending, expected_cost, actual_cost, cost_suppliers, gross_profit, is_provisional, finance_state
    from public.project_accounting where project_id = pg_temp.id('p1')$$,
  $$values (10000000::bigint, 10000000::bigint, 0::bigint, 0::bigint, 1::bigint, 6000000::bigint, 6000000::bigint, 4000000::bigint, true, 'paid'::text)$$,
  'project accounting; paid but not settled, the supplier is still owed');

-- ================================================ 2. cheque used by a delivery, then bounced
select pg_temp.project('p2', '[{"quantity":4,"unit_price":250000}]');
insert into ids select 'q2', pg_temp.cheque('p2', 600000, '1001');
select results_eq($$select received, cheques_pending, outstanding, finance_state from public.project_accounting where project_id = pg_temp.id('p2')$$,
  $$values (0::bigint, 600000::bigint, 1000000::bigint, 'unpaid'::text)$$, 'an uncleared cheque is not received money');
select pg_temp.deliver('p2', '{"1":1}');
select is(pg_temp.state('p2'), '{250000,0,0,350000,0}'::bigint[], 'the delivery uses part of the cheque');
select pg_temp.deliver('p2', '{"1":2}');
select is(pg_temp.state('p2'), '{750000,0,0,0,150000}'::bigint[], 'then all of it');
select public.bounce_cheque(pg_temp.id('q2'), 'no funds', gen_random_uuid());
select is(pg_temp.state('p2'), '{750000,0,0,0,750000}'::bigint[], 'bounced: the client owes all delivered work, no negative deposit');
insert into ids select 'q3', pg_temp.cheque('p2', 900000, '1002');
select is(pg_temp.state('p2'), '{750000,0,0,150000,0}'::bigint[], 'a new cheque pays the debt, the rest is a deposit');
select public.bounce_cheque(pg_temp.id('q3'), 'no funds', gen_random_uuid());
select is(pg_temp.state('p2'), '{750000,0,0,0,750000}'::bigint[], 'and bounces too');

-- ================================================ 3. reversals after a partial delivery
select pg_temp.project('p3', '[{"quantity":4,"unit_price":250000}]');
select pg_temp.receive('p3', 300000);
insert into ids select 'b3', pg_temp.bill('p3', 400000);
insert into ids select 'd3', pg_temp.deliver('p3', '{"1":1}');
select is(pg_temp.state('p3'), '{250000,100000,300000,50000,0}'::bigint[], 'one of four delivered');
insert into snaps select 'p3', pg_temp.snap();
insert into ids select 'b3b', pg_temp.bill('p3', 100001);
select is(pg_temp.state('p3'), '{250000,125000,375001,50000,0}'::bigint[], 'another cost');
select public.reverse_money_document(pg_temp.id('b3b'), 'wrong', gen_random_uuid());
select is(pg_temp.snap(), (select v from snaps where k = 'p3'), 'reversing the cost restores every balance');
insert into ids select 'd3b', pg_temp.deliver('p3', '{"1":2.5}');
select is(pg_temp.state('p3'), '{875000,350000,50000,0,575000}'::bigint[], 'another delivery');
select throws_like($$select public.reverse_delivery(pg_temp.id('d3b'), ' ', gen_random_uuid())$$, 'reason_required%', 'reversing needs a reason');
select public.reverse_delivery(pg_temp.id('d3b'), 'returned', '00000000-0000-0000-0000-0000000000d2');
select is(pg_temp.snap(), (select v from snaps where k = 'p3'), 'reversing the delivery restores every balance');
select lives_ok($$select public.reverse_delivery(pg_temp.id('d3b'), 'returned', '00000000-0000-0000-0000-0000000000d2')$$, 'the same reversal again is harmless');
select throws_like($$select public.reverse_delivery(pg_temp.id('d3b'), 'returned', gen_random_uuid())$$, 'already_reversed%', 'a new one is refused');
select results_eq($$select state, reversal_reason, reversed_by from public.project_deliveries where id = pg_temp.id('d3b')$$,
  $$values ('reversed'::text, 'returned'::text, '00000000-0000-0000-0000-0000000000a1'::uuid)$$, 'the reversal is recorded');
select public.reverse_money_document(pg_temp.id('b3'), 'wrong', gen_random_uuid());
select is(pg_temp.state('p3'), '{250000,0,0,50000,0}'::bigint[], 'the first cost reversed after the delivery');
select public.reverse_delivery(pg_temp.id('d3'), 'returned', gen_random_uuid());
select is(pg_temp.state('p3'), '{0,0,0,300000,0}'::bigint[], 'and the first delivery: only the deposit is left');
select is((select delivered_quantity from public.project_deliverables where id = pg_temp.item('p3', 1)), 0::numeric, 'nothing is delivered');

-- ================================================ 4. change orders on a partly delivered project
select pg_temp.project('p4', '[{"quantity":10,"unit_price":100000}]');
select pg_temp.bill('p4', 500000);
select pg_temp.deliver('p4', '{"1":4}');
select is(pg_temp.state('p4'), '{400000,200000,300000,0,400000}'::bigint[], 'four of ten delivered');
select pg_temp.change('p4', '{"kind":"add","description":"more","quantity":2,"unit_price":100000,"expected_cost":0}');
select is(pg_temp.state('p4'), '{400000,166667,333333,0,400000}'::bigint[], 'added work takes a share of the cost');
select pg_temp.change('p4', jsonb_build_object('kind', 'adjust', 'deliverable_id', pg_temp.item('p4', 1), 'quantity_delta', -2, 'amount_delta', -200000));
select is(pg_temp.state('p4'), '{400000,200000,300000,0,400000}'::bigint[], 'reduced work gives it back');
select pg_temp.change('p4', jsonb_build_object('kind', 'adjust', 'deliverable_id', pg_temp.item('p4', 1), 'amount_delta', 80000));
select is(pg_temp.state('p4'), '{440000,203704,296296,0,440000}'::bigint[], 'a new price also applies to what was delivered');
select pg_temp.deliver('p4', '{"1":4,"2":2}');
select is(pg_temp.state('p4'), '{1080000,500000,0,0,1080000}'::bigint[], 'all delivered: revenue is the contract value, WIP 0');
select pg_temp.change('p4', jsonb_build_object('kind', 'adjust', 'deliverable_id', pg_temp.item('p4', 1), 'amount_delta', -80000));
select is(pg_temp.state('p4'), '{1000000,500000,0,0,1000000}'::bigint[], 'a discount after full delivery lowers revenue');

-- ================================================ 5. discounted contract in uneven parts
select pg_temp.project('p5', '[{"quantity":3,"unit_price":33333},{"quantity":7,"unit_price":14287},{"quantity":1,"unit_price":1}]', 7.77);
select pg_temp.bill('p5', 100003);
select pg_temp.deliver('p5', '{"1":1,"2":2.333}');
select pg_temp.deliver('p5', '{"1":1.001,"2":4,"3":1}');
select pg_temp.deliver('p5', '{"1":0.999,"2":0.667}');
select is(-pg_temp.net('4000', 'p5'), (select total from public.project_contracts where project_id = pg_temp.id('p5')), 'three uneven deliveries add up to the contract total');
select is(array[pg_temp.net('5000', 'p5'), pg_temp.net('1150', 'p5')], '{100003,0}'::bigint[], 'and all the cost is expensed');
select ok((select discount_amount > 0 from public.project_contracts where project_id = pg_temp.id('p5')), 'the contract really is discounted');

-- ================================================ 6. completing a project
select pg_temp.project('p6', '[{"quantity":2,"unit_price":100000}]');
select pg_temp.deliver('p6', '{"1":1}');
select throws_like($$select pg_temp.complete('p6')$$, 'not_fully_delivered%', 'not while something is undelivered');
insert into ids select 'd6', pg_temp.deliver('p6', '{"1":1}');
select throws_like($$select pg_temp.complete('p6')$$, 'not_settled%', 'nor while the client owes');
insert into ids select 'q6', pg_temp.cheque('p6', 200000, '1003');
select throws_like($$select pg_temp.complete('p6')$$, 'not_settled%', 'nor on an uncleared cheque');
select public.clear_cheque(pg_temp.id('q6'), pg_temp.id('cash'), gen_random_uuid());
select is(pg_temp.finance('p6'), 'settled', 'cleared: settled');
-- s2 is paid oldest bill first: p4b, then p6.
select pg_temp.project('p4b', '[{"quantity":1,"unit_price":100000}]');
select pg_temp.bill('p4b', 30000, 's2');
select pg_temp.bill('p6', 50000, 's2');
select throws_like($$select pg_temp.complete('p6')$$, 'not_settled%', 'nor while a supplier is owed');
select public.post_payment(gen_random_uuid(), 60000, 'cash', p_supplier_id => pg_temp.id('s2'), p_cash_account_id => pg_temp.id('cash'));
select results_eq($$select supplier_open from public.project_open_balances where project_id in (pg_temp.id('p4b'), pg_temp.id('p6')) order by 1$$,
  $$values (0::bigint), (20000)$$, 'a supplier payment settles the oldest bill first');
select public.post_payment(gen_random_uuid(), 20000, 'cash', p_supplier_id => pg_temp.id('s2'), p_cash_account_id => pg_temp.id('cash'));
insert into ids select 'g6', public.create_contractor_agreement(gen_random_uuid(), pg_temp.id('k1'), pg_temp.id('p6'), 'install', 10000, 10);
select public.accept_contractor_work(gen_random_uuid(), pg_temp.id('g6'), 10000);
select public.post_payment(gen_random_uuid(), 9000, 'cash', p_agreement_id => pg_temp.id('g6'), p_cash_account_id => pg_temp.id('cash'));
select results_eq($$select contractor_open, finance_state, cost_suppliers, cost_contractors from public.project_open_balances join public.project_accounting using (project_id, contractor_open)
    where project_id = pg_temp.id('p6')$$, $$values (1000::bigint, 'paid'::text, 50000::bigint, 10000::bigint)$$, 'held retention is still owed');
select throws_like($$select pg_temp.complete('p6')$$, 'not_settled%', 'nor while a contractor retention is held');
select public.release_retention(gen_random_uuid(), pg_temp.id('g6'), 1000);
select public.post_payment(gen_random_uuid(), 1000, 'cash', p_agreement_id => pg_temp.id('g6'), p_cash_account_id => pg_temp.id('cash'));
select pg_temp.act(3);
select is((select count(*) from public.project_accounting), 0::bigint, 'without finance.view the accounting is hidden, not shown as settled');
select throws_like($$select pg_temp.complete('p2')$$, 'not_fully_delivered%', 'that user meets the same rules');
select throws_like($$select pg_temp.complete('p4')$$, 'not_settled%', 'also about money the user cannot see');
select lives_ok($$select pg_temp.complete('p6')$$, 'and can complete a settled project');
select pg_temp.act(1);
select is((select is_provisional from public.project_accounting where project_id = pg_temp.id('p6')), false, 'the result of a completed project is final');
select throws_like($$select public.reverse_delivery(pg_temp.id('d6'), 'x', gen_random_uuid())$$, 'project_not_active%', 'a completed project is reopened before a delivery is reversed');
select lives_ok($$select public.set_project_lifecycle(pg_temp.id('p2'), 'closed_with_exception', 'client vanished')$$, 'an unsettled project closes with an exception');
select throws_like($$select pg_temp.deliver('p2', '{"1":1}')$$, 'project_not_active%', 'no delivery on a closed project');

-- ================================================ 7. contract worth nothing
select pg_temp.project('p7', '[{"quantity":2,"unit_price":0}]');
select pg_temp.bill('p7', 700);
insert into ids select 'd7', pg_temp.deliver('p7', '{"1":1}');
select is(pg_temp.state('p7'), '{0,0,700,0,0}'::bigint[], 'half delivered: the cost waits');
insert into ids select 'd7b', pg_temp.deliver('p7', '{"1":1}');
select is(pg_temp.state('p7'), '{0,700,0,0,0}'::bigint[], 'all delivered: the cost is expensed');
select public.reverse_delivery(pg_temp.id('d7b'), 'x', gen_random_uuid());
select is(pg_temp.state('p7'), '{0,0,700,0,0}'::bigint[], 'and comes back');

-- ================================================ 8. refusals, quality control, production state
select pg_temp.project('p8', '[{"quantity":2,"unit_price":1000},{"quantity":1,"unit_price":1000}]');
select throws_like($$select pg_temp.deliver('p8', '{"1":2.001}')$$, 'delivery_exceeds_quantity%', 'not more than is left');
select throws_like($$select pg_temp.deliver('p8', '{"1":0}')$$, 'lines_invalid%', 'not zero');
select throws_like($$select pg_temp.deliver('p8', '{"1":0.0001}')$$, 'lines_invalid%', 'three decimals at most');
select throws_like($$select public.confirm_delivery(gen_random_uuid(), pg_temp.id('p8'), '[]', 'Ali')$$, 'lines_invalid%', 'at least one line');
select throws_like($$select public.confirm_delivery(gen_random_uuid(), pg_temp.id('p8'), pg_temp.lines('p8', '{"1":1}') || pg_temp.lines('p8', '{"1":1}'), 'Ali')$$,
  'lines_invalid%', 'each deliverable once');
select throws_ok($$select public.confirm_delivery(gen_random_uuid(), pg_temp.id('p8'), pg_temp.lines('p4b', '{"1":1}'), 'Ali')$$, 'P0002', null, 'only of this project');
select throws_like($$select public.confirm_delivery(gen_random_uuid(), pg_temp.id('p8'), pg_temp.lines('p8', '{"1":1}'), ' ')$$,
  '%project_deliveries_recipient_required%', 'a recipient is required');
select throws_like($$select public.confirm_delivery(gen_random_uuid(), pg_temp.id('p8'), pg_temp.lines('p8', '{"1":1}'), 'Ali', current_date + 2)$$,
  'future_date_not_allowed%', 'not in the future');
select pg_temp.act(2);
select throws_ok($$select pg_temp.deliver('p8', '{"1":1}')$$, '42501', null, 'delivering needs delivery.confirm');
select throws_ok($$select public.reverse_delivery(pg_temp.id('d1'), 'x', gen_random_uuid())$$, '42501', null, 'so does reversing');
select throws_ok($$select public.keep_project_deposit(gen_random_uuid(), pg_temp.id('p3'), 'x')$$, '42501', null, 'keeping a deposit needs finance.post');
select pg_temp.act(1);
select throws_ok($$insert into public.project_deliveries (id, delivery_number, project_id, delivered_on, recipient)
  values (gen_random_uuid(), 'x', pg_temp.id('p8'), current_date, 'x')$$, '42501', null, 'the browser cannot write deliveries');
reset role;
select throws_like($$update public.project_deliveries set recipient = 'x' where id = pg_temp.id('d1')$$, 'document_locked%', 'owner: a delivery is not edited');
select throws_ok($$update public.project_delivery_lines set quantity = 1$$, '42501', null, 'owner: nor its lines');
insert into public.files (kind, storage_path, mime, size_bytes, uploaded_by) values ('proof', 'proof-x', 'image/jpeg', 1, '00000000-0000-0000-0000-0000000000a1');
insert into ids select 'proof', id from public.files where storage_path = 'proof-x';
set local role authenticated;
select throws_like($$select public.confirm_delivery(gen_random_uuid(), pg_temp.id('p8'), pg_temp.lines('p8', '{"1":1}'), 'Ali', null, pg_temp.id('proof'))$$,
  'file_not_ready%', 'the proof must have arrived');
reset role;
update public.files set state = 'confirmed', confirmed_at = now(), sha256 = repeat('a', 64) where id = pg_temp.id('proof');
set local role authenticated;

insert into ids select 'w8', public.create_work_item('printing', 'print', pg_temp.id('p8'), pg_temp.item('p8', 1));
select throws_like($$select pg_temp.deliver('p8', '{"1":1}')$$, 'qc_not_approved%', 'unapproved printing blocks its deliverable');
select is((select count(*) from public.project_deliveries where project_id = pg_temp.id('p8')), 0::bigint, 'the refused deliveries left nothing');
select public.set_work_item_state(pg_temp.id('w8'), 'cancelled', p_note => 'not needed');
insert into ids select 'w8d', public.create_work_item('design', 'design', pg_temp.id('p8'), pg_temp.item('p8', 1));
select is(pg_temp.production('p8'), 'not_started', 'production: only drafts');
select public.set_work_item_state(pg_temp.id('w8d'), 'ready');
insert into ids select 'v8', public.add_design_version(pg_temp.id('w8d'), 'https://example.invalid/a');
select is(pg_temp.production('p8'), 'in_progress', 'production: in progress');
select public.record_design_sent(pg_temp.id('v8'));
select is(pg_temp.production('p8'), 'in_review', 'production: in review');
select public.record_design_answer(pg_temp.id('v8'), 'approved', 'phone', 'Ali');
select is(pg_temp.production('p8'), 'ready_for_delivery', 'production: ready');
select lives_ok($$select public.confirm_delivery(gen_random_uuid(), pg_temp.id('p8'), pg_temp.lines('p8', '{"1":2}'), 'Ali', null, pg_temp.id('proof'), 'front gate')$$,
  'delivered with a proof file');
select is(pg_temp.production('p8'), 'partially_delivered', 'production: one item of two');
select pg_temp.deliver('p8', '{"2":1}');
select is(pg_temp.production('p8'), 'delivered', 'production: delivered');

-- ================================================ 9. cancelling, and keeping the deposit
select pg_temp.project('p9', '[{"quantity":4,"unit_price":100000}]');
insert into ids select 'r9', pg_temp.receive('p9', 300000);
insert into ids select 'q9', pg_temp.cheque('p9', 50000, '1004');
select pg_temp.bill('p9', 80000, 's3');
insert into ids select 'd9', pg_temp.deliver('p9', '{"1":1}');
select is(pg_temp.state('p9'), '{100000,20000,60000,250000,0}'::bigint[], 'before cancelling');
select throws_like($$select public.keep_project_deposit(gen_random_uuid(), pg_temp.id('p9'), 'penalty')$$, 'project_not_cancelled%', 'only of a cancelled project');
select public.set_project_lifecycle(pg_temp.id('p9'), 'cancelled', 'client left');
select is(pg_temp.state('p9'), '{100000,80000,0,250000,0}'::bigint[], 'cancelling writes the WIP off');
select throws_like($$select public.keep_project_deposit(gen_random_uuid(), pg_temp.id('p9'), 'penalty', 200001)$$, 'deposit_exceeded%', 'an uncleared cheque cannot be kept');
select throws_like($$select public.keep_project_deposit(gen_random_uuid(), pg_temp.id('p9'), ' ')$$, 'reason_required%', 'a reason is required');
select public.post_client_refund(gen_random_uuid(), pg_temp.id('p9'), 50000, 'cash', pg_temp.id('cash'));
insert into snaps select 'p9', pg_temp.snap();
insert into ids select 'dk', public.keep_project_deposit('00000000-0000-0000-0000-0000000000d9', pg_temp.id('p9'), 'penalty');
select is(public.keep_project_deposit('00000000-0000-0000-0000-0000000000d9', pg_temp.id('p9'), 'penalty'), pg_temp.id('dk'), 'the same request keeps it once');
select is(array[-pg_temp.net('4100', 'p9'), -pg_temp.net('2100', 'p9')], '{150000,50000}'::bigint[], 'the cleared rest is income, the cheque stays a deposit');
select throws_like($$select public.keep_project_deposit(gen_random_uuid(), pg_temp.id('p9'), 'penalty')$$, 'deposit_exceeded%', 'nothing is left to keep');
select results_eq($$select received, outstanding, finance_state from public.project_accounting where project_id = pg_temp.id('p9')$$,
  $$values (250000::bigint, 0::bigint, 'paid'::text)$$, 'the client owes nothing for a cancelled project, its supplier is still owed');
select public.reverse_money_document(pg_temp.id('dk'), 'gave it back', gen_random_uuid());
select is(pg_temp.snap(), (select v from snaps where k = 'p9'), 'reversing restores the deposit');
select public.bounce_cheque(pg_temp.id('q9'), 'no funds', gen_random_uuid());
select public.reverse_delivery(pg_temp.id('d9'), 'returned', gen_random_uuid());
select is(pg_temp.state('p9'), '{0,80000,0,250000,0}'::bigint[], 'a delivery of a cancelled project can be reversed, its cost stays expensed');

-- ================================================ 10. statements
select public.post_partner_capital(gen_random_uuid(), pg_temp.id('par2'), 500, 'cash', pg_temp.id('cash'));
select public.give_custody(gen_random_uuid(), pg_temp.id('emp'), 900, 'cash', pg_temp.id('cash'));
select public.settle_custody(gen_random_uuid(), pg_temp.id('emp'), jsonb_build_array(jsonb_build_object('kind', 'project_cost', 'project_id', pg_temp.id('p4b'), 'amount', 200)));
select public.post_expense(gen_random_uuid(), jsonb_build_array(jsonb_build_object('kind', 'project_cost', 'project_id', pg_temp.id('p4b'), 'amount', 77)), 'cash', pg_temp.id('cash'));
select results_eq($$select cost_suppliers, cost_contractors, cost_custody, cost_direct, actual_cost from public.project_accounting where project_id = pg_temp.id('p4b')$$,
  $$values (30000::bigint, 0::bigint, 200::bigint, 77::bigint, 30277::bigint)$$, 'actual cost by source');
select is((select bool_and(cost_suppliers + cost_contractors + cost_custody + cost_direct = actual_cost) from public.project_accounting), true, 'the sources add up everywhere');
create function pg_temp.statement(p_type text, p_k text) returns bigint language sql as $$
  select balance from public.party_statement where party_type = p_type and party_id = pg_temp.id(p_k) order by entry_date desc, seq desc limit 1 $$;
select is(pg_temp.statement('client', 'c1'), pg_temp.net('1100') + pg_temp.net('2100'), 'client statement');
select is(array[pg_temp.statement('supplier', 's2'), pg_temp.statement('supplier', 's3')], '{0,80000}'::bigint[], 'supplier statement');
select is(pg_temp.statement('contractor', 'k1'), 0::bigint, 'contractor statement');
select is(pg_temp.statement('employee', 'emp'), 700::bigint, 'employee statement');
select is(array[pg_temp.statement('partner', 'par1'), pg_temp.statement('partner_capital', 'par2')], '{-1200000,500}'::bigint[], 'partner statements');

-- ================================================ the rules hold for every project
select is((select count(*) from (select entry_id from public.journal_lines group by entry_id having sum(debit) <> sum(credit)) x), 0::bigint, 'every entry balances');
select is((select count(*) from public.project_accounting where deposit < 0 or receivable < 0 or (deposit > 0 and receivable > 0) or work_in_progress < 0), 0::bigint,
  'never a deposit and a receivable together, never a negative one');
select is((select count(*) from public.project_deliverables d where delivered_quantity <> (
  select coalesce(sum(l.quantity), 0) from public.project_delivery_lines l join public.project_deliveries v on v.id = l.delivery_id
  where l.deliverable_id = d.id and v.state = 'posted')), 0::bigint, 'the delivered quantity is the sum of the live deliveries');

select * from finish();
rollback;
