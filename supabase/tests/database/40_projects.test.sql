begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'project_user@users.invalid'),
  ('00000000-0000-0000-0000-0000000000a2', 'gated_user@users.invalid'),
  ('00000000-0000-0000-0000-0000000000a3', 'no_exception_user@users.invalid');
insert into public.profiles (id, username, display_name_ar, must_change_password) values
  ('00000000-0000-0000-0000-0000000000a1', 'project_user', 'مستخدم', false),
  ('00000000-0000-0000-0000-0000000000a2', 'gated_user', 'مستخدم', true),
  ('00000000-0000-0000-0000-0000000000a3', 'no_exception_user', 'مستخدم', false);
delete from public.user_capabilities
  where user_id = '00000000-0000-0000-0000-0000000000a3' and capability = 'project.close_exception';

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
-- A sent quotation with two lines, 100,000.00 less 10%.
create function pg_temp.sent_quotation(p_k text, p_client text, p_title text) returns void language plpgsql as $$
declare v uuid := public.create_quotation(pg_temp.id(p_client), 'execution', p_title);
begin
  insert into ids values (p_k, v);
  perform public.save_quotation_draft(v, pg_temp.id(p_client), 'execution', p_title, (now() at time zone 'Africa/Cairo')::date,
    '[{"description":"sign","pricing_mode":"area","quantity":2,"width_m":2.5,"height_m":2,"unit_price":900000,"expected_cost":3000000},
      {"description":"trip","pricing_mode":"unit","quantity":1,"unit_price":1000000,"expected_cost":500000,"is_setup_charge":true}]',
    (select updated_at from public.quotations where id = v),
    p_discount_percent => 10);
  perform public.send_quotation(v);
end $$;
create function pg_temp.lifecycle(p_k text) returns text language sql as $$ select lifecycle from public.projects where id = pg_temp.id(p_k) $$;
create function pg_temp.contract_values(p_k text) returns bigint[] language sql as $$
  select array[original_value, approved_total, pending_total, current_value] from public.project_contract_value where project_id = pg_temp.id(p_k) $$;
-- One-line change orders: a new deliverable, and a value change on the first deliverable.
create function pg_temp.add_line(p_price bigint, p_cost bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'add', 'description', 'x', 'quantity', 1, 'unit_price', p_price, 'expected_cost', p_cost)) $$;
create function pg_temp.reprice(p_k text, p_amount bigint, p_cost bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'adjust', 'deliverable_id', id, 'amount_delta', p_amount, 'expected_cost_delta', p_cost))
  from public.project_deliverables where project_id = pg_temp.id(p_k) and deliverable_no = 1 $$;
create function pg_temp.approvals(p_k text) returns bigint language sql as $$
  select count(*) from public.client_approvals where entity_type = 'change_order' and entity_id = pg_temp.id(p_k) $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- conversion.
insert into ids select 'c1', public.create_client('شركة أحمد', p_phone => '+20 10 1234 5678');
select pg_temp.sent_quotation('q1', 'c1', 'يافطة مدرسة');
select throws_like($$select public.convert_quotation_to_project(pg_temp.id('q1'))$$, 'illegal_transition%', 'only an accepted quotation converts');
insert into ids select 'a1', public.accept_quotation(pg_temp.id('q1'), 'phone', 'Ali');
insert into ids select 'p1', public.convert_quotation_to_project(pg_temp.id('q1'));
select is((select project_number from public.projects where id = pg_temp.id('p1')),
  'CV-' || extract(year from now() at time zone 'Africa/Cairo')::int || '-001', 'project number format CV-YYYY-NNN');
select results_eq($$select client_id, quotation_id, division, lifecycle from public.projects where id = pg_temp.id('p1')$$,
  $$values (pg_temp.id('c1'), pg_temp.id('q1'), 'execution'::text, 'active'::text)$$, 'the project belongs to the client and the quotation');
select is((select state from public.quotations where id = pg_temp.id('q1')), 'converted', 'the quotation is converted');
select results_eq($$select subtotal, discount_percent, discount_amount, total, expected_cost, approval_id from public.project_contracts where project_id = pg_temp.id('p1')$$,
  $$values (10000000::bigint, 10::numeric, 1000000::bigint, 9000000::bigint, 3500000::bigint, pg_temp.id('a1'))$$, 'the header copies the accepted totals and its approval');
select results_eq(
  $$select to_jsonb(l) - 'id' - 'project_id' from public.project_contract_lines l where project_id = pg_temp.id('p1') order by line_no$$,
  $$select to_jsonb(l) - 'id' - 'version_id' from public.quotation_lines l join public.quotations q on q.accepted_version_id = l.version_id
    where q.id = pg_temp.id('q1') order by line_no$$, 'the lines are copied exactly');
