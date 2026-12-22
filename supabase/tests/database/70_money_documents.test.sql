begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Everything goes through the public functions as a normal user. Only the delivered quantity is set as the table owner:
-- deliveries arrive in the next migration.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'money_user@users.invalid'),
  ('00000000-0000-0000-0000-0000000000a2', 'money_reader@users.invalid'),
  ('00000000-0000-0000-0000-0000000000a3', 'money_poster@users.invalid');
insert into public.profiles (id, username, display_name_ar, must_change_password) values
  ('00000000-0000-0000-0000-0000000000a1', 'money_user', 'مستخدم', false),
  ('00000000-0000-0000-0000-0000000000a2', 'money_reader', 'مستخدم', false),
  ('00000000-0000-0000-0000-0000000000a3', 'money_poster', 'مستخدم', false);
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a2' and capability like any ('{finance.%,partners.%}');
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a3'
  and capability in ('finance.reverse', 'partners.withdraw', 'partners.view', 'contractor.pay_override');

create temp table ids (k text primary key, id uuid);
create temp table snaps (k text primary key, v jsonb);
grant all on ids, snaps to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Cairo')::date $$;
create function pg_temp.month_start(p_back int) returns date language sql as $$
  select (date_trunc('month', pg_temp.today()) - make_interval(months => p_back))::date $$;
-- Debit minus credit, optionally for one project, party, or cash account.
create function pg_temp.net(p_code text, p_k text default null) returns bigint language sql as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code = p_code
    and (p_k is null or pg_temp.id(p_k) in (project_id, supplier_id, contractor_id, employee_id, partner_id, cash_account_id)) $$;
create function pg_temp.profit() returns bigint language sql as $$ select coalesce(sum(net_profit), 0)::bigint from public.profit_summary $$;
-- Every non-zero balance of every account and dimension. A payable carries its project, so that is part of the key.
create function pg_temp.snap() returns jsonb language sql as $$
  select jsonb_object_agg(k, v) from (
    select concat_ws('/', account_code, project_id, client_id, supplier_id, contractor_id, employee_id, partner_id, cash_account_id,
      expense_category_id) k, sum(debit - credit) v from public.journal_lines group by 1 having sum(debit - credit) <> 0) s $$;
-- Posts with p_sql, reverses, and says whether every balance came back (and had moved in between).
create function pg_temp.comes_back(p_sql text) returns boolean language plpgsql as $$
declare
  v_before jsonb := pg_temp.snap();
  v_mid jsonb;
  v_id uuid;
begin
  execute p_sql into v_id;
  v_mid := pg_temp.snap();
  perform public.reverse_money_document(v_id, 'test', gen_random_uuid());
  return v_mid <> v_before and pg_temp.snap() = v_before
    and (select state from public.money_documents where id = v_id) = 'reversed';
end $$;
-- An accepted and converted quotation. p_lines: [{quantity, unit_price}].
create function pg_temp.project(p_k text, p_client text, p_lines jsonb) returns void language plpgsql as $$
declare
  v_q uuid := public.create_quotation(pg_temp.id(p_client), 'execution', p_k);
begin
  perform public.save_quotation_draft(q.id, q.client_id, q.division, p_k, q.request_date, (
    select jsonb_agg(l || '{"description":"x","pricing_mode":"unit","expected_cost":1}') from jsonb_array_elements(p_lines) l), q.updated_at)
  from public.quotations q where q.id = v_q;
  perform public.send_quotation(v_q);
  perform public.accept_quotation(v_q, 'phone', 'Ali');
  insert into ids values (p_k, public.convert_quotation_to_project(v_q));
end $$;
create function pg_temp.line(p_project text, p_amount bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('project_id', pg_temp.id(p_project), 'amount', p_amount)) $$;
create function pg_temp.cost(p_project text, p_amount bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'project_cost', 'project_id', pg_temp.id(p_project), 'amount', p_amount)) $$;
create function pg_temp.opex(p_amount bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'operating_expense', 'expense_category_id', pg_temp.id('rent'), 'amount', p_amount)) $$;
-- Stands in for a delivery (table owner only).
create function pg_temp.deliver(p_project text, p_no int, p_quantity numeric) returns void language plpgsql as $$
begin
  update public.project_deliverables set delivered_quantity = p_quantity where project_id = pg_temp.id(p_project) and deliverable_no = p_no;
  perform private.reconcile_project(pg_temp.id(p_project), 'delivery', null);
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
insert into ids values ('emp', '00000000-0000-0000-0000-0000000000a3');
insert into ids select 'cash', public.upsert_cash_account(null, 'Safe', true);
insert into ids select 'bank', public.upsert_cash_account(null, 'Bank', true);
insert into ids select 'closed_box', public.upsert_cash_account(null, 'Old box', false);
insert into ids select 'rent', public.upsert_expense_category(null, 'Rent', true);
insert into ids select 'par1', public.upsert_partner(null, 'Partner', 1, true, null);
insert into ids select 'c1', public.create_client('Client one');
insert into ids select 'c2', public.create_client('Client two');
insert into ids select 's1', public.upsert_supplier(null, 'Supplier');
insert into ids select 'k1', public.upsert_contractor(null, 'Contractor');
select pg_temp.project('p1', 'c1', '[{"quantity":10,"unit_price":1000000}]');  -- 100,000.00
select pg_temp.project('p2', 'c1', '[{"quantity":3,"unit_price":10000}]');
select pg_temp.project('p3', 'c2', '[{"quantity":1,"unit_price":500000}]');

