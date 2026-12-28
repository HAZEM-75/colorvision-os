begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Fixes from the owner's review of batch B, called through the public functions as normal users.
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000a' || n)::uuid, 'fix_user' || n || '@users.invalid' from generate_series(1, 6) n;
insert into public.profiles (id, username, display_name_ar, must_change_password)
select ('00000000-0000-0000-0000-0000000000a' || n)::uuid, 'fix_user' || n, 'مستخدم', false from generate_series(1, 6) n;
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a6' and capability in ('qc.review', 'delivery.confirm');

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
create function pg_temp.u(p_n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000a' || p_n)::uuid $$;
create function pg_temp.act(p_n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p_n), 'role', 'authenticated')::text, true) $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Cairo')::date $$;
create function pg_temp.month_start(p_back int) returns date language sql as $$
  select (date_trunc('month', pg_temp.today()) - make_interval(months => p_back))::date $$;
create function pg_temp.net(p_code text, p_k text) returns bigint language sql as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines where account_code = p_code and project_id = pg_temp.id(p_k) $$;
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
  insert into ids select p_k || '_d', id from public.project_deliverables where project_id = pg_temp.id(p_k);
end $$;
create function pg_temp.deliver(p_k text, p_quantity numeric, p_on date default null) returns uuid language sql as $$
  select public.confirm_delivery(gen_random_uuid(), pg_temp.id(p_k),
    jsonb_build_array(jsonb_build_object('deliverable_id', pg_temp.id(p_k || '_d'), 'quantity', p_quantity)), 'Ali', p_on) $$;
-- What the Edge Function does.
create function pg_temp.file(p_k text, p_by int) returns void language plpgsql security definer as $$
declare v_id uuid;
begin
  insert into public.files (kind, storage_path, mime, size_bytes, uploaded_by)
  values ('photo', gen_random_uuid(), 'image/jpeg', 1000, pg_temp.u(p_by)) returning id into v_id;
  insert into ids values (p_k, v_id);
  update public.files set state = 'confirmed', confirmed_at = now(), sha256 = encode(extensions.digest(p_k, 'sha256'), 'hex') where id = v_id;
end $$;
-- A printing item in progress: a1 executes, a2 supervises.
create function pg_temp.started(p_k text, p_project text, p_quantity numeric) returns void language plpgsql as $$
declare v_spec jsonb := '{"dimensions":"1","material":"1","finishing":"1","sides":"1","colours":"1"}';
begin
  insert into ids values (p_k, public.create_work_item('printing', p_k, pg_temp.id(p_project), pg_temp.id(p_project || '_d'),
    p_assignee_id => pg_temp.u(1), p_supervisor_id => pg_temp.u(2)));
  perform public.set_work_item_state(pg_temp.id(p_k), 'ready');
  perform public.set_work_item_spec(pg_temp.id(p_k), v_spec, p_quantity, null, 'text only');
  perform public.confirm_preflight(id, updated_at) from public.work_items where id = pg_temp.id(p_k);
  perform public.set_work_item_state(pg_temp.id(p_k), 'in_progress');
end $$;
create function pg_temp.photos(p_k text, p_prefix text, p_by int default 1) returns void language plpgsql as $$
begin
  for i in 1..2 loop
    perform pg_temp.file(p_prefix || i, p_by);
    perform public.add_qc_photo(pg_temp.id(p_k), pg_temp.id(p_prefix || i));
  end loop;
end $$;
create function pg_temp.cycle(p_k text) returns uuid language sql as $$
  select id from public.qc_cycles where work_item_id = pg_temp.id(p_k) order by cycle_no desc limit 1 $$;
create function pg_temp.decide(p_k text, p_decision text) returns void language plpgsql as $$
begin
  perform public.submit_for_review(pg_temp.id(p_k), pg_temp.u(3));
  perform pg_temp.act(3);
  perform public.review_qc(pg_temp.cycle(p_k), p_decision, 'because');
  perform pg_temp.act(1);
end $$;
create function pg_temp.approved_item(p_k text, p_project text, p_quantity numeric) returns void language plpgsql as $$
begin
  perform pg_temp.started(p_k, p_project, p_quantity);
  perform pg_temp.photos(p_k, p_k || '_');
  perform pg_temp.decide(p_k, 'approve');
end $$;

set local role authenticated;
select pg_temp.act(1);
insert into ids select 'c1', public.create_client('Client');
insert into ids select 'cash', public.upsert_cash_account(null, 'Safe', true);
insert into ids select 's1', public.upsert_supplier(null, 'Supplier');
insert into ids select 's2', public.upsert_supplier(null, 'Supplier two');
insert into ids select 'k1', public.upsert_contractor(null, 'Contractor');

