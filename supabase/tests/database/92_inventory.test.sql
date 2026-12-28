begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Inventory (overnight part 3), called through the public functions as normal users.
-- u1 has every capability, u2 only finance.post, u3 neither finance.post nor inventory.adjust.
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000c' || n)::uuid, 'stock_user' || n || '@users.invalid' from generate_series(1, 3) n;
insert into public.profiles (id, username, display_name_ar, must_change_password)
select ('00000000-0000-0000-0000-0000000000c' || n)::uuid, 'stock_user' || n, 'مستخدم', false from generate_series(1, 3) n;
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000c2' and capability <> 'finance.post';
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000c3';

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
create function pg_temp.u(p_n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000c' || p_n)::uuid $$;
create function pg_temp.act(p_n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p_n), 'role', 'authenticated')::text, true) $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Cairo')::date $$;
create function pg_temp.month_start(p_back int) returns date language sql as $$
  select (date_trunc('month', pg_temp.today()) - make_interval(months => p_back))::date $$;
create function pg_temp.net(p_code text) returns bigint language sql as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code = p_code $$;
create function pg_temp.pnet(p_code text, p_k text) returns bigint language sql as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code = p_code and project_id = pg_temp.id(p_k) $$;
create function pg_temp.level(p_k text) returns text language sql as $$
  select trim_scale(quantity)::text || ' / ' || value::text from public.stock_levels where material_id = pg_temp.id(p_k) $$;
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
-- A supplier bill or a paid expense made only of stock lines. Lines: [material key, quantity, unit key or null, amount].
create function pg_temp.stock_line(p_material text, p_quantity numeric, p_unit text, p_amount bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('kind', 'stock', 'material_id', pg_temp.id(p_material),
    'quantity', p_quantity, 'unit_id', case when p_unit is null then null else pg_temp.id(p_unit) end, 'amount', p_amount))) $$;
create function pg_temp.bill(p_supplier text, p_lines jsonb) returns uuid language sql as $$
  select public.post_supplier_bill(gen_random_uuid(), pg_temp.id(p_supplier), p_lines) $$;
create function pg_temp.buy_cash(p_lines jsonb) returns uuid language sql as $$
  select public.post_expense(gen_random_uuid(), p_lines, 'cash', pg_temp.id('cash')) $$;
create function pg_temp.issue(p_material text, p_project text, p_quantity numeric) returns uuid language sql as $$
  select public.issue_stock(gen_random_uuid(), pg_temp.id(p_material), pg_temp.id(p_project), p_quantity) $$;

set local role authenticated;
select pg_temp.act(1);
insert into ids select 'c1', public.create_client('Client');
insert into ids select 'cash', public.upsert_cash_account(null, 'Safe', true);
insert into ids select 's1', public.upsert_supplier(null, 'Supplier one');
insert into ids select 's2', public.upsert_supplier(null, 'Supplier two');
select public.post_other_income(gen_random_uuid(), 1000000, 'cash', pg_temp.id('cash'), 'cash to buy with');
select pg_temp.project('p1', 10, 1000);
select pg_temp.project('p2', 10, 1000);

-- ================================================ 1. materials, units, purchases
select throws_like($$select public.upsert_material(null, ' ', 'm')$$, 'lines_invalid%', '1: a material needs a name');
insert into ids select 'm1', public.upsert_material(null, 'Vinyl', 'm', 20, 'Shelf A');
insert into ids select 'u_roll', public.set_material_unit(pg_temp.id('m1'), 'roll', 50);
select throws_like($$select public.set_material_unit(pg_temp.id('m1'), 'm', 1)$$, 'lines_invalid%', '1: the base unit is not a conversion unit');
select throws_ok($$select public.upsert_material(null, 'vinyl', 'm')$$, '23505', null, '1: a name is used once');
select is(pg_temp.level('m1'), '0 / 0', '1: a new material holds nothing');