-- ------------------------------------------------ capital, transfer, other income
insert into ids select 'cap', public.post_partner_capital(gen_random_uuid(), pg_temp.id('par1'), 5000000, 'bank_transfer', pg_temp.id('bank'));
select results_eq($$select pg_temp.net('1010', 'bank'), pg_temp.net('3000', 'par1'), pg_temp.profit()$$,
  $$values (5000000::bigint, -5000000::bigint, 0::bigint)$$, 'capital goes to the bank and to 3000, not to profit');
select public.transfer_cash(gen_random_uuid(), pg_temp.id('bank'), pg_temp.id('cash'), 1000000);
select results_eq($$select name, balance from public.cash_account_balances order by name$$,
  $$values ('Bank'::text, 4000000::bigint), ('Old box', 0), ('Safe', 1000000)$$, 'a transfer moves cash between accounts');
select throws_like($$select public.transfer_cash(gen_random_uuid(), pg_temp.id('bank'), pg_temp.id('bank'), 1)$$, '%transfer_same_account%', 'never to itself');
select throws_like($$select public.transfer_cash(gen_random_uuid(), pg_temp.id('bank'), pg_temp.id('closed_box'), 1)$$, 'cash_account_inactive%', 'nor to an inactive account');
select throws_like($$select public.transfer_cash(gen_random_uuid(), pg_temp.id('cash'), pg_temp.id('bank'), 1000001)$$,
  'warning_reason_required: cash_below_zero', 'more than the balance needs a reason');
select ok(pg_temp.comes_back($$select public.transfer_cash(gen_random_uuid(), pg_temp.id('cash'), pg_temp.id('bank'), 1000001, p_warning_reason => 'counted later')$$),
  'with a reason it posts, and its reversal restores both accounts');
select ok(pg_temp.comes_back($$select public.post_partner_capital(gen_random_uuid(), pg_temp.id('par1'), 700, 'cash', pg_temp.id('cash'))$$), 'capital reversed');
select ok(pg_temp.comes_back($$select public.post_other_income(gen_random_uuid(), 700, 'cash', pg_temp.id('cash'), 'scrap')$$), 'other income reversed');
select throws_like($$select public.post_other_income(gen_random_uuid(), 700, 'cash', pg_temp.id('cash'), ' ')$$, 'description_required%', 'other income says where it came from');

-- ------------------------------------------------ worked example of SPEC 5, through documents
insert into ids select 'r1', public.post_client_receipt('00000000-0000-0000-0000-0000000000d1', pg_temp.line('p1', 4000000), 'cash', pg_temp.id('cash'));
select results_eq($$select pg_temp.net('2100', 'p1'), pg_temp.net('4000'), (select client_id from public.money_documents where id = pg_temp.id('r1'))$$,
  $$select -4000000::bigint, 0::bigint, pg_temp.id('c1')$$, 'a deposit is a liability, the client comes from the project');
select is(public.post_client_receipt('00000000-0000-0000-0000-0000000000d1', pg_temp.line('p1', 4000000), 'cash', pg_temp.id('cash')),
  pg_temp.id('r1'), 'the same request again returns the same document');
select results_eq($$select (select count(*) from public.money_documents where doc_type = 'client_receipt'), pg_temp.net('2100', 'p1')$$,
  $$values (1::bigint, -4000000::bigint)$$, 'and posts nothing');
select throws_like($$select public.post_client_receipt('00000000-0000-0000-0000-0000000000d1', pg_temp.line('p1', 4000001), 'cash', pg_temp.id('cash'))$$,
  'request_id_reused%', 'the same request with other content is an error');

insert into ids select 'b1', public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), pg_temp.cost('p1', 5500000), p_reference => 'INV-1');
select results_eq($$select pg_temp.net('1150', 'p1'), pg_temp.net('2000', 's1'), pg_temp.profit()$$,
  $$values (5500000::bigint, -5500000::bigint, 0::bigint)$$, 'cost of undelivered work is not an expense');
reset role;
select pg_temp.deliver('p1', 1, 5);
create function pg_temp.p1_state() returns bigint[] language sql as $$
  select array[-pg_temp.net('4000', 'p1'), pg_temp.net('5000', 'p1'), pg_temp.net('1150', 'p1'), -pg_temp.net('2100', 'p1'), pg_temp.net('1100', 'p1')] $$;
