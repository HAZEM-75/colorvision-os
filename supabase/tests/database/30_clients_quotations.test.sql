begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'sales_user@users.invalid'),
  ('00000000-0000-0000-0000-0000000000a2', 'gated_user@users.invalid');
insert into public.profiles (id, username, display_name_ar, must_change_password) values
  ('00000000-0000-0000-0000-0000000000a1', 'sales_user', 'مستخدم', false),
  ('00000000-0000-0000-0000-0000000000a2', 'gated_user', 'مستخدم', true);

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
create function pg_temp.state(p_k text) returns text language sql as $$
  select state from public.quotations where id = pg_temp.id(p_k) $$;
-- Saves the draft of quotation p_k with the given lines and discount.
create function pg_temp.save(p_k text, p_lines jsonb, p_percent numeric default null, p_fixed bigint default null) returns void
language sql as $$
  select public.save_quotation_draft(q.id, q.client_id, q.division, 'Sign', q.request_date, p_lines, q.updated_at,
    p_discount_percent => p_percent, p_discount_fixed => p_fixed)
  from public.quotations q where q.id = pg_temp.id(p_k) $$;
create function pg_temp.line(p_price bigint, p_cost bigint default 0, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('description', 'x', 'pricing_mode', 'unit', 'quantity', 1, 'unit_price', p_price, 'expected_cost', p_cost) || p_extra $$;
create function pg_temp.latest(p_k text) returns public.quotation_versions language sql as $$
  select * from public.quotation_versions where quotation_id = pg_temp.id(p_k) order by version_no desc limit 1 $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- numbering.
insert into ids select 'c1', public.create_client('شركة أحمد', p_phone => '+20 10 1234 5678');
insert into ids select 'q1', public.create_quotation(pg_temp.id('c1'), 'execution', 'Sign');
select matches((select client_number from public.clients where id = pg_temp.id('c1')), '^C-[0-9]{4}-[0-9]{3,}$', 'client number format');
select is((select quotation_number from public.quotations where id = pg_temp.id('q1')),
  'Q-' || extract(year from now() at time zone 'Africa/Cairo')::int || '-001', 'quotation number format Q-YYYY-NNN');
select is(pg_temp.state('q1'), 'draft', 'starts as draft');

-- money.
select pg_temp.save('q1', jsonb_build_array(
  pg_temp.line(10000, 50000, '{"pricing_mode":"area","width_m":2.5,"height_m":1.2,"quantity":3,"waste_percent":10}')));
select is((pg_temp.latest('q1')).subtotal, 99000::bigint, 'area 2.5 x 1.2 x 3 + 10% waste at 100.00 per m2');
select is((select billable_quantity from public.quotation_lines where version_id = (pg_temp.latest('q1')).id), 9.9, 'billable area is 9.9 m2');

select pg_temp.save('q1', jsonb_build_array(
  pg_temp.line(1, 0, '{"pricing_mode":"area","width_m":0.5,"height_m":1}'),
  pg_temp.line(1, 0, '{"pricing_mode":"area","width_m":0.5,"height_m":1}'),
  pg_temp.line(1, 0, '{"pricing_mode":"area","width_m":0.4999,"height_m":1}'),
  pg_temp.line(5, 0, '{"quantity":0.5}')));
select results_eq($$select line_total from public.quotation_lines where version_id = (pg_temp.latest('q1')).id order by line_no$$,
  '{1,1,0,3}'::bigint[], 'half a piaster rounds up per line, just below rounds down');
select is((pg_temp.latest('q1')).subtotal, 5::bigint, 'the subtotal is the sum of rounded lines');

-- Exact area is 0.12497500125 m2. Rounding it first (0.125) would give 12500.
select pg_temp.save('q1', jsonb_build_array(
  pg_temp.line(99999, 0, '{"pricing_mode":"area","width_m":0.3333,"height_m":0.3333,"waste_percent":12.5}')));
select is((pg_temp.latest('q1')).subtotal, 12497::bigint, 'the area is not rounded before pricing');

select pg_temp.save('q1', jsonb_build_array(pg_temp.line(101, 40)), 50);
select results_eq($$select discount_amount, total, expected_margin from public.quotation_versions where id = (pg_temp.latest('q1')).id$$,
  $$values (51::bigint, 50::bigint, 10::bigint)$$, 'percent discount rounds half up once, margin follows');
select pg_temp.save('q1', jsonb_build_array(pg_temp.line(101, 40)), null, 1);
select is((pg_temp.latest('q1')).total, 100::bigint, 'fixed discount');
select throws_ok($$select pg_temp.save('q1', jsonb_build_array(pg_temp.line(101)), 10, 5)$$, '22023', null, 'percent and fixed together refused');
select throws_like($$select pg_temp.save('q1', jsonb_build_array(pg_temp.line(101)), null, 102)$$, 'discount_exceeds_subtotal%',
  'discount above the subtotal refused');
select throws_ok($$select pg_temp.save('q1', jsonb_build_array(pg_temp.line(101)), 100.5)$$, '23514', null, 'discount above 100 percent refused');
select throws_ok($$select pg_temp.save('q1', jsonb_build_array(pg_temp.line(101, 0, '{"quantity":"NaN"}')))$$, '0A000', null, 'NaN quantity refused');
select throws_ok($$select pg_temp.save('q1', jsonb_build_array(pg_temp.line(101, 0, '{"unit_price":1.5}')))$$, '22P02', null, 'fractional piasters refused');
select throws_ok($$select pg_temp.save('q1', jsonb_build_array(pg_temp.line(101, 0, '{"pricing_mode":"area","width_m":1}')))$$,
  '23502', null, 'area pricing needs both dimensions');

-- warnings need a written reason.
select pg_temp.save('q1', jsonb_build_array(pg_temp.line(10000, 9000)));
select is(public.quotation_warnings((pg_temp.latest('q1')).id), '{}'::text[], 'no rules, no warnings');
select public.set_division_rules('execution', 10000, null, 10);
select is(public.quotation_warnings((pg_temp.latest('q1')).id), '{}'::text[], 'exactly at the limits is not a breach');
select public.set_division_rules('execution', 10001, 1, 10.01);
select is(public.quotation_warnings((pg_temp.latest('q1')).id),
  array['total_below_minimum', 'margin_below_minimum', 'setup_charge_below_minimum'], 'each breached rule warns');
select throws_like($$select public.send_quotation(pg_temp.id('q1'))$$, 'warning_reason_required%', 'sending with warnings needs a reason');
select throws_like($$select public.send_quotation(pg_temp.id('q1'), '  ')$$, 'warning_reason_required%', 'a blank reason is not a reason');
select is(pg_temp.state('q1'), 'draft', 'and nothing was sent');

-- illegal moves before sending.
select throws_ok($$select public.accept_quotation(pg_temp.id('q1'), 'phone', 'Ali')$$, '55006', null, 'a draft cannot be accepted');
select throws_ok($$select public.reject_quotation(pg_temp.id('q1'), 'no')$$, '55006', null, 'a draft cannot be rejected');
select throws_ok($$select public.create_quotation_version(pg_temp.id('q1'))$$, '55006', null, 'a draft gets no second version');
select throws_ok($$select public.set_quotation_state(pg_temp.id('q1'), 'accepted')$$, '55006', null, 'acceptance cannot skip the approval');
select throws_ok($$select public.set_quotation_state(pg_temp.id('q1'), 'sent')$$, '55006', null, 'sending cannot skip the checks');

-- send freezes.
select public.set_quotation_state(pg_temp.id('q1'), 'internal_review');
select public.send_quotation(pg_temp.id('q1'), 'old client');
insert into ids select 'v1', (pg_temp.latest('q1')).id;
select is(pg_temp.state('q1'), 'sent', 'sent');
select results_eq($$select warning_reason, cardinality(warnings), frozen_by from public.quotation_versions where id = pg_temp.id('v1')$$,
  $$values ('old client'::text, 3, '00000000-0000-0000-0000-0000000000a1'::uuid)$$, 'the reason and the warnings are stored on the version');
select throws_ok($$select pg_temp.save('q1', jsonb_build_array(pg_temp.line(1)))$$, '55006', null, 'a sent version cannot be saved over');
select throws_ok($$update public.quotation_versions set title = 'x'$$, '42501', null, 'browser role cannot write versions');
select throws_ok($$insert into public.client_approvals (entity_type, entity_id, channel, contact_name, approved_at, logged_by)
  values ('quotation', gen_random_uuid(), 'phone', 'x', now(), '00000000-0000-0000-0000-0000000000a1')$$, '42501', null, 'browser role cannot forge approvals');
reset role;

select throws_ok($$update public.quotation_versions set title = 'x' where id = pg_temp.id('v1')$$, '55006', null, 'owner: sent version update blocked');
select throws_ok($$update public.quotation_versions set frozen_at = null where id = pg_temp.id('v1')$$, '55006', null, 'owner: unfreezing blocked');
select throws_ok($$delete from public.quotation_versions where id = pg_temp.id('v1')$$, '55006', null, 'owner: sent version delete blocked');
select throws_ok($$update public.quotation_lines set unit_price = 1 where version_id = pg_temp.id('v1')$$, '55006', null, 'owner: sent line update blocked');
select throws_ok($$delete from public.quotation_lines where version_id = pg_temp.id('v1')$$, '55006', null, 'owner: sent line delete blocked');
select throws_ok($$insert into public.quotation_lines (version_id, line_no, description, pricing_mode, quantity, unit_price, expected_cost)
  values (pg_temp.id('v1'), 9, 'x', 'unit', 1, 1, 0)$$, '55006', null, 'owner: adding a line to a sent version blocked');
select throws_ok($$truncate public.quotation_lines$$, '42501', null, 'owner: truncate lines blocked');
select throws_ok($$update public.quotations set division = 'design' where id = pg_temp.id('q1')$$, '55006', null, 'owner: header locked after sending');
select throws_ok($$update public.quotations set state = 'accepted', accepted_version_id = pg_temp.id('v1') where id = pg_temp.id('q1')$$,
  '23514', null, 'owner: acceptance without an approval record blocked');
select throws_ok($$update public.quotations set state = 'preparing' where id = pg_temp.id('q1')$$, '55006', null,
  'owner: back to preparing without a new version blocked');

-- a change makes a new version.
set local role authenticated;
create temp table v1_before as select to_jsonb(l) j from public.quotation_lines l where version_id = pg_temp.id('v1');
select public.request_revision(pg_temp.id('q1'), 'cheaper');
select throws_ok($$select public.accept_quotation(pg_temp.id('q1'), 'phone', 'Ali')$$, '55006', null, 'acceptance needs state sent');
select isnt(public.create_quotation_version(pg_temp.id('q1')), pg_temp.id('v1'), 'a new version is created');
select results_eq($$select version_no, total, frozen_at is null, warning_reason from public.quotation_versions where id = (pg_temp.latest('q1')).id$$,
  $$values (2, 10000::bigint, true, null::text)$$, 'the copy is version 2, editable, and needs its own reason');
select pg_temp.save('q1', jsonb_build_array(pg_temp.line(20000, 100), pg_temp.line(1, 1, '{"is_setup_charge":true}')));
select public.send_quotation(pg_temp.id('q1'));
select is((pg_temp.latest('q1')).total, 20001::bigint, 'version 2 has the new total');
select is((select total from public.quotation_versions where id = pg_temp.id('v1')), 10000::bigint, 'version 1 keeps its total');
select results_eq($$select to_jsonb(l) from public.quotation_lines l where version_id = pg_temp.id('v1')$$, 'select j from v1_before',
  'version 1 lines are untouched');

-- acceptance.
select throws_like($$select public.accept_quotation(pg_temp.id('q1'), 'phone', 'Ali', now() + interval '1 hour')$$, 'approved_at_future%', 'future approval refused');
select throws_ok($$select public.accept_quotation(pg_temp.id('q1'), 'phone', ' ')$$, '23514', null, 'contact name required');
select is(pg_temp.state('q1'), 'sent', 'a refused acceptance changes nothing');
insert into ids select 'a1', public.accept_quotation(pg_temp.id('q1'), 'whatsapp', 'Ali', now() - interval '1 hour', 'ok');
select is(pg_temp.state('q1'), 'accepted', 'accepted');
select results_eq($$select id, channel, contact_name, logged_by from public.client_approvals where entity_type = 'quotation' and entity_id = pg_temp.id('q1')$$,
  $$values (pg_temp.id('a1'), 'whatsapp'::text, 'Ali'::text, '00000000-0000-0000-0000-0000000000a1'::uuid)$$, 'exactly one approval record');
select is((select accepted_version_id from public.quotations where id = pg_temp.id('q1')), (pg_temp.latest('q1')).id, 'the accepted version is recorded');
select throws_ok($$select public.accept_quotation(pg_temp.id('q1'), 'phone', 'Ali')$$, '55006', null, 'second acceptance refused');
select throws_ok($$select public.reject_quotation(pg_temp.id('q1'), 'late')$$, '55006', null, 'an accepted quotation cannot be rejected');
select throws_ok($$select public.create_quotation_version(pg_temp.id('q1'))$$, '55006', null, 'an accepted quotation gets no new version');
select results_eq($$select to_state from public.quotation_status_history where quotation_id = pg_temp.id('q1') order by id$$,
  array['draft', 'internal_review', 'sent', 'revision_requested', 'preparing', 'sent', 'accepted'], 'history records every state');
reset role;
select throws_ok($$delete from public.client_approvals$$, '42501', null, 'owner: approvals cannot be deleted');
select throws_ok($$update public.client_approvals set contact_name = 'x'$$, '42501', null, 'owner: approvals cannot be changed');
select throws_ok($$delete from public.quotation_status_history$$, '42501', null, 'owner: history cannot be deleted');

-- empty quotation, terminal states, archived client.
set local role authenticated;
insert into ids select 'q2', public.create_quotation(pg_temp.id('c1'), 'design', 'Logo');
select throws_like($$select public.send_quotation(pg_temp.id('q2'))$$, 'no_lines%', 'an empty quotation cannot be sent');
select pg_temp.save('q2', jsonb_build_array(pg_temp.line(100, 1)));
select public.archive_client(pg_temp.id('c1'), 'closed down');
select throws_like($$select public.create_quotation(pg_temp.id('c1'), 'design', 'x')$$, 'client_archived%', 'an archived client gets no new quotation');
select lives_ok($$select public.send_quotation(pg_temp.id('q2'))$$, 'a running quotation of an archived client continues');
select throws_ok($$select public.reject_quotation(pg_temp.id('q2'), '')$$, '22023', null, 'rejection needs a reason');
select public.expire_quotation(pg_temp.id('q2'));
select throws_ok($$select public.accept_quotation(pg_temp.id('q2'), 'phone', 'Ali')$$, '55006', null, 'an expired quotation cannot be accepted');
select public.unarchive_client(pg_temp.id('c1'));

-- search.
select is((select count(*) from public.search_clients('شَركه احمد')), 1::bigint, 'Arabic variants match');
select is((select count(*) from public.search_clients('٠١٠١٢٣٤٥٦٧٨')), 1::bigint, 'local phone in Arabic digits matches the +20 number');
select is((select count(*) from public.search_clients('%')), 0::bigint, 'wildcards are literal');
select is((select count(*) from public.search_quotations('q-')), 2::bigint, 'quotation numbers match without case');

-- permissions.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is((select count(*) from public.clients), 0::bigint, 'a user who must change the password reads no clients');
select is((select count(*) from public.quotations_list), 0::bigint, 'and no quotations');
select throws_ok($$select public.create_client('x')$$, '42501', null, 'and creates none');
select throws_ok($$select * from public.search_clients()$$, '42501', null, 'and cannot search');
select throws_ok($$select public.accept_quotation(pg_temp.id('q2'), 'phone', 'x')$$, '42501', null, 'and cannot accept');
reset role;
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a1' and capability = 'settings.manage';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.set_division_rules('design', 1)$$, '42501', null, 'division rules need settings.manage');
reset role;

select * from finish();
rollback;
