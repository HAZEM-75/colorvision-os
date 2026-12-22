begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'part0_user@users.invalid'),
  ('00000000-0000-0000-0000-0000000000a2', 'part0_limited@users.invalid');
insert into public.profiles (id, username, display_name_ar, must_change_password) values
  ('00000000-0000-0000-0000-0000000000a1', 'part0_user', 'مستخدم', false),
  ('00000000-0000-0000-0000-0000000000a2', 'part0_limited', 'مستخدم', false);
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a2' and capability = 'settings.manage';

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Cairo')::date $$;
create function pg_temp.month_start(p_back int) returns date language sql as $$
  select (date_trunc('month', pg_temp.today()) - make_interval(months => p_back))::date $$;
create function pg_temp.save(p_k text, p_lines jsonb, p_fixed bigint default null, p_valid date default null) returns void language sql as $$
  select public.save_quotation_draft(q.id, q.client_id, q.division, 'Sign', q.request_date, p_lines, q.updated_at,
    p_discount_fixed => p_fixed, p_valid_until => p_valid)
  from public.quotations q where q.id = pg_temp.id(p_k) $$;
create function pg_temp.line(p_price bigint, p_cost bigint, p_qty numeric default 1) returns jsonb language sql as $$
  select jsonb_build_object('description', 'x', 'pricing_mode', 'unit', 'quantity', p_qty, 'unit_price', p_price, 'expected_cost', p_cost) $$;
-- A sent quotation with one priced and costed line.
create function pg_temp.sent(p_k text, p_valid date default null) returns void language plpgsql as $$
begin
  insert into ids values (p_k, public.create_quotation(pg_temp.id('c1'), 'design', 'Sign'));
  perform pg_temp.save(p_k, jsonb_build_array(pg_temp.line(1000, 1)), null, p_valid);
  perform public.send_quotation(pg_temp.id(p_k));
end $$;
create function pg_temp.d(p_no int) returns public.project_deliverables language sql as $$
  select * from public.project_deliverables where project_id = pg_temp.id('p1') and deliverable_no = p_no $$;
-- One adjust line on deliverable p_no.
create function pg_temp.adjust(p_no int, p_qty numeric, p_amount bigint, p_cost bigint default 0) returns jsonb language sql as $$
  select jsonb_build_object('kind', 'adjust', 'deliverable_id', (pg_temp.d(p_no)).id, 'quantity_delta', p_qty,
    'amount_delta', p_amount, 'expected_cost_delta', p_cost) $$;
create function pg_temp.order_of(p_k text, variadic p_lines jsonb[]) returns void language sql as $$
  insert into ids values (p_k, public.create_change_order(pg_temp.id('p1'), 'change', to_jsonb(p_lines))) $$;
create function pg_temp.value_gap() returns bigint language sql as $$
  select (v.current_value - (select sum(d.net_value) from public.project_deliverables d where d.project_id = v.project_id))::bigint
  from public.project_contract_value v where v.project_id = pg_temp.id('p1') $$;

-- 3. largest remainder.
select is(private.allocate_by_largest_remainder('{1,1,1}', 100), '{34,33,33}'::bigint[], 'ties go to the earlier line');
select is(private.allocate_by_largest_remainder('{1,0,2}', 100), '{33,0,67}'::bigint[], 'the largest remainder first, a zero weight gets 0');
select is(private.allocate_by_largest_remainder('{0,1,1}', 1), '{0,1,0}'::bigint[], 'a zero weight never takes a leftover piaster');
select is(private.allocate_by_largest_remainder('{0,0}', 0), '{0,0}'::bigint[], 'all zero with total 0');
select is(private.allocate_by_largest_remainder('{5,7}', 0), '{0,0}'::bigint[], 'a 100% discount');
select is(private.allocate_by_largest_remainder('{9223372036854775807,9223372036854775806,1}', 9223372036854775807),
  '{4611686018427387904,4611686018427387903,0}'::bigint[], 'exact at the largest bigint');