select throws_like($$select public.convert_quotation_to_project(pg_temp.id('q1'))$$, 'already_converted%', 'a second conversion is refused');
select throws_ok($$select public.convert_quotation_to_project(pg_temp.id('q1'))$$, '55006', null, 'with code 55006');
select is((select count(*) from public.projects), 1::bigint, 'and one project exists');
select throws_ok($$update public.project_contracts set total = 1$$, '42501', null, 'browser role cannot write contracts');
select throws_ok($$update public.project_contract_lines set quantity = 1$$, '42501', null, 'browser role cannot write contract lines');
select throws_ok($$insert into public.projects (project_number) values ('x')$$, '42501', null, 'browser role cannot insert projects');
select throws_ok($$update public.change_orders set state = 'approved'$$, '42501', null, 'browser role cannot approve directly');
reset role;

-- the contract is frozen for the owner too.
select throws_ok($$update public.project_contracts set total = 1, subtotal = 1, discount_amount = 0$$, '55006', null, 'owner: header update blocked');
select throws_ok($$delete from public.project_contracts$$, '55006', null, 'owner: header delete blocked');
select throws_ok($$update public.project_contract_lines set quantity = 9$$, '55006', null, 'owner: line update blocked');
select throws_ok($$delete from public.project_contract_lines$$, '55006', null, 'owner: line delete blocked');
select throws_ok($$insert into public.project_contract_lines (project_id, line_no, description, is_setup_charge, pricing_mode, quantity, waste_percent,
    unit_price, expected_cost, billable_quantity, line_total) values (pg_temp.id('p1'), 3, 'x', false, 'unit', 1, 0, 1, 0, 1, 1)$$,
  '55006', null, 'owner: adding a line blocked');
select throws_ok($$truncate public.project_contract_lines cascade$$, '42501', null, 'owner: truncate blocked');
select throws_ok($$update public.projects set client_id = gen_random_uuid()$$, '55006', null, 'owner: project identity blocked');
select throws_ok($$delete from public.projects$$, '42501', null, 'owner: project delete blocked');
set local role authenticated;

-- change orders.
select is(pg_temp.contract_values('p1'), '{9000000,0,0,9000000}'::bigint[], 'no change orders: current equals original');
insert into ids select 'o1', public.create_change_order(pg_temp.id('p1'), 'extra letter', pg_temp.add_line(500000, 200000));
insert into ids select 'o2', public.create_change_order(pg_temp.id('p1'), 'smaller sign', pg_temp.reprice('p1', -200000, -50000));
insert into ids select 'o3', public.create_change_order(pg_temp.id('p1'), 'lights', pg_temp.add_line(700000, 300000));
insert into ids select 'o4', public.create_change_order(pg_temp.id('p1'), 'paint', pg_temp.add_line(30000, 0));
select results_eq($$select change_number from public.change_orders order by change_no$$, array['CO-1', 'CO-2', 'CO-3', 'CO-4'], 'numbered per project');
select is(pg_temp.contract_values('p1'), '{9000000,0,1030000,9000000}'::bigint[], 'pending change orders do not count');

select throws_like($$select public.approve_change_order(pg_temp.id('o1'), 'phone', 'Ali', now() + interval '1 hour')$$, 'approved_at_future%', 'future approval refused');
select throws_ok($$select public.approve_change_order(pg_temp.id('o1'), 'phone', ' ')$$, '23514', null, 'contact name required');
select results_eq($$select state, pg_temp.approvals('o1') from public.change_orders where id = pg_temp.id('o1')$$,
  $$values ('pending'::text, 0::bigint)$$, 'a refused approval leaves no record and no change');
insert into ids select 'ao1', public.approve_change_order(pg_temp.id('o1'), 'whatsapp', 'Ali', now() - interval '1 hour', 'ok');
select is(pg_temp.approvals('o1'), 1::bigint, 'exactly one approval record');
select results_eq($$select state, approval_id, decided_by from public.change_orders where id = pg_temp.id('o1')$$,
  $$values ('approved'::text, pg_temp.id('ao1'), '00000000-0000-0000-0000-0000000000a1'::uuid)$$, 'linked to the change order');