select lives_ok($$select pg_temp.bill('s1', pg_temp.stock_line('m1', 2, 'u_roll', 100000))$$, '1: a bill buys two rolls');
select is(pg_temp.level('m1'), '100 / 100000', '1: two rolls are 100 base units');
select lives_ok($$select pg_temp.buy_cash(pg_temp.stock_line('m1', 50, null, 70000))$$, '1: a paid expense buys 50 more');
select is(pg_temp.level('m1'), '150 / 170000', '1: the stock holds both purchases');
select is(pg_temp.net('1200'), 170000::bigint, '1: and 1200 holds the same value');
select is(pg_temp.net('2000'), -100000::bigint, '1: the bill is owed to the supplier');
select is(pg_temp.net('1010'), 930000::bigint, '1: the expense was paid from the safe');
select is((select unit_cost from public.stock_movements where material_id = pg_temp.id('m1') order by seq desc limit 1), 1133.3333,
  '1: each movement keeps the average cost after it');
select throws_like($$select pg_temp.bill('s1', '[{"kind":"stock","amount":5000,"quantity":1}]')$$, 'lines_invalid%', '1: a stock line needs a material');
select throws_like($$select public.set_material_unit(pg_temp.id('m1'), 'roll', 60)$$, 'unit_in_use%', '1: the factor of a used unit stays');
select throws_like($$select public.upsert_material(pg_temp.id('m1'), 'Vinyl', 'kg')$$, 'base_unit_locked%', '1: the base unit stays once there are movements');

-- ================================================ 2. issue to a project at the moving average
select lives_ok($$insert into ids select 'i1', pg_temp.issue('m1', 'p1', 30)$$, '2: 30 m go to project one');
select is(pg_temp.level('m1'), '120 / 136000', '2: valued at the average, 34,000');
select is(pg_temp.pnet('1150', 'p1'), 34000::bigint, '2: the project carries the cost');
select is(pg_temp.net('1200'), 136000::bigint, '2: 1200 follows');
select is((select difference from public.stock_ledger_check), 0::bigint, '2: ledger and stock agree');
select is(public.issue_stock('00000000-0000-0000-0000-0000000000f1', pg_temp.id('m1'), pg_temp.id('p1'), 1),
  public.issue_stock('00000000-0000-0000-0000-0000000000f1', pg_temp.id('m1'), pg_temp.id('p1'), 1), '2: the same request id gives the same movement');
select is(pg_temp.level('m1'), '119 / 134867', '2: and it moved stock once (one metre at 136,000 / 120, rounded)');

-- ================================================ 3. waste goes to the project, or to 5100 with a reason
select public.return_stock(gen_random_uuid(), (select id from public.stock_movements where request_id = '00000000-0000-0000-0000-0000000000f1'), 1);
select is(pg_temp.level('m1'), '120 / 136000', '3: a return at the cost of its issue brings the extra metre back');
select lives_ok($$select public.waste_stock(gen_random_uuid(), pg_temp.id('m1'), 12, null, pg_temp.id('p1'))$$, '3: waste on a project needs no reason');
select is(pg_temp.pnet('1150', 'p1'), 47600::bigint, '3: and lands on that project');
select throws_like($$select public.waste_stock(gen_random_uuid(), pg_temp.id('m1'), 6)$$, 'reason_required%', '3: waste with no project needs a reason');
select lives_ok($$select public.waste_stock(gen_random_uuid(), pg_temp.id('m1'), 6, 'cut wrong')$$, '3: with the reason it goes through');
select is(pg_temp.net('5100'), 6800::bigint, '3: to stock losses');
select is(pg_temp.level('m1'), '102 / 115600', '3: valued at the average');

-- ================================================ 4. returns use the cost of their issue
select is(public.return_stock(gen_random_uuid(), pg_temp.id('i1'), 10) is not null, true, '4: ten metres return');
select is(pg_temp.level('m1'), '112 / 126933', '4: at 34,000 x 10 / 30');
select public.return_stock(gen_random_uuid(), pg_temp.id('i1'), 20);
select is(pg_temp.level('m1'), '132 / 149600', '4: the last piece takes the rest, so the parts add up to 34,000');
select is((select sum(value) from public.stock_movements where return_of = pg_temp.id('i1')), 34000::numeric, '4: returned cost equals issued cost');
select throws_like($$select public.return_stock(gen_random_uuid(), pg_temp.id('i1'), 1)$$, 'return_exceeds_issue%', '4: nothing more than was issued');
select is(pg_temp.pnet('1150', 'p1'), 13600::bigint, '4: the project keeps only the waste');
select is((select difference from public.stock_ledger_check), 0::bigint, '4: ledger and stock agree');