select throws_ok($$select private.allocate_by_largest_remainder('{0,0}', 1)$$, '22023', null, 'nothing to allocate to');
select throws_ok($$select private.allocate_by_largest_remainder('{1,-1}', 1)$$, '22023', null, 'negative weight refused');
select is((select count(*) from generate_series(0, 3000) t, (values ('{1,1,1}'::bigint[]), ('{0,3,7}'), ('{999,1,0,5}'), ('{12345,67891,3}')) w(w)
  where (select sum(x) from unnest(private.allocate_by_largest_remainder(w.w, t)) x) <> t), 0::bigint, 'the parts always add up');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
insert into ids select 'c1', public.create_client('Client one');
insert into ids select 'c2', public.create_client('Client two');

-- 4. a line without an expected cost. 10. stale draft.
insert into ids select 'q1', public.create_quotation(pg_temp.id('c1'), 'execution', 'Sign');
select pg_temp.save('q1', jsonb_build_array(pg_temp.line(10001, 4000, 3), pg_temp.line(0, 0), pg_temp.line(20002, 9000, 2)), 1000);
select is((select public.quotation_warnings(version_id) from public.quotations_list where id = pg_temp.id('q1')),
  array['expected_cost_missing'], 'one line without a cost warns');
select is((select has_missing_cost from public.quotations_list where id = pg_temp.id('q1')), true, 'the list flags it');
select throws_like($$select public.send_quotation(pg_temp.id('q1'))$$, 'warning_reason_required: expected_cost_missing', 'and needs a written reason');
select throws_like($$select public.save_quotation_draft(id, client_id, division, 'Mine', request_date, '[]', updated_at - interval '1 microsecond')
  from public.quotations where id = pg_temp.id('q1')$$, 'stale_draft%', 'a draft changed since it was opened is refused');
select throws_ok($$select public.save_quotation_draft(id, client_id, division, 'Mine', request_date, '[]', null)
  from public.quotations where id = pg_temp.id('q1')$$, '55006', null, 'null is stale too');
select is((select title from public.quotations_list where id = pg_temp.id('q1')), 'Sign', 'and nothing was saved');
select public.send_quotation(pg_temp.id('q1'), 'cost not known yet');
select results_eq($$select warnings, warning_reason from public.quotation_versions where quotation_id = pg_temp.id('q1')$$,
  $$values (array['expected_cost_missing'], 'cost not known yet'::text)$$, 'the warning and its reason are stored');
select public.accept_quotation(pg_temp.id('q1'), 'phone', 'Ali');

-- 2, 3. deliverables at conversion. Weights 30003, 0, 40004, discount 1000, total 69007.
insert into ids select 'p1', public.convert_quotation_to_project(pg_temp.id('q1'));
select results_eq($$select deliverable_no, source, quantity, net_value, expected_cost, delivered_quantity
    from public.project_deliverables where project_id = pg_temp.id('p1') order by deliverable_no$$,
  $$values (1, 'contract'::text, 3::numeric, 29574::bigint, 4000::bigint, 0::numeric), (2, 'contract', 1, 0, 0, 0), (3, 'contract', 2, 39433, 9000, 0)$$,
  'the discount is spread exactly and the zero line stays at zero');
select is((select sum(net_value) from public.project_deliverables where project_id = pg_temp.id('p1')), 69007::numeric, 'the sum is the contract total');
select throws_ok($$update public.project_deliverables set net_value = 1$$, '42501', null, 'browser role cannot write deliverables');
select throws_ok($$insert into public.change_order_lines (change_order_id) values (gen_random_uuid())$$, '42501', null, 'nor change order lines');

-- 2. change orders.
select pg_temp.order_of('o1', '{"kind":"add","description":"lights","quantity":2.5,"unit_price":1001,"expected_cost":700}',
  pg_temp.adjust(1, -1, -9000, -500), pg_temp.adjust(3, 0, 567));
