begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- a1 works and posts, a2 supervises, a3 reviews, a4 sees no money.
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000a' || n)::uuid, 'dash_user' || n || '@users.invalid' from generate_series(1, 4) n;
insert into public.profiles (id, username, display_name_ar, must_change_password)
select ('00000000-0000-0000-0000-0000000000a' || n)::uuid, 'dash_user' || n, 'مستخدم', false from generate_series(1, 4) n;
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a4' and capability = 'finance.view';

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
create function pg_temp.u(p_n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000a' || p_n)::uuid $$;
create function pg_temp.act(p_n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p_n), 'role', 'authenticated')::text, true) $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Cairo')::date $$;
create function pg_temp.net(p_code text) returns bigint language sql as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code = p_code $$;
create function pg_temp.photo(p_item uuid) returns void language plpgsql security definer as $$
declare v_id uuid;
begin
  insert into public.files (kind, storage_path, mime, size_bytes, uploaded_by)
  values ('photo', gen_random_uuid(), 'image/jpeg', 1000, pg_temp.u(1)) returning id into v_id;
  update public.files set state = 'confirmed', confirmed_at = now(),
    sha256 = encode(extensions.digest(v_id::text, 'sha256'), 'hex') where id = v_id;
  perform public.add_qc_photo(p_item, v_id);
end $$;
create function pg_temp.money(p_from int default 0) returns bigint[] language sql as $$
  select array[earned, collected, available, cheques_pending, cheques_issued]
  from public.dashboard_money(pg_temp.today() - p_from, pg_temp.today()) $$;
create function pg_temp.aging(p_k text) returns bigint[] language sql as $$
  select array[d0_30, d31_60, d61_90, d90_plus, total, on_account, cheques] from public.party_aging where party_id = pg_temp.id(p_k) $$;
create function pg_temp.receive(p_amount bigint, p_cheque text default null) returns uuid language sql as $$
  select public.post_client_receipt(gen_random_uuid(), jsonb_build_array(jsonb_build_object('project_id', pg_temp.id('p1'), 'amount', p_amount)),
    case when p_cheque is null then 'cash' else 'cheque' end, case when p_cheque is null then pg_temp.id('cash') end, p_reference => p_cheque,
    p_cheque_bank => case when p_cheque is not null then 'CIB' end, p_due_date => case when p_cheque is not null then pg_temp.today() end,
    p_warning_reason => 'test') $$;
create function pg_temp.bill(p_amount bigint, p_days int) returns uuid language sql as $$
  select public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), jsonb_build_array(jsonb_build_object(
    'kind', 'project_cost', 'project_id', pg_temp.id('p1'), 'amount', p_amount)), pg_temp.today() - p_days, p_warning_reason => 'test') $$;
create function pg_temp.notes(p_kind text) returns bigint language sql as $$ select count(*) from public.notifications where kind = p_kind $$;

set local role authenticated;
select pg_temp.act(1);
insert into ids select 'cash', public.upsert_cash_account(null, 'Safe', true);
insert into ids select 'c1', public.create_client('Client');
insert into ids select 's1', public.upsert_supplier(null, 'Supplier');
insert into ids select 'q1', public.create_quotation(pg_temp.id('c1'), 'execution', 'Sign');
select public.save_quotation_draft(id, client_id, division, 'Sign', request_date,
  '[{"description":"sign","pricing_mode":"unit","quantity":10,"unit_price":1000000,"expected_cost":600000}]', updated_at)
from public.quotations where id = pg_temp.id('q1');
select public.send_quotation(pg_temp.id('q1'));
select public.accept_quotation(pg_temp.id('q1'), 'phone', 'Ali');
insert into ids select 'p1', public.convert_quotation_to_project(pg_temp.id('q1'));
insert into ids select 'd1', id from public.project_deliverables where project_id = pg_temp.id('p1');
select is(pg_temp.money(), '{0,0,0,0,0}'::bigint[], 'nothing happened yet: every figure is zero');

-- ================================================ notifications: work and review
insert into ids select 'todo', public.create_work_item('general', 'Late', p_assignee_id => pg_temp.u(1), p_due_date => pg_temp.today() - 1);
insert into ids select 'w1', public.create_work_item('execution', 'Install', pg_temp.id('p1'), pg_temp.id('d1'), p_assignee_id => pg_temp.u(1),
  p_supervisor_id => pg_temp.u(2), p_due_date => pg_temp.today() - 2,
  p_spec => '{"dimensions":"3x2 m","material":"vinyl","finishing":"matt","sides":"1","colours":"4"}');