select is(pg_temp.p1_state(), '{5000000,2750000,2750000,0,1000000}'::bigint[], 'half delivered: revenue, cost, WIP, deposit, receivable');
insert into snaps select 'entries', to_jsonb(count(*)) from public.journal_entries;
select private.reconcile_project(pg_temp.id('p1'), 'delivery', null);
select is((select to_jsonb(count(*)) from public.journal_entries), (select v from snaps where k = 'entries'), 'reconciling again posts nothing');
set local role authenticated;
insert into ids select 'b2', public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), pg_temp.cost('p1', 500000), p_reference => 'INV-2');
select is(pg_temp.p1_state(), '{5000000,3000000,3000000,0,1000000}'::bigint[], 'a later cost trues up the cost of sales');
select ok(pg_temp.comes_back($$select public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), pg_temp.cost('p1', 77777), p_reference => 'INV-3')$$),
  'reversing a bill after a delivery also undoes its true-up');
reset role;
select pg_temp.deliver('p1', 1, 10);
select is(pg_temp.p1_state(), '{10000000,6000000,0,0,6000000}'::bigint[], 'all delivered: WIP exactly 0');
-- A delivery undone: everything steps back.
select pg_temp.deliver('p1', 1, 0);
select is(pg_temp.p1_state(), '{0,0,6000000,4000000,0}'::bigint[], 'nothing delivered: the deposit and the WIP are back');
select pg_temp.deliver('p1', 1, 10);
set local role authenticated;
insert into ids select 'r2', public.post_client_receipt(gen_random_uuid(), pg_temp.line('p1', 6000000), 'instapay', pg_temp.id('bank'), p_reference => 'IP-77');
select is(pg_temp.p1_state(), '{10000000,6000000,0,0,0}'::bigint[], 'the client paid the rest');
insert into ids select 'e1', public.post_expense(gen_random_uuid(), pg_temp.opex(1000000), 'cash', pg_temp.id('cash'));
select is(pg_temp.profit(), 3000000::bigint, 'net profit 30,000');
insert into ids select 'w1', public.post_partner_withdrawal(gen_random_uuid(), pg_temp.id('par1'), 1200000, 'cash', pg_temp.id('cash'));
select results_eq($$select pg_temp.profit(), pg_temp.net('3100', 'par1')$$, $$values (3000000::bigint, 1200000::bigint)$$, 'a withdrawal leaves the profit alone');
select ok(pg_temp.comes_back($$select public.post_partner_withdrawal(gen_random_uuid(), pg_temp.id('par1'), 5, 'cash', pg_temp.id('cash'))$$), 'withdrawal reversed');
select ok(pg_temp.comes_back($$select public.post_expense(gen_random_uuid(), pg_temp.opex(900) || pg_temp.cost('p1', 333) || '[{"kind":"equipment","amount":10}]', 'cash', pg_temp.id('cash'))$$),
  'a mixed expense reversed');

-- ------------------------------------------------ duplicates
select throws_like($$select public.post_client_receipt(gen_random_uuid(), pg_temp.line('p2', 10), 'instapay', pg_temp.id('bank'), p_reference => ' ip-٧٧ ')$$,
  '%duplicate_reference%', 'the same reference and method is blocked, whatever the digits and case');
select lives_ok($$select public.post_client_receipt(gen_random_uuid(), pg_temp.line('p2', 10), 'wallet', pg_temp.id('bank'), p_reference => 'IP-77')$$, 'another method is not');
select throws_like($$select public.post_client_receipt(gen_random_uuid(), pg_temp.line('p1', 10), 'cash', pg_temp.id('cash'))$$,
  'warning_reason_required: duplicate_amount_day', 'same client, amount and day warns, even on another project');
insert into ids select 'dup', public.post_client_receipt(gen_random_uuid(), pg_temp.line('p2', 10), 'cash', pg_temp.id('cash'), p_warning_reason => 'paid twice');
select results_eq($$select warnings, warning_reason from public.money_documents where id = pg_temp.id('dup')$$,
  $$values (array['duplicate_amount_day'], 'paid twice'::text)$$, 'the reason is kept');
select lives_ok($$select public.post_client_receipt(gen_random_uuid(), pg_temp.line('p3', 10), 'cash', pg_temp.id('cash'))$$, 'another client does not warn');
select public.reverse_money_document(pg_temp.id('r2'), 'wrong account', gen_random_uuid());
select lives_ok($$select public.post_client_receipt(gen_random_uuid(), pg_temp.line('p1', 6000000), 'instapay', pg_temp.id('bank'), p_reference => 'IP-77')$$,
  'a reversed receipt frees its reference');
select throws_like($$select public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), pg_temp.opex(3), p_reference => 'inv-1')$$,
  'warning_reason_required: duplicate_bill_reference', 'the same invoice number of a supplier warns');
select throws_like($$select public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), pg_temp.opex(500000))$$,
  'warning_reason_required: duplicate_amount_day', 'and so do the same amount and day');

-- ------------------------------------------------ allocation and refund
select throws_like($$select public.post_client_receipt(gen_random_uuid(), pg_temp.line('p1', 1) || pg_temp.line('p3', 2), 'cash', pg_temp.id('cash'))$$,
  'mixed_clients%', 'one receipt, one client');