select throws_ok($$select public.approve_change_order(pg_temp.id('o1'), 'phone', 'Ali')$$, '55006', null, 'approval cannot be repeated');
select throws_ok($$select public.reject_change_order(pg_temp.id('o1'), 'no')$$, '55006', null, 'an approved change order cannot be rejected');
select public.approve_change_order(pg_temp.id('o2'), 'phone', 'Ali');
select throws_ok($$select public.reject_change_order(pg_temp.id('o3'), ' ')$$, '22023', null, 'rejection needs a reason');
select public.reject_change_order(pg_temp.id('o3'), 'too expensive');
select throws_ok($$select public.approve_change_order(pg_temp.id('o3'), 'phone', 'Ali')$$, '55006', null, 'a rejected change order cannot be approved');
select is(pg_temp.approvals('o3'), 0::bigint, 'and gets no approval record');
select is(pg_temp.contract_values('p1'), '{9000000,300000,30000,9300000}'::bigint[],
  'approved +500,000 and -200,000 count, rejected and pending do not');
insert into ids select 'o5', public.create_change_order(pg_temp.id('p1'), 'too much', pg_temp.reprice('p1', -9300001, 0));
select throws_like($$select public.approve_change_order(pg_temp.id('o5'), 'phone', 'Ali')$$, 'contract_value_negative%', 'the contract value cannot go below zero');
reset role;
select throws_ok($$update public.change_orders set amount_delta = 1 where id = pg_temp.id('o1')$$, '55006', null, 'owner: approved amount blocked');
select throws_ok($$update public.change_orders set amount_delta = 1 where id = pg_temp.id('o4')$$, '55006', null, 'owner: pending amount blocked too');
select throws_ok($$update public.change_orders set state = 'pending', reject_reason = null, decided_at = null where id = pg_temp.id('o3')$$,
  '55006', null, 'owner: a decision cannot be undone');
select throws_ok($$update public.change_orders set state = 'approved', decided_at = now(), approval_id = pg_temp.id('a1') where id = pg_temp.id('o4')$$,
  '23514', null, 'owner: the approval must belong to this change order');
select throws_ok($$delete from public.change_orders where id = pg_temp.id('o4')$$, '55006', null, 'owner: delete blocked');
set local role authenticated;

-- lifecycle.
select throws_ok($$select public.set_project_lifecycle(pg_temp.id('p1'), 'cancelled')$$, '22023', null, 'cancelling needs a reason');
select throws_ok($$select public.set_project_lifecycle(pg_temp.id('p1'), 'closed_with_exception', ' ')$$, '22023', null, 'closing with an exception needs a reason');
select throws_ok($$select public.set_project_lifecycle(pg_temp.id('p1'), 'active', 'x')$$, '55006', null, 'no move to the same state');
select throws_ok($$select public.set_project_lifecycle(pg_temp.id('p1'), null, 'x')$$, '55006', null, 'nor to nothing');
-- Owner rule 7 (2026-12-24): completing needs everything delivered and the money settled.
select throws_like($$select public.set_project_lifecycle(pg_temp.id('p1'), 'completed')$$, 'not_fully_delivered%', 'not before everything is delivered');
-- Overnight, part 1.1: a deliverable without a work item needs a written waiver.
select public.waive_deliverable_qc(id, 'test') from public.project_deliverables where project_id = pg_temp.id('p1');
select public.confirm_delivery(gen_random_uuid(), pg_temp.id('p1'),
  (select jsonb_agg(jsonb_build_object('deliverable_id', id, 'quantity', quantity)) from public.project_deliverables where project_id = pg_temp.id('p1')), 'Ali');
select throws_like($$select public.set_project_lifecycle(pg_temp.id('p1'), 'completed')$$, 'not_settled%', 'nor while the client owes');
select public.post_client_receipt(gen_random_uuid(), jsonb_build_array(jsonb_build_object('project_id', pg_temp.id('p1'), 'amount', 9300000)),
  'cash', public.upsert_cash_account(null, 'Safe', true));