select public.set_work_item_state(pg_temp.id('w1'), 'ready');
select public.set_work_item_spec(id, spec, 10, null, 'standard text') from public.work_items where id = pg_temp.id('w1');
select public.confirm_preflight(id, updated_at) from public.work_items where id = pg_temp.id('w1');
select public.set_work_item_state(pg_temp.id('w1'), 'in_progress');
select is(public.refresh_my_notifications(), 2, 'two overdue items for the assignee');
select is(public.refresh_my_notifications(), 0, 'a second run on the same day adds nothing');
select is(pg_temp.notes('work_overdue'), 2::bigint, 'one per item');

select pg_temp.photo(pg_temp.id('w1')) from generate_series(1, 5);
select public.submit_for_review(pg_temp.id('w1'), pg_temp.u(3));
select is(public.dashboard_operations(pg_temp.today(), pg_temp.today()) ->> 'my_reviews', '0', 'the executor has nothing to review');
select pg_temp.act(3);
select is((select count(*) from public.notifications), 0::bigint, 'the notifications of someone else are invisible');
select is(public.refresh_my_notifications(), 1, 'the reviewer is told');
select results_eq('select kind, entity_id, read_at is null from public.notifications', $$select 'qc_review', pg_temp.id('w1'), true$$, 'about this item, unread');
select is(public.dashboard_operations(pg_temp.today(), pg_temp.today()) ->> 'my_reviews', '1', 'and the dashboard counts it');

-- ================================================ read marks, only one's own
insert into ids select 'n3', id from public.notifications;
select pg_temp.act(1);
select throws_ok($$select public.mark_notification_read(pg_temp.id('n3'))$$, 'P0002', null, 'the notification of someone else cannot be marked');
select throws_ok('update public.notifications set read_at = now()', '42501', null, 'no direct update');
select throws_ok('insert into public.notifications (user_id, kind, entity_type, entity_id, title, day) select user_id, kind, entity_type, entity_id, title, day + 1 from public.notifications',
  '42501', null, 'no direct insert');
select throws_ok('select public.generate_notifications()', '42501', null, 'the run for everybody is not for the browser');
select public.mark_notification_read(id) from public.notifications where entity_id = pg_temp.id('todo');
select is((select count(*) from public.notifications where read_at is null), 1::bigint, 'one read, one left');
select public.mark_all_read();
select is((select count(*) from public.notifications where read_at is null), 0::bigint, 'all read');
select public.refresh_my_notifications();
select is((select count(*) from public.notifications where read_at is null), 0::bigint, 'a refresh does not bring a read one back the same day');
select pg_temp.act(3);
select is((select count(*) from public.notifications where read_at is null), 1::bigint, 'the reviewer still has an unread one');

-- ================================================ ready for delivery, through the service path
select public.review_qc((select id from public.qc_cycles where work_item_id = pg_temp.id('w1')), 'approve');
reset role;
set local role service_role;
select public.generate_notifications();
reset role;
select is((select count(*) from public.notifications where kind = 'delivery_ready' and entity_id = pg_temp.id('p1') and user_id in (select pg_temp.u(n) from generate_series(1, 4) n)),
  4::bigint, 'no coordinator: everybody who may confirm a delivery is told');
set local role authenticated;
select pg_temp.act(1);

-- ================================================ money: every figure equals the ledger
select pg_temp.receive(1000000);
insert into ids select 'dl', public.confirm_delivery(gen_random_uuid(), pg_temp.id('p1'),
  jsonb_build_array(jsonb_build_object('deliverable_id', pg_temp.id('d1'), 'quantity', 4)), 'Ali', pg_temp.today() - 45);
select is(pg_temp.aging('c1'), '{0,3000000,0,0,3000000,0,0}'::bigint[], 'the debt ages from the delivery date, 45 days ago');
select public.confirm_delivery(gen_random_uuid(), pg_temp.id('p1'),
  jsonb_build_array(jsonb_build_object('deliverable_id', pg_temp.id('d1'), 'quantity', 2)), 'Ali');