select throws_like($$select public.post_client_receipt(gen_random_uuid(), pg_temp.line('p1', 1) || pg_temp.line('p1', 2), 'cash', pg_temp.id('cash'))$$,
  'lines_invalid%', 'one line per project');
select ok(pg_temp.comes_back($$select public.post_client_receipt(gen_random_uuid(), pg_temp.line('p1', 101) || pg_temp.line('p2', 202), 'cash', pg_temp.id('cash'))$$),
  'a receipt over two projects reversed');
select throws_like($$select public.post_client_refund(gen_random_uuid(), pg_temp.id('p2'), 21, 'cash', pg_temp.id('cash'))$$, 'refund_exceeds_received%', 'p2 received 20');
select ok(pg_temp.comes_back($$select public.post_client_refund(gen_random_uuid(), pg_temp.id('p2'), 20, 'cash', pg_temp.id('cash'))$$), 'a refund of the deposit reversed');
insert into ids select 'rf', public.post_client_refund(gen_random_uuid(), pg_temp.id('p1'), 250, 'cash', pg_temp.id('cash'));
select is(pg_temp.p1_state(), '{10000000,6000000,0,0,250}'::bigint[], 'without a deposit a refund makes the client owe again');
select public.reverse_money_document(pg_temp.id('rf'), 'not paid', gen_random_uuid());

-- ------------------------------------------------ client cheques
-- p3 is worth 5,000.00. A cheque deposit of 2,000.00 is used by the delivery, then bounces.
select throws_like($$select public.post_client_receipt(gen_random_uuid(), pg_temp.line('p3', 200000), 'cheque')$$, '%cheque_number_required%', 'a cheque needs its number');
insert into ids select 'q1', public.post_client_receipt(gen_random_uuid(), pg_temp.line('p3', 200000), 'cheque', p_reference => '000123', p_cheque_bank => 'CIB', p_due_date => pg_temp.today() + 30);
select results_eq($$select pg_temp.net('1020'), pg_temp.net('2100', 'p3'), (select cheque_state from public.cheques where document_id = pg_temp.id('q1'))$$,
  $$values (200000::bigint, -200010::bigint, 'pending'::text)$$, 'a cheque is under collection, not cash');
select throws_like($$select public.post_client_refund(gen_random_uuid(), pg_temp.id('p3'), 11, 'cash', pg_temp.id('cash'))$$, 'refund_exceeds_received%', 'an uncleared cheque cannot be refunded');
reset role;
select pg_temp.deliver('p3', 1, 1);
set local role authenticated;
select results_eq($$select pg_temp.net('2100', 'p3'), pg_temp.net('1100', 'p3')$$, $$values (0::bigint, 299990::bigint)$$, 'the delivery used the deposit');
select public.bounce_cheque(pg_temp.id('q1'), 'no funds', '00000000-0000-0000-0000-0000000000d2');
select results_eq($$select pg_temp.net('1020'), pg_temp.net('2100', 'p3'), pg_temp.net('1100', 'p3'), pg_temp.net('4000', 'p3')$$,
  $$values (0::bigint, 0::bigint, 499990::bigint, -500000::bigint)$$, 'after the bounce the client owes it all, no negative deposit');
select lives_ok($$select public.bounce_cheque(pg_temp.id('q1'), 'no funds', '00000000-0000-0000-0000-0000000000d2')$$, 'the same bounce request again does nothing');
select throws_like($$select public.bounce_cheque(pg_temp.id('q1'), 'no funds', gen_random_uuid())$$, 'already_reversed%', 'a new one is refused');
select results_eq($$select state, cheque_state from public.money_documents where id = pg_temp.id('q1')$$, $$values ('reversed'::text, 'bounced'::text)$$, 'the cheque is bounced');

insert into ids select 'q2', public.post_client_receipt(gen_random_uuid(), pg_temp.line('p3', 300000), 'cheque', p_reference => '000123');
insert into snaps select 'bank', to_jsonb(pg_temp.net('1010', 'bank'));
select throws_like($$select public.clear_cheque(pg_temp.id('q2'), pg_temp.id('bank'), gen_random_uuid(), pg_temp.today() - 1)$$, 'cleared_before_document%', 'not before it was recorded');
select public.clear_cheque(pg_temp.id('q2'), pg_temp.id('bank'), '00000000-0000-0000-0000-0000000000d3');
select public.clear_cheque(pg_temp.id('q2'), pg_temp.id('bank'), '00000000-0000-0000-0000-0000000000d3');
select results_eq($$select pg_temp.net('1020'), pg_temp.net('1010', 'bank') - (select v::bigint from snaps where k = 'bank')$$,
  $$values (0::bigint, 300000::bigint)$$, 'clearing makes it cash, once');