select public.set_project_lifecycle(pg_temp.id('p1'), 'completed');
select throws_like($$select public.create_change_order(pg_temp.id('p1'), 'x', pg_temp.add_line(1, 0))$$, 'project_not_active%', 'no change orders after completion');
select throws_like($$select public.approve_change_order(pg_temp.id('o4'), 'phone', 'Ali')$$, 'project_not_active%', 'nor approvals');
select lives_ok($$select public.reject_change_order(pg_temp.id('o5'), 'wrong')$$, 'rejecting still works');
select throws_ok($$select public.set_project_lifecycle(pg_temp.id('p1'), 'cancelled', 'x')$$, '55006', null, 'completed cannot jump to cancelled');
select throws_ok($$select public.set_project_lifecycle(pg_temp.id('p1'), 'active')$$, '22023', null, 'reopening needs a reason');
select public.set_project_lifecycle(pg_temp.id('p1'), 'active', 'by mistake');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.set_project_lifecycle(pg_temp.id('p1'), 'closed_with_exception', 'x')$$, '42501', null, 'exception closing needs the capability');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select public.set_project_lifecycle(pg_temp.id('p1'), 'closed_with_exception', 'client left');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.set_project_lifecycle(pg_temp.id('p1'), 'active', 'x')$$, '42501', null, 'undoing it needs the capability too');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select public.set_project_lifecycle(pg_temp.id('p1'), 'active', 'client came back');
select public.set_project_lifecycle(pg_temp.id('p1'), 'cancelled', 'client left');
select throws_ok($$select public.set_project_lifecycle(pg_temp.id('p1'), 'active', 'x')$$, '55006', null, 'cancelled is final');
select is(pg_temp.lifecycle('p1'), 'cancelled', 'still cancelled');
select results_eq($$select to_state, note from public.project_activity where project_id = pg_temp.id('p1') and event = 'lifecycle_changed' order by id$$,
  $$values ('completed'::text, null::text), ('active', 'by mistake'), ('closed_with_exception', 'client left'), ('active', 'client came back'), ('cancelled', 'client left')$$,
  'every move is in the activity with its reason');
select results_eq($$select event from public.project_activity where change_order_id = pg_temp.id('o3') order by id$$,
  array['change_order_created', 'change_order_rejected'], 'change order events are logged');
reset role;
select throws_ok($$update public.projects set lifecycle = 'active' where id = pg_temp.id('p1')$$, '55006', null, 'owner: cancelled is final');
select throws_ok($$delete from public.project_activity$$, '42501', null, 'owner: activity cannot be deleted');
set local role authenticated;

-- search: exact before fuzzy, Arabic variants equal.
insert into ids select 'c2', public.create_client('مؤسسة احمد للدعاية 01012345678');
insert into ids select 'c3', public.create_client('مصنع البركة');
select public.archive_client(pg_temp.id('c3'), 'closed');
select results_eq($$select id, rank from public.global_search('٠١٠١٢٣٤٥٦٧٨') limit 1$$, $$values (pg_temp.id('c1'), 3::real)$$,
  'an exact phone in Arabic digits comes before a name that contains it');
select is((select count(*) from public.global_search('01012345678') where id = pg_temp.id('c2')), 1::bigint, 'the name match is still listed');
select results_eq($$select kind, id from public.global_search((select lower(quotation_number) from public.quotations where id = pg_temp.id('q1'))) limit 2$$,
  $$values ('quotation'::text, pg_temp.id('q1')), ('project', pg_temp.id('p1'))$$, 'a quotation number finds the quotation, then its project');
select results_eq($$select kind, id from public.global_search((select project_number from public.projects where id = pg_temp.id('p1'))) limit 1$$,
  $$values ('project'::text, pg_temp.id('p1'))$$, 'a project number finds the project');
select results_eq($$select id from public.global_search('احمد') where kind = 'client' order by id$$,
  $$select id from public.global_search('أَحْمَد') where kind = 'client' order by id$$, 'alef forms and diacritics are equal');
select is((select count(*) from public.global_search('أحمد') where kind = 'client'), 2::bigint, 'both spellings are found');
select is((select count(*) from public.global_search('مدرسه') where kind = 'project'), 1::bigint, 'teh marbuta equals heh');
select is((select count(*) from public.global_search('البركه مصنغ') where id = pg_temp.id('c3') and is_archived and rank < 1), 1::bigint,
  'a misspelled name is found by similarity and flagged as archived');
select is((select count(*) from public.global_search('  ')), 0::bigint, 'an empty query returns nothing');
select is((select count(*) from public.global_search('%')), 0::bigint, 'wildcards are literal');

-- permissions.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is((select count(*) from public.projects_list), 0::bigint, 'a user who must change the password reads no projects');
select is((select count(*) from public.project_contracts), 0::bigint, 'and no contracts');
select is((select count(*) from public.change_orders), 0::bigint, 'and no change orders');
select throws_ok($$select public.convert_quotation_to_project(pg_temp.id('q1'))$$, '42501', null, 'and cannot convert');
select throws_ok($$select public.approve_change_order(pg_temp.id('o4'), 'phone', 'x')$$, '42501', null, 'nor approve');
select throws_ok($$select * from public.global_search('x')$$, '42501', null, 'nor search');
select throws_ok($$select public.create_job_template('x', '[]')$$, '42501', null, 'nor create templates');
reset role;

select * from finish();
rollback;