select is(pg_temp.aging('c1'), '{2000000,3000000,0,0,5000000,0,0}'::bigint[], 'the second delivery is new');
insert into ids select 'ch', pg_temp.receive(3500000, '777');
select is(pg_temp.aging('c1'), '{1500000,0,0,0,1500000,0,3500000}'::bigint[], 'a payment settles the oldest first, the cheque is shown apart');
select is(pg_temp.money(60), array[-pg_temp.net('4000'), 1000000, pg_temp.net('1010'), 3500000, 0], 'an uncleared cheque is neither collected nor available');
select is((pg_temp.money(60))[1:3], '{6000000,1000000,1000000}'::bigint[], 'earned 60,000, collected 10,000, available 10,000');

select is(public.refresh_my_notifications(), 1, 'the cheque that is due');
select pg_temp.act(4);
select public.refresh_my_notifications();
select is(pg_temp.notes('cheque_due'), 0::bigint, 'not for someone who may not see money');
select pg_temp.act(1);
select public.clear_cheque(pg_temp.id('ch'), pg_temp.id('cash'), gen_random_uuid());
select is(pg_temp.money(60), '{6000000,4500000,4500000,0,0}'::bigint[], 'cleared: collected and available');
select public.undo_cheque_clearance(pg_temp.id('ch'), 'mistake', gen_random_uuid());
select public.bounce_cheque(pg_temp.id('ch'), 'no funds', gen_random_uuid());
select is(pg_temp.money(60), '{6000000,1000000,1000000,0,0}'::bigint[], 'bounced: gone from both');
select is(pg_temp.aging('c1'), '{2000000,3000000,0,0,5000000,0,0}'::bigint[], 'and the debt has its old age back');

select pg_temp.bill(1000000, 100);
select pg_temp.bill(500000, 5);
select public.post_payment(gen_random_uuid(), 400000, 'cash', p_supplier_id => pg_temp.id('s1'), p_cash_account_id => pg_temp.id('cash'));
select is(pg_temp.aging('s1'), '{500000,0,0,600000,1100000,0,0}'::bigint[], 'a supplier bill ages from its own date');
select is(pg_temp.money(60), array[-pg_temp.net('4000'), 1000000, pg_temp.net('1010'), 0, 0], 'paying a supplier changes available, not collected');
select is((select sum(total - on_account) from public.party_aging where party_type = 'client')::bigint, pg_temp.net('1100') + pg_temp.net('2100'), 'clients equal the ledger');
select is((select sum(total - on_account) from public.party_aging where party_type = 'supplier')::bigint, -pg_temp.net('2000') - pg_temp.net('1310'), 'suppliers equal the ledger');

select results_eq($$select contract_value, expected_cost, expected_profit, revenue, actual_cost, gross_profit, is_provisional, expected_cost_missing
    from public.project_profitability where project_id = pg_temp.id('p1')$$,
  $$select 10000000::bigint, d.expected_cost, 10000000 - d.expected_cost, 6000000::bigint, 1500000::bigint, 5100000::bigint, true, false
    from public.project_deliverables d where d.id = pg_temp.id('d1')$$, 'expected against actual, provisional while the project is open');

select public.reverse_delivery(pg_temp.id('dl'), 'wrong date', gen_random_uuid());
select is(pg_temp.aging('c1'), '{1000000,0,0,0,1000000,0,0}'::bigint[], 'a reversed delivery leaves no old debt');
select is((pg_temp.money(60))[1], -pg_temp.net('4000'), 'earned still equals the ledger');
select is(public.dashboard_operations(pg_temp.today() - 60, pg_temp.today()) ->> 'deliveries', '1', 'and is not counted as a delivery');
select throws_like('select * from public.dashboard_money(pg_temp.today(), pg_temp.today() - 1)', 'range_invalid%', 'a reversed range is refused');

-- ================================================ without finance.view
select pg_temp.act(4);
select throws_ok('select pg_temp.money()', '42501', 'permission denied: finance.view', 'no money figures without finance.view');
select is((select count(*) from public.party_aging) + (select count(*) from public.open_items) + (select count(*) from public.project_profitability), 0::bigint,
  'and the reports are empty');
select lives_ok('select public.dashboard_operations(pg_temp.today(), pg_temp.today())', 'operations stay visible');

select * from finish();
rollback;