select throws_like($$select public.bounce_cheque(pg_temp.id('q2'), 'x', gen_random_uuid())$$, 'illegal_transition%', 'a cleared cheque cannot bounce');
select public.undo_cheque_clearance(pg_temp.id('q2'), 'wrong cheque', gen_random_uuid());
select results_eq($$select pg_temp.net('1020'), (select cheque_state from public.cheques where document_id = pg_temp.id('q2'))$$,
  $$values (300000::bigint, 'pending'::text)$$, 'a mistaken clearance is undone');
select public.clear_cheque(pg_temp.id('q2'), pg_temp.id('bank'), gen_random_uuid());
select public.reverse_money_document(pg_temp.id('q2'), 'not ours', gen_random_uuid());
select results_eq($$select pg_temp.net('1020'), pg_temp.net('1010', 'bank') - (select v::bigint from snaps where k = 'bank'), pg_temp.net('1100', 'p3')$$,
  $$values (0::bigint, 0::bigint, 499990::bigint)$$, 'reversing a cleared cheque undoes the clearance too');

-- ------------------------------------------------ supplier: payable 60,000.00
select throws_like($$select public.post_payment(gen_random_uuid(), 6000001, 'cash', pg_temp.id('s1'), p_cash_account_id => pg_temp.id('cash'))$$,
  'payment_exceeds_payable%', 'more than the payable is an advance');
select throws_ok($$select public.post_payment(gen_random_uuid(), 1, 'cash', p_cash_account_id => pg_temp.id('cash'))$$, '23514', null, 'a payment needs a payee');
insert into ids select 'pay', public.post_payment(gen_random_uuid(), 1000000, 'cheque', pg_temp.id('s1'), p_reference => '555');
select results_eq($$select payable, advances, cheques_issued from public.supplier_balances where supplier_id = pg_temp.id('s1')$$,
  $$values (5000000::bigint, 0::bigint, 1000000::bigint)$$, 'an issued cheque settles the supplier and waits in 2050');
select public.clear_cheque(pg_temp.id('pay'), pg_temp.id('bank'), gen_random_uuid());
select results_eq($$select pg_temp.net('2050'), pg_temp.net('1010', 'bank') - (select v::bigint from snaps where k = 'bank')$$,
  $$values (0::bigint, -1000000::bigint)$$, 'and leaves the bank when it clears');
insert into ids select 'adv', public.post_advance(gen_random_uuid(), 300000, 'cash', pg_temp.id('s1'), p_cash_account_id => pg_temp.id('cash'));
select throws_like($$select public.apply_advance(gen_random_uuid(), 300001, pg_temp.id('s1'))$$, 'advance_exceeded%', 'no more than the open advance');
select ok(pg_temp.comes_back($$select public.apply_advance(gen_random_uuid(), 100, pg_temp.id('s1'))$$), 'an application reversed');
insert into ids select 'app', public.apply_advance(gen_random_uuid(), 200000, pg_temp.id('s1'));
select results_eq($$select payable, advances from public.supplier_balances where supplier_id = pg_temp.id('s1')$$,
  $$values (4800000::bigint, 100000::bigint)$$, 'an applied advance lowers the payable');
select throws_like($$select public.reverse_money_document(pg_temp.id('adv'), 'x', gen_random_uuid())$$, 'reversal_has_dependents%', 'an applied advance cannot be reversed first');
select ok(pg_temp.comes_back($$select public.post_payment(gen_random_uuid(), 100, 'cash', pg_temp.id('s1'), p_cash_account_id => pg_temp.id('cash'))$$), 'a payment reversed');
select ok(pg_temp.comes_back($$select public.post_advance(gen_random_uuid(), 100, 'cheque', pg_temp.id('s1'), p_reference => '556')$$), 'a cheque advance reversed');
select is((select balance from public.party_statement where party_type = 'supplier' and party_id = pg_temp.id('s1') order by entry_date desc, seq desc limit 1),
  4700000::bigint, 'the statement ends at payable less advances');
select is((select count(*) from public.party_statement where source_id = pg_temp.id('app')), 0::bigint, 'an application is not a movement for the supplier');
select throws_like($$select public.reverse_money_document(pg_temp.id('b1'), ' ', gen_random_uuid())$$, 'reason_required%', 'a reversal needs a reason');

-- equipment threshold
insert into ids select 'eq', public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), '[{"kind":"equipment","amount":1000}]');
select is(pg_temp.net('1500'), 1000::bigint, 'by default equipment is always an asset');
select public.set_setting('equipment.capitalise_from', '5000');
select throws_ok($$select public.set_setting('equipment.capitalise_from', '-1')$$, '22023', null, 'the limit is not negative');
select lives_ok($$select public.set_setting('qc.photos.printing', '2')$$, 'the other settings still work');
select throws_like($$select public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), '[{"kind":"equipment","amount":4999}]')$$, 'equipment_category_required%', 'below the limit it needs a category');
select public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'),
  jsonb_build_array(jsonb_build_object('kind', 'equipment', 'amount', 4999, 'expense_category_id', pg_temp.id('rent')), '{"kind":"equipment","amount":5000}'::jsonb));