select results_eq($$select amount_delta, expected_cost_delta from public.change_orders where id = pg_temp.id('o1')$$,
  $$values (-5930::bigint, 200::bigint)$$, 'the header is the sum of the lines: 2503 (rounded) - 9000 + 567');
select results_eq($$select line_no, kind, quantity_delta, new_quantity, amount_delta from public.change_order_lines where change_order_id = pg_temp.id('o1') order by line_no$$,
  $$values (1, 'add'::text, 2.5::numeric, 2.5::numeric, 2503::bigint), (2, 'adjust', -1, 2, -9000), (3, 'adjust', 0, 2, 567)$$, 'the lines keep what was written');
select is((pg_temp.d(1)).quantity, 3::numeric, 'a pending order changes nothing');
select public.approve_change_order(pg_temp.id('o1'), 'phone', 'Ali');
select results_eq($$select deliverable_no, source, quantity, net_value, expected_cost from public.project_deliverables where project_id = pg_temp.id('p1') order by deliverable_no$$,
  $$values (1, 'contract'::text, 2::numeric, 20574::bigint, 3500::bigint), (2, 'contract', 1, 0, 0), (3, 'contract', 2, 40000, 9000), (4, 'change_order', 2.5, 2503, 700)$$,
  'approval adds, reduces and reprices');
select is(pg_temp.value_gap(), 0::bigint, 'the contract value equals the sum of the net values');

reset role;
set constraints all immediate;
set constraints all deferred;
select pass('the header sums hold at commit');
select throws_ok($$do $x$ begin
  insert into public.change_orders (project_id, change_no, description, amount_delta, expected_cost_delta)
    values (pg_temp.id('p1'), 99, 'no lines', 5, 0);
  set constraints all immediate;
end $x$ $$, '23514', null, 'owner: a header without matching lines is refused');
set constraints all deferred;
update public.project_deliverables set delivered_quantity = 1.5 where id = (pg_temp.d(1)).id;
select throws_ok($$update public.project_deliverables set delivered_quantity = 3 where id = (pg_temp.d(1)).id$$, '23514', null, 'owner: more than the quantity cannot be delivered');
select throws_ok($$delete from public.project_deliverables$$, '42501', null, 'owner: deliverables cannot be deleted');
select throws_ok($$update public.change_order_lines set amount_delta = 1$$, '42501', null, 'owner: order lines cannot be changed');
set local role authenticated;

select pg_temp.order_of('o2', pg_temp.adjust(1, -0.501, 0));
select throws_like($$select public.approve_change_order(pg_temp.id('o2'), 'phone', 'Ali')$$, 'deliverable_below_delivered%', 'below the delivered quantity refused');
select pg_temp.order_of('o3', pg_temp.adjust(3, -2.001, 0));
select throws_like($$select public.approve_change_order(pg_temp.id('o3'), 'phone', 'Ali')$$, 'deliverable_below_delivered%', 'a quantity below zero refused');
select pg_temp.order_of('o4', '{"kind":"add","description":"more","quantity":1,"unit_price":900000,"expected_cost":1}', pg_temp.adjust(4, 0, -2504));
select throws_like($$select public.approve_change_order(pg_temp.id('o4'), 'phone', 'Ali')$$, 'deliverable_value_negative%',
  'a line value below zero refused even when the contract value stays positive');
select results_eq($$select state, (select count(*) from public.project_deliverables where project_id = pg_temp.id('p1')),
    (select count(*) from public.client_approvals where entity_id = pg_temp.id('o4')) from public.change_orders where id = pg_temp.id('o4')$$,
  $$values ('pending'::text, 4::bigint, 0::bigint)$$, 'a refused approval leaves nothing behind');