-- ================================================ 5. counts, the zero rule
insert into ids select 'm2', public.upsert_material(null, 'Ink', 'l');
select pg_temp.bill('s2', pg_temp.stock_line('m2', 10, null, 5000));
select pg_temp.act(2);
select throws_ok($$select public.adjust_stock(gen_random_uuid(), pg_temp.id('m2'), 8, 'count')$$, '42501', null, '5: a count needs inventory.adjust');
select pg_temp.act(1);
select throws_like($$select public.adjust_stock(gen_random_uuid(), pg_temp.id('m2'), 8, ' ')$$, 'reason_required%', '5: and a reason');
select lives_ok($$select public.adjust_stock(gen_random_uuid(), pg_temp.id('m2'), 8, 'two spilled')$$, '5: a lower count');
select is(pg_temp.level('m2'), '8 / 4000', '5: loses its share of the value');
select is((select value from public.stock_movements where material_id = pg_temp.id('m2') and kind = 'adjustment'), -1000::bigint, '5: the loss is 1,000');
select is(pg_temp.net('5100'), 7800::bigint, '5: expensed in 5100');
select lives_ok($$select public.adjust_stock(gen_random_uuid(), pg_temp.id('m2'), 12, 'found four')$$, '5: a higher count');
select is(pg_temp.level('m2'), '12 / 6000', '5: is valued at the average');
select is(public.adjust_stock(gen_random_uuid(), pg_temp.id('m2'), 12, 'again'), null, '5: a count that agrees changes nothing');
select is(pg_temp.net('5100'), 5800::bigint, '5: the gain reduced 5100');
select lives_ok($$select pg_temp.issue('m2', 'p1', 12)$$, '5: everything goes out');
select is(pg_temp.level('m2'), '0 / 0', '5: when the quantity reaches zero the value is exactly zero');
select throws_like($$select public.adjust_stock(gen_random_uuid(), pg_temp.id('m2'), 5, 'found')$$, 'unit_cost_required%', '5: found stock with nothing to price it by needs a value');
select lives_ok($$select public.adjust_stock(gen_random_uuid(), pg_temp.id('m2'), 5, 'found', p_total_value => 2500)$$, '5: with a value it is booked');
select is(pg_temp.level('m2'), '5 / 2500', '5: at that value');

-- ================================================ 6. negative stock
select throws_like($$select pg_temp.issue('m1', 'p1', 1000)$$, 'negative_stock%', '6: more than is in stock is refused');
select throws_like($$select public.waste_stock(gen_random_uuid(), pg_temp.id('m1'), 1000, 'x')$$, 'negative_stock%', '6: also as waste');
select is(pg_temp.level('m1'), '132 / 149600', '6: and nothing moved');
select throws_ok($$update public.stock_levels set quantity = -1 where material_id = pg_temp.id('m1')$$, '42501', null, '6: nobody writes stock levels directly');
select throws_ok($$update public.stock_movements set quantity = 1$$, '42501', null, '6: nor the movements');

-- ================================================ 7. a purchase whose stock was used cannot be reversed
insert into ids select 'm3', public.upsert_material(null, 'Paper', 'sheet');
insert into ids select 'b3a', pg_temp.bill('s1', pg_temp.stock_line('m3', 100, null, 1000));
select pg_temp.issue('m3', 'p1', 40);
insert into ids select 'b3b', pg_temp.bill('s2', pg_temp.stock_line('m3', 100, null, 3000));
select is(pg_temp.level('m3'), '160 / 3600', '7: two purchases and an issue');
select throws_like($$select public.reverse_money_document(pg_temp.id('b3a'), 'wrong', gen_random_uuid())$$, 'stock_already_used%',
  '7: the first purchase was issued from, it stays');