select results_eq($$select pg_temp.net('1500'), pg_temp.net('6000')$$, $$values (6000::bigint, 1004999::bigint)$$, 'below the limit an expense, from the limit an asset');

-- ------------------------------------------------ contractor: 10,000.00 with 10% retention on p2
insert into ids select 'ag', public.create_contractor_agreement(gen_random_uuid(), pg_temp.id('k1'), pg_temp.id('p2'), 'install', 1000000, 10);
insert into ids select 'ca', public.accept_contractor_work(gen_random_uuid(), pg_temp.id('ag'), 600005, 100000, 'broken panel');
select results_eq($$select accepted, deductions, payable, retention, pg_temp.net('1150', 'p2') from public.contractor_agreement_balances where agreement_id = pg_temp.id('ag')$$,
  $$values (600005::bigint, 100000::bigint, 450004::bigint, 50001::bigint, 500005::bigint)$$, 'cost less the deduction, 10% (rounded half up) held back');
select throws_like($$select public.accept_contractor_work(gen_random_uuid(), pg_temp.id('ag'), 399996)$$, 'acceptance_exceeds_agreement%', 'no more than the agreed price');
select throws_ok($$select public.accept_contractor_work(gen_random_uuid(), pg_temp.id('ag'), 100, 50)$$, '23514', null, 'a deduction is documented');
select throws_like($$select public.release_retention(gen_random_uuid(), pg_temp.id('ag'), 50002)$$, 'retention_exceeded%', 'no more than is held');
select ok(pg_temp.comes_back($$select public.accept_contractor_work(gen_random_uuid(), pg_temp.id('ag'), 777, 1, 'late')$$), 'an acceptance reversed');
select ok(pg_temp.comes_back($$select public.release_retention(gen_random_uuid(), pg_temp.id('ag'), 1000, 1000, 'kept')$$), 'a release reversed');
insert into ids select 'rel', public.release_retention(gen_random_uuid(), pg_temp.id('ag'), 50001, 1, 'cleaning');
select results_eq($$select payable, retention from public.contractor_balances where contractor_id = pg_temp.id('k1')$$,
  $$values (500004::bigint, 0::bigint)$$, 'the release makes the rest payable');
select throws_like($$select public.reverse_money_document(pg_temp.id('ca'), 'x', gen_random_uuid())$$, 'reversal_has_dependents%', 'the released acceptance cannot be reversed first');
select throws_like($$select public.cancel_contractor_agreement(pg_temp.id('ag'), 'x')$$, 'agreement_has_documents%', 'an agreement with documents stays');
insert into ids select 'cadv', public.post_advance(gen_random_uuid(), 4, 'cash', p_agreement_id => pg_temp.id('ag'), p_cash_account_id => pg_temp.id('cash'));
select public.apply_advance(gen_random_uuid(), 4, p_agreement_id => pg_temp.id('ag'));
select ok(pg_temp.comes_back($$select public.post_payment(gen_random_uuid(), 300, 'cash', p_agreement_id => pg_temp.id('ag'), p_cash_account_id => pg_temp.id('cash'))$$), 'a contractor payment reversed');
select results_eq($$select payable, advances, paid from public.contractor_agreement_balances where agreement_id = pg_temp.id('ag')$$,
  $$values (500000::bigint, 0::bigint, 4::bigint)$$, 'advance applied to the agreement');

-- Final payment: price 10,000.00, 10% held. A real, unfinished work item of this contractor blocks it.
insert into ids select 'ag2', public.create_contractor_agreement(gen_random_uuid(), pg_temp.id('k1'), pg_temp.id('p3'), 'install', 1000000, 10);
select public.accept_contractor_work(gen_random_uuid(), pg_temp.id('ag2'), 1000000);
insert into snaps select 'cash_ok', to_jsonb(public.post_partner_capital(gen_random_uuid(), pg_temp.id('par1'), 9000000, 'cash', pg_temp.id('cash')));
select ok(pg_temp.comes_back($$select public.post_payment(gen_random_uuid(), 900000, 'cash', p_agreement_id => pg_temp.id('ag2'), p_cash_account_id => pg_temp.id('cash'))$$),
  'without linked work items the final payment is free');
reset role;
insert into public.work_items (kind, project_id, title, state, contractor_id) values ('execution', pg_temp.id('p3'), 'install', 'draft', pg_temp.id('k1'));
set local role authenticated;
select lives_ok($$select public.post_payment(gen_random_uuid(), 899999, 'cash', p_agreement_id => pg_temp.id('ag2'), p_cash_account_id => pg_temp.id('cash'))$$, 'a part payment is always allowed');
select throws_like($$select public.post_payment(gen_random_uuid(), 1, 'cash', p_agreement_id => pg_temp.id('ag2'), p_cash_account_id => pg_temp.id('cash'))$$,
  'qc_override_required%', 'the piaster that completes it waits for quality approval');