select pg_temp.order_of('o5', pg_temp.adjust(1, -0.5, -20574), pg_temp.adjust(4, 0, -2503));
select lives_ok($$select public.approve_change_order(pg_temp.id('o5'), 'phone', 'Ali')$$, 'down to exactly the delivered quantity and exactly zero value');
select results_eq($$select (pg_temp.d(1)).quantity, (pg_temp.d(1)).net_value, (pg_temp.d(4)).net_value$$,
  $$values (1.5::numeric, 0::bigint, 0::bigint)$$, 'applied');
select is(pg_temp.value_gap(), 0::bigint, 'and the values still agree');

select throws_like($$select public.create_change_order(pg_temp.id('p1'), 'x', '[]')$$, 'no_lines%', 'an order needs a line');
select throws_like($$select public.create_change_order(pg_temp.id('p1'), 'x', '{}')$$, 'lines_invalid%', 'lines must be an array');
select throws_like($$select pg_temp.order_of('x', pg_temp.adjust(1, 0.0001, 0))$$, 'lines_invalid%', 'a fourth decimal is refused, not rounded');
select throws_ok($$select pg_temp.order_of('x', pg_temp.adjust(1, 0, 0))$$, '23514', null, 'an adjustment must change something');
select throws_ok($$select pg_temp.order_of('x', pg_temp.adjust(1, 1, 0), pg_temp.adjust(1, 1, 0))$$, '23505', null, 'one line per deliverable');
select throws_ok($$select pg_temp.order_of('x', '{"kind":"add","description":"x","quantity":0,"unit_price":1,"expected_cost":0}')$$, '23514', null, 'a new line needs a quantity');
select throws_ok($$select pg_temp.order_of('x', '{"kind":"add","description":"x","quantity":1,"unit_price":1}')$$, '23502', null, 'and an expected cost');
select throws_ok($$select pg_temp.order_of('x', '{"kind":"drop","amount_delta":1}')$$, '23514', null, 'unknown kind refused');

-- 5. withdrawal. 6. acceptance after the validity date.
select pg_temp.sent('q2', pg_temp.today() - 1);
select throws_like($$select public.accept_quotation(pg_temp.id('q2'), 'phone', 'Ali')$$, 'note_required_after_validity%', 'an expired offer needs a note');
select throws_like($$select public.accept_quotation(pg_temp.id('q2'), 'phone', 'Ali', now() - interval '3 days', ' ')$$, 'note_required_after_validity%',
  'a blank note is not a note, and an earlier approval time does not avoid it');
select throws_ok($$select public.withdraw_quotation(pg_temp.id('q2'), 'x')$$, '55006', null, 'only an accepted quotation is withdrawn');
insert into ids select 'a2', public.accept_quotation(pg_temp.id('q2'), 'phone', 'Ali', p_note => 'same price confirmed');
select pg_temp.sent('q3', pg_temp.today());
select lives_ok($$select public.accept_quotation(pg_temp.id('q3'), 'phone', 'Ali')$$, 'the validity day itself needs no note');
select throws_like($$select public.withdraw_quotation(pg_temp.id('q2'), ' ')$$, 'reason_required%', 'a reason is required');
select public.withdraw_quotation(pg_temp.id('q2'), 'client changed the plan');
select results_eq($$select state, accepted_version_id is not null from public.quotations where id = pg_temp.id('q2')$$,
  $$values ('withdrawn'::text, true)$$, 'withdrawn, and the accepted version is still known');
select is((select note from public.client_approvals where id = pg_temp.id('a2')), 'same price confirmed', 'the approval record stays');
select results_eq($$select from_state, to_state, note from public.quotation_status_history where quotation_id = pg_temp.id('q2') order by id desc limit 1$$,
  $$values ('accepted'::text, 'withdrawn'::text, 'client changed the plan'::text)$$, 'the history has the reason');