select lives_ok($$select public.reverse_money_document(pg_temp.id('b3b'), 'wrong supplier', gen_random_uuid())$$,
  '7: the later purchase, not used, can be reversed');
select is(pg_temp.level('m3'), '60 / 600', '7: its stock leaves again');
select is((select difference from public.stock_ledger_check), 0::bigint, '7: ledger and stock agree after the reversal');
select throws_like($$select public.reverse_money_document(pg_temp.id('b3b'), 'again', gen_random_uuid())$$, 'already_reversed%', '7: not twice');
select pg_temp.bill('s2', pg_temp.stock_line('m3', 100, null, 1500));
select is((select string_agg(unit_price::text || ':' || coalesce(change_percent::text, '-'), ' ' order by seq)
  from public.material_recent_prices where material_id = pg_temp.id('m3')), '10.0000:- 15.0000:50.0', '7: the price list skips the reversed purchase and shows the change');

-- ================================================ 8. permissions
select pg_temp.act(3);
select throws_ok($$select pg_temp.issue('m1', 'p1', 1)$$, '42501', null, '8: no capability, no issue');
select throws_ok($$select public.upsert_material(null, 'Nope', 'x')$$, '42501', null, '8: and no new material');
select is((select count(*) from public.stock_movements), 0::bigint, '8: and no stock to read');
select pg_temp.act(2);
select lives_ok($$select pg_temp.issue('m1', 'p1', 1)$$, '8: finance.post may issue');
select throws_ok($$select public.adjust_stock(gen_random_uuid(), pg_temp.id('m1'), 1, 'x')$$, '42501', null, '8: but not count');
select pg_temp.act(1);
select public.return_stock(gen_random_uuid(), (select id from public.stock_movements where material_id = pg_temp.id('m1') and kind = 'issue' order by seq desc limit 1), 1);

-- ================================================ 9. low stock and the reorder list
insert into ids select 'm5', public.upsert_material(null, 'Tape', 'roll', 10);
select pg_temp.buy_cash(pg_temp.stock_line('m5', 4, null, 400));
select results_eq($$select is_low, shortage from public.material_stock where material_id = pg_temp.id('m5')$$, $$values (true, 6::numeric)$$,
  '9: below its minimum, six short');
select is((select is_low from public.material_stock where material_id = pg_temp.id('m1')), false, '9: well stocked material is not on the list');

-- ================================================ 10. supplier claims for rejected printing
select lives_ok($$insert into ids select 'claim', public.create_supplier_claim(pg_temp.id('s1'), 25, 'colours off', 120000)$$, '10: a claim is recorded against the supplier');
select pg_temp.act(3);
select throws_ok($$select public.close_supplier_claim(pg_temp.id('claim'), 'settled', 'credit note')$$, '42501', null, '10: closing needs finance.post');
select pg_temp.act(1);
select throws_like($$select public.close_supplier_claim(pg_temp.id('claim'), 'settled', ' ')$$, 'reason_required%', '10: closing needs a note');
select lives_ok($$select public.close_supplier_claim(pg_temp.id('claim'), 'settled', 'credit note CN-9')$$, '10: settled');
select throws_like($$select public.close_supplier_claim(pg_temp.id('claim'), 'cancelled', 'x')$$, 'illegal_transition%', '10: once');
select is((select count(*) from public.journal_entries where source_type like 'supplier_claim%'), 0::bigint, '10: a claim posts nothing until a credit note arrives');

-- ================================================ 11. cost reaches the delivery true-up
select pg_temp.issue('m3', 'p2', 20);
select is(pg_temp.pnet('1150', 'p2'), 263::bigint, '11: 20 sheets at the average of 2,100 / 160, rounded');
select public.waive_deliverable_qc(id, 'no review') from public.project_deliverables where project_id = pg_temp.id('p2');
select public.confirm_delivery(gen_random_uuid(), pg_temp.id('p2'), jsonb_build_array(jsonb_build_object(
  'deliverable_id', (select id from public.project_deliverables where project_id = pg_temp.id('p2')), 'quantity', 10)), 'Ali');