select throws_like($$select public.post_advance(gen_random_uuid(), 1, 'cash', p_agreement_id => pg_temp.id('ag2'), p_cash_account_id => pg_temp.id('cash'))$$,
  'qc_override_required%', 'an advance is no way around it');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.post_payment(gen_random_uuid(), 1, 'cash', p_agreement_id => pg_temp.id('ag2'), p_cash_account_id => pg_temp.id('cash'), p_override_reason => 'urgent')$$,
  '42501', 'permission denied: contractor.pay_override', 'a reason alone is not enough');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
insert into ids select 'fin', public.post_payment(gen_random_uuid(), 1, 'cash', p_agreement_id => pg_temp.id('ag2'), p_cash_account_id => pg_temp.id('cash'), p_override_reason => 'urgent');
select is((select override_reason from public.money_documents where id = pg_temp.id('fin')), 'urgent', 'the override is on record');

-- ------------------------------------------------ custody
select public.give_custody(gen_random_uuid(), pg_temp.id('emp'), 10000, 'cash', pg_temp.id('cash'));
select ok(pg_temp.comes_back($$select public.settle_custody(gen_random_uuid(), pg_temp.id('emp'), pg_temp.cost('p2', 6000) || pg_temp.opex(1000) || '[{"kind":"cash_returned","amount":3000}]', pg_temp.id('cash'))$$),
  'cost, expense and returned cash settle it, and come back');
select public.settle_custody(gen_random_uuid(), pg_temp.id('emp'), pg_temp.cost('p2', 6000) || pg_temp.opex(1000));
select is((select balance from public.custody_balances where employee_id = pg_temp.id('emp')), 3000::bigint, 'what is left with the employee');
select throws_like($$select public.settle_custody(gen_random_uuid(), pg_temp.id('emp'), pg_temp.opex(3001))$$, 'warning_reason_required: custody_overspend', 'spending more needs a reason');
select public.settle_custody(gen_random_uuid(), pg_temp.id('emp'), pg_temp.opex(3001), p_warning_reason => 'own money');
select is((select balance from public.party_statement where party_type = 'employee' and party_id = pg_temp.id('emp') order by entry_date desc, seq desc limit 1),
  -1::bigint, 'then the company owes the employee');
select ok(pg_temp.comes_back($$select public.give_custody(gen_random_uuid(), pg_temp.id('emp'), 5, 'cash', pg_temp.id('cash'))$$), 'custody reversed');

-- ------------------------------------------------ closed month
reset role;
set local role authenticated;
select public.close_period(pg_temp.month_start(1));
insert into ids select 'late', public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), pg_temp.cost('p1', 4242), pg_temp.month_start(1));
select results_eq($$select e.entry_date, e.relates_to_month, d.document_date from public.journal_entries e join public.money_documents d on d.id = e.source_id
    where e.source_id = pg_temp.id('late') and e.source_type = 'supplier_bill'$$,
  $$select pg_temp.today(), pg_temp.month_start(1), pg_temp.month_start(1)$$, 'a document of a closed month posts today and keeps its month');
select throws_like($$select public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), pg_temp.cost('p1', 1), pg_temp.today() + 1)$$, 'future_date_not_allowed%', 'never in the future');

-- ------------------------------------------------ access and immutability
select throws_ok($$insert into public.money_documents (doc_type) values ('expense')$$, '42501', null, 'the browser cannot write documents');
select throws_ok($$select * from public.money_requests$$, '42501', null, 'nor read the requests');
select throws_ok($$select private.post_money_document(null)$$, '42501', null, 'nor call the core');
select throws_like($$select public.reverse_journal_entry((select id from public.journal_entries where source_id = pg_temp.id('late') limit 1), 'x', gen_random_uuid())$$,
  'entry_has_source_document%', 'the entry of a document is reversed through the document');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.reverse_money_document(pg_temp.id('late'), 'x', gen_random_uuid())$$, '42501', 'permission denied: finance.reverse', 'reversal needs finance.reverse');
select throws_ok($$select public.post_partner_withdrawal(gen_random_uuid(), pg_temp.id('par1'), 1, 'cash', pg_temp.id('cash'))$$, '42501', 'permission denied: partners.withdraw', 'withdrawal needs partners.withdraw');
select is((select count(*) from public.money_documents where partner_id is not null) + (select count(*) from public.party_statement where party_type like 'partner%'),
  0::bigint, 'partner documents and statements need partners.view');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is((select count(*) from public.money_documents) + (select count(*) from public.supplier_balances) + (select count(*) from public.party_statement)
  + (select count(*) from public.profit_summary) + (select count(*) from public.cheques), 0::bigint, 'without finance.view nothing shows, not even zero balances');
-- Every posting, reversal and cheque function refuses a user without the capability, before looking at the arguments.
reset role;
create function pg_temp.unguarded() returns setof text language plpgsql as $$
declare
  f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname, (select string_agg('null::' || format_type(t, null), ', ') from unnest(p.proargtypes) t) as args
    from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname ~ '^(post_|upsert_(supplier|contractor)$)' or p.proname in
      ('create_contractor_agreement', 'cancel_contractor_agreement', 'apply_advance', 'accept_contractor_work', 'release_retention',
       'give_custody', 'settle_custody', 'transfer_cash', 'reverse_money_document', 'bounce_cheque', 'clear_cheque', 'undo_cheque_clearance'))
  loop
    begin
      execute format('select public.%I(%s)', f.proname, f.args);
      return next f.sig::text;
    exception when insufficient_privilege then null; when others then return next f.sig::text || ' ' || sqlerrm;
    end;
  end loop;