-- ================================================ 1. every deliverable needs quality approval, or a written waiver
select pg_temp.project('p1', 10, 1000);
select throws_like($$select pg_temp.deliver('p1', 1)$$, 'qc_not_approved%', '1: a deliverable without a work item is not delivered');
select throws_like($$select public.waive_deliverable_qc(pg_temp.id('p1_d'), ' ')$$, 'reason_required%', '1: a waiver needs a reason');
select pg_temp.act(6);
select throws_ok($$select public.waive_deliverable_qc(pg_temp.id('p1_d'), 'x')$$, '42501', null, '1: and qc.review or delivery.confirm');
select pg_temp.act(1);
select lives_ok($$select public.waive_deliverable_qc(pg_temp.id('p1_d'), 'delivery fee')$$, '1: waived');
select results_eq($$select qc_waived_reason, qc_waived_by, approved_quantity from public.deliverable_quality where deliverable_id = pg_temp.id('p1_d')$$,
  $$values ('delivery fee'::text, pg_temp.u(1), 10::numeric)$$, '1: the reason is visible to the delivery screen');
select ok(exists (select 1 from public.audit_logs where entity = 'project_deliverables' and entity_id = pg_temp.id('p1_d')::text and reason = 'delivery fee'),
  '1: and audited');
select lives_ok($$select pg_temp.deliver('p1', 4)$$, '1: a waived deliverable is delivered');
select public.unwaive_deliverable_qc(pg_temp.id('p1_d'), 'mistake');
select throws_like($$select pg_temp.deliver('p1', 1)$$, 'qc_not_approved%', '1: the waiver can be taken back');

-- ================================================ 2. a cancelled work item is not an approval
select pg_temp.project('p2', 10, 1000);
insert into ids select 'w2', public.create_work_item('printing', 'print', pg_temp.id('p2'), pg_temp.id('p2_d'));
select public.set_work_item_state(pg_temp.id('w2'), 'cancelled', p_note => 'not needed');
select throws_like($$select pg_temp.deliver('p2', 1)$$, 'qc_not_approved%', '2: a cancelled item approves nothing');
select pg_temp.approved_item('w2a', 'p2', 10);
select pg_temp.started('w2b', 'p2', 10);
select throws_like($$select public.waive_deliverable_qc(pg_temp.id('p2_d'), 'x')$$, 'qc_in_progress%', '2: no waiver over work that waits for review');
select pg_temp.photos('w2b', 'w2b_');
select pg_temp.decide('w2b', 'reject');
select throws_like($$select pg_temp.deliver('p2', 1)$$, 'qc_not_approved%', '2: a rejected item blocks');
select public.set_work_item_state(pg_temp.id('w2b'), 'cancelled', p_note => 'x');
select throws_like($$select pg_temp.deliver('p2', 1)$$, 'qc_not_approved%', '2: cancelling the rejected item does not lift the block');