select is(pg_temp.pnet('1150', 'p2'), 0::bigint, '11: at full delivery nothing is left in work in progress');
select is(pg_temp.pnet('5000', 'p2'), 263::bigint, '11: the stock cost became cost of sales');

-- ================================================ 12. a late movement posts today, tagged with its month
select public.close_period(pg_temp.month_start(2));
insert into ids select 'late', public.issue_stock(gen_random_uuid(), pg_temp.id('m3'), pg_temp.id('p1'), 1, null, pg_temp.month_start(2) + 4);
select results_eq($$select e.entry_date, e.relates_to_month from public.journal_entries e where e.source_type = 'stock_issue' and e.source_id = pg_temp.id('late')$$,
  $$select pg_temp.today(), pg_temp.month_start(2)$$, '12: the entry is today and says which month it belongs to');
select is((select movement_date from public.stock_movements where id = pg_temp.id('late')), pg_temp.month_start(2) + 4, '12: the movement keeps its own date');

-- ================================================ 13. opening stock
insert into ids select 'm4', public.upsert_material(null, 'Frames', 'pc');
select throws_like($$select public.post_opening_balances(gen_random_uuid(), pg_temp.today(), jsonb_build_array(jsonb_build_object(
  'kind', 'stock', 'material_id', pg_temp.id('m4'), 'amount', 8000)))$$, 'lines_invalid%', '13: an opening stock line needs a quantity');
select is((public.preview_opening_balances(pg_temp.today(), jsonb_build_array(jsonb_build_object(
  'kind', 'stock', 'material_id', pg_temp.id('m4'), 'quantity', 20, 'amount', 8000))) ->> 'difference')::bigint, 8000::bigint, '13: the preview shows the stock difference');
select is(pg_temp.level('m4'), '0 / 0', '13: and wrote nothing');
select lives_ok($$select public.post_opening_balances(gen_random_uuid(), pg_temp.today(), jsonb_build_array(jsonb_build_object(
  'kind', 'stock', 'material_id', pg_temp.id('m4'), 'quantity', 20, 'amount', 8000)))$$, '13: opening stock posts');
select is(pg_temp.level('m4'), '20 / 8000', '13: with its opening movement');
select is((select count(*) from public.stock_movements where material_id = pg_temp.id('m4') and kind = 'opening'), 1::bigint, '13: one opening movement');
select is((select difference from public.stock_ledger_check), 0::bigint, '13: ledger and stock agree');
insert into ids select 'ob', id from public.opening_balances where state = 'posted';
select lives_ok($$select public.reverse_opening_balances(pg_temp.id('ob'), 'wrong count', gen_random_uuid())$$, '13: unused opening stock is reversed with the document');
select is(pg_temp.level('m4'), '0 / 0', '13: and leaves the stock');
select is((select difference from public.stock_ledger_check), 0::bigint, '13: ledger and stock still agree');
select public.post_opening_balances(gen_random_uuid(), pg_temp.today(), jsonb_build_array(jsonb_build_object(
  'kind', 'stock', 'material_id', pg_temp.id('m4'), 'quantity', 20, 'amount', 8000)));
select pg_temp.issue('m4', 'p1', 5);
insert into ids select 'ob2', id from public.opening_balances where state = 'posted';
select throws_like($$select public.reverse_opening_balances(pg_temp.id('ob2'), 'late', gen_random_uuid())$$, 'stock_already_used%',
  '13: opening stock that was issued stays');

-- ================================================ 14. the books close on a zero difference
select is((select difference from public.stock_ledger_check), 0::bigint, '14: 1200 equals the value of all stock at the end');
select is((select coalesce(sum(value), 0) from public.stock_movements), (select coalesce(sum(value), 0) from public.stock_levels), '14: movements add up to the levels');
select is((select count(*) from public.stock_levels where quantity < 0 or value < 0 or (quantity = 0 and value <> 0)), 0::bigint, '14: no level is negative, and zero stock has zero value');

select * from finish();
rollback;