end $$;
set local role authenticated;
select is_empty($$select pg_temp.unguarded()$$, 'all 23 functions check the capability first');
reset role;
select throws_ok($$update public.money_documents set amount = 1 where id = pg_temp.id('late')$$, '55006', null, 'owner: a posted document cannot be edited');
select throws_ok($$delete from public.money_documents$$, '42501', null, 'owner: nor deleted');
select throws_ok($$update public.money_document_lines set amount = 1$$, '42501', null, 'owner: nor its lines');

-- ------------------------------------------------ reconciliation corners
select throws_like($$update public.project_deliverables set quantity = 0, delivered_quantity = 0 where project_id = pg_temp.id('p1')$$,
  '%deliverable_zero_quantity_value%', 'no value on a zero quantity');
-- Uneven thirds: 100.00 over 3 pieces, twice. Every step is rounded from the total, so the end is exact.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
set local role authenticated;
select pg_temp.project('p4', 'c2', '[{"quantity":3,"unit_price":3333},{"quantity":7,"unit_price":1429}]');
select pg_temp.project('p5', 'c2', '[{"quantity":2,"unit_price":0}]');
select public.post_expense(gen_random_uuid(), pg_temp.cost('p4', 10001) || pg_temp.cost('p5', 555), 'cash', pg_temp.id('cash'));
reset role;
select pg_temp.deliver('p4', 1, 1);
select results_eq($$select -pg_temp.net('4000', 'p4'), pg_temp.net('5000', 'p4')$$, $$select 3333::bigint, round(10001 * 3333 / 20002.0)::bigint$$, 'first piece');
select pg_temp.deliver('p4', 2, 2.5);
select pg_temp.deliver('p4', 1, 2.333);
select pg_temp.deliver('p4', 1, 3);
select pg_temp.deliver('p4', 2, 7);
select results_eq($$select -pg_temp.net('4000', 'p4'), pg_temp.net('5000', 'p4'), pg_temp.net('1150', 'p4'), pg_temp.net('1100', 'p4')$$,
  $$values (20002::bigint, 10001::bigint, 0::bigint, 20002::bigint)$$, 'exact at the end, WIP 0');
select pg_temp.deliver('p5', 1, 1);
select is(pg_temp.net('5000', 'p5'), 0::bigint, 'a free contract keeps its cost in WIP while part is undelivered');
select pg_temp.deliver('p5', 1, 2);
select results_eq($$select pg_temp.net('5000', 'p5'), pg_temp.net('1150', 'p5'), pg_temp.net('4000', 'p5')$$, $$values (555::bigint, 0::bigint, 0::bigint)$$, 'and expenses it at full delivery');
-- A change order that reprices delivered work posts the difference. A cancelled project keeps no WIP.
set local role authenticated;
insert into ids select 'co', public.create_change_order(pg_temp.id('p4'), 'discount', jsonb_build_array(jsonb_build_object('kind', 'adjust',
  'deliverable_id', d.id, 'amount_delta', -2))) from public.project_deliverables d where d.project_id = pg_temp.id('p4') and d.deliverable_no = 1;
select public.approve_change_order(pg_temp.id('co'), 'phone', 'Ali');
select results_eq($$select -pg_temp.net('4000', 'p4'), pg_temp.net('5000', 'p4'), pg_temp.net('1100', 'p4')$$,
  $$values (20000::bigint, 10001::bigint, 20000::bigint)$$, 'an approved change order corrects the revenue of delivered work');
select pg_temp.project('p6', 'c2', '[{"quantity":1,"unit_price":900}]');
select public.set_project_lifecycle(pg_temp.id('p6'), 'cancelled', 'client left');
select public.post_expense(gen_random_uuid(), pg_temp.cost('p6', 321), 'cash', pg_temp.id('cash'));
select results_eq($$select pg_temp.net('5000', 'p6'), pg_temp.net('1150', 'p6')$$, $$values (321::bigint, 0::bigint)$$, 'a late cost of a cancelled project is an expense');
reset role;
select is(private.ratio(-5, 1, 2), -3::bigint, 'rounds half away from zero');
select is(private.ratio(1000000000000000, 333333333.333, 999999999.999), 333333333333333::bigint, 'exact for large values');

set constraints all immediate;
select is((select sum(total_debit) - sum(total_credit) from public.trial_balance), 0::numeric, 'the trial balance balances');
select is((select count(*) from public.money_documents d where (select count(*) from public.journal_entries e where e.source_id = d.id and e.source_type = d.doc_type) <> 1),
  0::bigint, 'every document has exactly one entry');

select * from finish();
rollback;