-- ================================================ 3. who took part in the current cycle cannot review it
select pg_temp.project('p3', 10, 1000);
select pg_temp.started('w3', 'p3', 10);
select public.update_work_item(pg_temp.id('w3'), 'w3', pg_temp.id('p3_d'), p_assignee_id => pg_temp.u(4), p_supervisor_id => pg_temp.u(5));
select throws_like($$select public.assign_reviewer(pg_temp.id('w3'), pg_temp.u(1))$$, 'reviewer_conflict%', '3: not an earlier assignee');
select throws_like($$select public.assign_reviewer(pg_temp.id('w3'), pg_temp.u(2))$$, 'reviewer_conflict%', '3: not an earlier supervisor');
select public.assign_reviewer(pg_temp.id('w3'), pg_temp.u(3));
select pg_temp.act(3);
select pg_temp.photos('w3', 'w3_', 3);
select pg_temp.act(4);
select throws_like($$select public.submit_for_review(pg_temp.id('w3'))$$, 'reviewer_conflict%', '3: submission: not who uploaded a photo');
select throws_like($$select public.submit_for_review(pg_temp.id('w3'), pg_temp.u(1))$$, 'reviewer_conflict%', '3: submission: not an earlier assignee');
select public.assign_reviewer(pg_temp.id('w3'), null);
select throws_like($$select public.assign_reviewer(pg_temp.id('w3'), pg_temp.u(3))$$, 'reviewer_conflict%', '3: assignment: not who uploaded a photo');
reset role;
-- A reviewer who slipped in before this rule is stopped at the decision.
alter table public.qc_cycles disable trigger qc_cycles_guard;
alter table public.work_items disable trigger work_items_guard;
update public.qc_cycles set submitted_at = now(), submitted_by = pg_temp.u(4), reviewer_id = pg_temp.u(3), spec_snapshot = '{}' where id = pg_temp.cycle('w3');
update public.work_items set state = 'pending_review' where id = pg_temp.id('w3');
set constraints all immediate; -- the pending checks would block ALTER TABLE
set constraints all deferred;
alter table public.qc_cycles enable trigger qc_cycles_guard;
alter table public.work_items enable trigger work_items_guard;
set local role authenticated;
select pg_temp.act(3);
select throws_like($$select public.review_qc(pg_temp.cycle('w3'), 'approve')$$, 'reviewer_conflict%', '3: decision: not who uploaded a photo');
select pg_temp.act(1);
-- A new cycle starts clean: the earlier assignee took no part in it.
select pg_temp.started('w3b', 'p3', 10);
select public.update_work_item(pg_temp.id('w3b'), 'w3b', pg_temp.id('p3_d'), p_assignee_id => pg_temp.u(4), p_supervisor_id => pg_temp.u(5));
select pg_temp.photos('w3b', 'w3b_');
select pg_temp.decide('w3b', 'reject');
select lives_ok($$select public.assign_reviewer(pg_temp.id('w3b'), pg_temp.u(1))$$, '3: after a rejection the earlier assignee may review the next cycle');
select throws_like($$select public.assign_reviewer(pg_temp.id('w3b'), pg_temp.u(4))$$, 'reviewer_conflict%', '3: the present one may not');

-- ================================================ 4. a raised quantity
select pg_temp.project('p4', 10, 1000);
select pg_temp.approved_item('w4', 'p4', 10);
select pg_temp.deliver('p4', 4);
select public.approve_change_order(public.create_change_order(pg_temp.id('p4'), 'more', jsonb_build_array(jsonb_build_object(
  'kind', 'adjust', 'deliverable_id', pg_temp.id('p4_d'), 'quantity_delta', 5, 'amount_delta', 5000))), 'phone', 'Ali');
select results_eq($$select approved_quantity, deliverable_now from public.deliverable_quality where deliverable_id = pg_temp.id('p4_d')$$,
  $$values (10::numeric, 6::numeric)$$, '4: ten approved, six of them left');
select throws_like($$select pg_temp.deliver('p4', 7)$$, 'qc_not_approved%', '4: the extra pieces are not approved');
select pg_temp.started('w4b', 'p4', 5);
select lives_ok($$select pg_temp.deliver('p4', 6)$$, '4: approved pieces stay deliverable while the extra ones are made');
select throws_like($$select pg_temp.deliver('p4', 1)$$, 'qc_not_approved%', '4: but not the extra ones');
select pg_temp.photos('w4b', 'w4b_');
select pg_temp.decide('w4b', 'approve');
select lives_ok($$select pg_temp.deliver('p4', 5)$$, '4: with their own approval the extra pieces are delivered');

-- ================================================ 5. reconciliation follows the date of its document
select pg_temp.project('p5', 10, 1000);
select public.waive_deliverable_qc(pg_temp.id('p5_d'), 'test');
insert into ids select 'd5', pg_temp.deliver('p5', 5, pg_temp.month_start(2));
insert into ids select 'b5', public.post_supplier_bill(gen_random_uuid(), pg_temp.id('s1'), jsonb_build_array(jsonb_build_object(
  'kind', 'project_cost', 'project_id', pg_temp.id('p5'), 'amount', 400)), pg_temp.month_start(1));
select results_eq($$select entry_date, relates_to_month from public.journal_entries where source_type like 'reconcile%' and source_id in (pg_temp.id('d5'), pg_temp.id('b5')) order by 1$$,
  $$values (pg_temp.month_start(2), null::date), (pg_temp.month_start(1), null)$$, '5: revenue and cost of sales on the date of the document');
select public.reverse_delivery(pg_temp.id('d5'), 'x', gen_random_uuid());
select is((select entry_date from public.journal_entries where source_type = 'reconcile_delivery_reversal' and source_id = pg_temp.id('d5')), pg_temp.today(),
  '5: a reversal is dated today');

-- ================================================ 6. paid bills and acceptances
create function pg_temp.bill(p_amount bigint, p_supplier text) returns uuid language sql as $$
  select public.post_supplier_bill(gen_random_uuid(), pg_temp.id(p_supplier), jsonb_build_array(jsonb_build_object(
    'kind', 'project_cost', 'project_id', pg_temp.id('p5'), 'amount', p_amount)), p_warning_reason => 'test') $$;