select throws_ok($$select public.withdraw_quotation(pg_temp.id('q2'), 'x')$$, '55006', null, 'not twice');
select throws_ok($$select public.convert_quotation_to_project(pg_temp.id('q2'))$$, '55006', null, 'a withdrawn quotation does not convert');
select throws_ok($$select public.accept_quotation(pg_temp.id('q2'), 'phone', 'Ali', null, 'x')$$, '55006', null, 'nor is it accepted again');
select throws_ok($$select public.withdraw_quotation(pg_temp.id('q1'), 'x')$$, '55006', null, 'a converted quotation cannot be withdrawn');

-- 12. company profile.
select lives_ok($$select public.set_company_profile('Color Vision', p_phone => ' ')$$, 'settings.manage writes the profile');
select results_eq($$select name, phone, updated_by from public.company_profile$$,
  $$values ('Color Vision'::text, null::text, '00000000-0000-0000-0000-0000000000a1'::uuid)$$, 'one row, blank becomes null');
select is((select count(*) from public.audit_logs where entity = 'company_profile' and action = 'update'), 1::bigint, 'audited');
select throws_ok($$update public.company_profile set name = 'x'$$, '42501', null, 'browser role cannot write it directly');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select throws_ok($$select public.set_company_profile('x')$$, '42501', null, 'without the capability it is refused');
select is((select name from public.company_profile), 'Color Vision', 'but every active user reads it');
reset role;

-- 9. client and project of a ledger line.
select throws_like($$select private.post_journal_entry_checked(gen_random_uuid(), 'x', jsonb_build_array(
    jsonb_build_object('account', '1100', 'debit', 5, 'client_id', pg_temp.id('c2'), 'project_id', pg_temp.id('p1')),
    '{"account":"3900","credit":5}'::jsonb))$$, 'client_project_mismatch%', 'a project of another client is refused');
select lives_ok($$select private.post_journal_entry_checked(gen_random_uuid(), 'x', jsonb_build_array(
    jsonb_build_object('account', '1100', 'debit', 5, 'client_id', pg_temp.id('c1'), 'project_id', pg_temp.id('p1')),
    '{"account":"3900","credit":5}'::jsonb))$$, 'the owner of the project is accepted');

-- 1. closed months. Only the month two back has a row.
create function pg_temp.post(p_date date) returns uuid language sql as $$
  select private.post_journal_entry_checked(gen_random_uuid(), 'x', '[{"account":"1200","debit":7},{"account":"3900","credit":7}]', p_date) $$;
select results_eq($$select entry_date, relates_to_month from private.posting_date(pg_temp.month_start(5))$$,
  $$values (pg_temp.month_start(5), null::date)$$, 'nothing closed: an old document keeps its date');
insert into public.accounting_periods (period_month, state, closed_at) values (pg_temp.month_start(2), 'closed', now());
select throws_like($$select pg_temp.post(pg_temp.month_start(2) + 3)$$, 'period_closed%', 'the closed month is refused');
select throws_like($$select pg_temp.post(pg_temp.month_start(3))$$, 'period_closed%', 'an older month with no row is refused');
select throws_ok($$select pg_temp.post(pg_temp.month_start(2) - 1)$$, '55006', null, 'with code 55006');
select is((select count(*) from public.accounting_periods where period_month = pg_temp.month_start(3)), 0::bigint, 'and no older month was opened');
select lives_ok($$select pg_temp.post(pg_temp.month_start(1))$$, 'the month after the closed one is accepted');
select results_eq($$select entry_date, relates_to_month from private.posting_date(pg_temp.month_start(1))$$,
  $$values (pg_temp.month_start(1), null::date)$$, 'an open month keeps the document date');
select results_eq($$select entry_date, relates_to_month from private.posting_date(pg_temp.month_start(1) - 1)$$,
  $$values (pg_temp.today(), pg_temp.month_start(2))$$, 'the last day of the closed month posts today, tagged with its month');
select results_eq($$select entry_date, relates_to_month from private.posting_date(pg_temp.month_start(4) + 5)$$,
  $$values (pg_temp.today(), pg_temp.month_start(4))$$, 'so does a month with no row');

select * from finish();
rollback;