insert into ids select 'b6', pg_temp.bill(1000, 's2');
insert into ids select 'b6b', pg_temp.bill(500, 's2');
select public.post_other_income(gen_random_uuid(), 100000, 'cash', pg_temp.id('cash'), 'x');
insert into ids select 'y6', public.post_payment(gen_random_uuid(), 600, 'cash', p_supplier_id => pg_temp.id('s2'), p_cash_account_id => pg_temp.id('cash'));
select throws_like($$select public.reverse_money_document(pg_temp.id('b6'), 'x', gen_random_uuid())$$,
  'document_already_paid: reverse ' || (select doc_number from public.money_documents where id = pg_temp.id('y6')) || ' first', '6: a paid bill names its payment');
select lives_ok($$select public.reverse_money_document(pg_temp.id('b6b'), 'x', gen_random_uuid())$$, '6: a later unpaid bill is reversed');
select public.reverse_money_document(pg_temp.id('y6'), 'x', gen_random_uuid());
select lives_ok($$select public.reverse_money_document(pg_temp.id('b6'), 'x', gen_random_uuid())$$, '6: and the first one after its payment');
insert into ids select 'g6', public.create_contractor_agreement(gen_random_uuid(), pg_temp.id('k1'), pg_temp.id('p5'), 'install', 10000);
insert into ids select 'a6', public.accept_contractor_work(gen_random_uuid(), pg_temp.id('g6'), 5000);
insert into ids select 'y6k', public.post_payment(gen_random_uuid(), 5000, 'cash', p_agreement_id => pg_temp.id('g6'), p_cash_account_id => pg_temp.id('cash'));
select throws_like($$select public.reverse_money_document(pg_temp.id('a6'), 'x', gen_random_uuid())$$,
  'document_already_paid: reverse ' || (select doc_number from public.money_documents where id = pg_temp.id('y6k')) || ' first', '6: a paid acceptance too');
select public.reverse_money_document(pg_temp.id('y6k'), 'x', gen_random_uuid());
select lives_ok($$select public.reverse_money_document(pg_temp.id('a6'), 'x', gen_random_uuid())$$, '6: after its payment it is reversed');

-- ================================================ 7. a receipt whose deposit was kept
select pg_temp.project('p7', 10, 1000);
insert into ids select 'r7', public.post_client_receipt(gen_random_uuid(), jsonb_build_array(jsonb_build_object('project_id', pg_temp.id('p7'), 'amount', 3000)),
  'cash', pg_temp.id('cash'));
insert into ids select 'q7', public.post_client_receipt(gen_random_uuid(), jsonb_build_array(jsonb_build_object('project_id', pg_temp.id('p7'), 'amount', 700)),
  'cheque', p_reference => '77');
insert into ids select 'q7p', public.post_client_receipt(gen_random_uuid(), jsonb_build_array(jsonb_build_object('project_id', pg_temp.id('p7'), 'amount', 800)),
  'cheque', p_reference => '78');
select public.clear_cheque(pg_temp.id('q7'), pg_temp.id('cash'), gen_random_uuid());
select public.set_project_lifecycle(pg_temp.id('p7'), 'cancelled', 'client left');
insert into ids select 'dk7', public.keep_project_deposit(gen_random_uuid(), pg_temp.id('p7'), 'penalty');
select throws_like($$select public.reverse_money_document(pg_temp.id('r7'), 'x', gen_random_uuid())$$,
  'deposit_was_kept: reverse ' || (select doc_number from public.money_documents where id = pg_temp.id('dk7')) || ' first', '7: a kept deposit holds its receipt');
select throws_like($$select public.undo_cheque_clearance(pg_temp.id('q7'), 'x', gen_random_uuid())$$, 'deposit_was_kept%', '7: and the clearance of its cheque');
select lives_ok($$select public.bounce_cheque(pg_temp.id('q7p'), 'x', gen_random_uuid())$$, '7: a pending cheque was never kept, it can bounce');
select public.reverse_money_document(pg_temp.id('dk7'), 'x', gen_random_uuid());
select lives_ok($$select public.reverse_money_document(pg_temp.id('r7'), 'x', gen_random_uuid())$$, '7: afterwards the receipt is reversed');
select is(array[pg_temp.net('2100', 'p7'), pg_temp.net('4100', 'p7')], '{-700,0}'::bigint[], '7: only the cleared cheque is left');

select * from finish();
rollback;
