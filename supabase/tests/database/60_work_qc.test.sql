begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- a1 executes, a2 supervises, a3 reviews, a4 reviews too, a5 lacks qc.review.
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000a' || n)::uuid, 'qc_user' || n || '@users.invalid' from generate_series(1, 5) n;
insert into public.profiles (id, username, display_name_ar, must_change_password)
select ('00000000-0000-0000-0000-0000000000a' || n)::uuid, 'qc_user' || n, 'مستخدم', false from generate_series(1, 5) n;
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a5' and capability = 'qc.review';

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select id from ids where k = p_k $$;
create function pg_temp.u(p_n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000a' || p_n)::uuid $$;
create function pg_temp.act(p_n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p_n), 'role', 'authenticated')::text, true) $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Africa/Cairo')::date $$;
create function pg_temp.state(p_k text) returns text language sql as $$ select state from public.work_items where id = pg_temp.id(p_k) $$;
create function pg_temp.spec(p_material text default 'vinyl') returns jsonb language sql as $$
  select jsonb_build_object('dimensions', '3x2 m', 'material', p_material, 'finishing', 'matt', 'sides', '1', 'colours', '4') $$;
create function pg_temp.confirm(p_k text) returns void language sql as $$
  select public.confirm_preflight(id, updated_at) from public.work_items where id = pg_temp.id(p_k) $$;
create function pg_temp.cycles(p_k text) returns text language sql as $$
  select string_agg(cycle_no || ':' || state || coalesce(':' || void_reason, ''), ' ' order by cycle_no) from public.qc_cycles
  where work_item_id = pg_temp.id(p_k) $$;
create function pg_temp.cycle(p_k text) returns uuid language sql as $$
  select id from public.qc_cycles where work_item_id = pg_temp.id(p_k) order by cycle_no desc limit 1 $$;
-- What the Edge Function does: a pending row, then the hash of the bytes. Same p_bytes means the same image.
create function pg_temp.file(p_k text, p_bytes text, p_kind text default 'photo', p_confirm boolean default true) returns void
language plpgsql security definer as $$
declare v_id uuid;
begin
  insert into public.files (kind, storage_path, mime, size_bytes, uploaded_by)
  values (p_kind, gen_random_uuid(), 'image/jpeg', 1000, pg_temp.u(1)) returning id into v_id;
  insert into ids values (p_k, v_id);
  if p_confirm then perform pg_temp.arrive(p_k, p_bytes); end if;
end $$;
create function pg_temp.arrive(p_k text, p_bytes text) returns void language sql security definer as $$
  update public.files set state = 'confirmed', confirmed_at = now(), sha256 = encode(extensions.digest(p_bytes, 'sha256'), 'hex')
  where id = pg_temp.id(p_k) $$;
-- p_n new photos on an item.
create function pg_temp.photos(p_k text, p_prefix text, p_n int) returns void language plpgsql as $$
begin
  for i in 1..p_n loop
    perform pg_temp.file(p_prefix || i, p_prefix || i);
    perform public.add_qc_photo(pg_temp.id(p_k), pg_temp.id(p_prefix || i));
  end loop;
end $$;
-- An item in progress, confirmed without artwork.
create function pg_temp.started(p_k text, p_kind text, p_assignee int default 1, p_supervisor int default 2) returns void language plpgsql as $$
begin
  insert into ids values (p_k, public.create_work_item(p_kind, p_k, pg_temp.id('p1'), pg_temp.id('d1'),
    p_assignee_id => pg_temp.u(p_assignee), p_supervisor_id => pg_temp.u(p_supervisor), p_spec => pg_temp.spec()));
  perform public.set_work_item_state(pg_temp.id(p_k), 'ready');
  perform public.set_work_item_spec(pg_temp.id(p_k), pg_temp.spec(), 10, null, 'standard text');
  perform pg_temp.confirm(p_k);
  perform public.set_work_item_state(pg_temp.id(p_k), 'in_progress');
end $$;
-- Photos, submission and approval by a3.
create function pg_temp.approved(p_k text, p_prefix text, p_n int) returns void language plpgsql as $$
begin
  perform pg_temp.photos(p_k, p_prefix, p_n);
  perform public.submit_for_review(pg_temp.id(p_k), pg_temp.u(3));
  perform pg_temp.act(3);
  perform public.review_qc(pg_temp.cycle(p_k), 'approve');
  perform pg_temp.act(1);
end $$;

set local role authenticated;
select pg_temp.act(1);
insert into ids select 'c1', public.create_client('Client one');
insert into ids select 'q1', public.create_quotation(pg_temp.id('c1'), 'execution', 'Sign');
select public.save_quotation_draft(id, client_id, division, 'Sign', request_date,
  '[{"description":"sign","pricing_mode":"unit","quantity":10,"unit_price":1000,"expected_cost":1}]', updated_at)
from public.quotations where id = pg_temp.id('q1');
select public.send_quotation(pg_temp.id('q1'));
select public.accept_quotation(pg_temp.id('q1'), 'phone', 'Ali');
insert into ids select 'p1', public.convert_quotation_to_project(pg_temp.id('q1'));
insert into ids select 'd1', id from public.project_deliverables where project_id = pg_temp.id('p1');

-- ---------------------------------------------------------------- design and client answers
insert into ids select 'design', public.create_work_item('design', 'Artwork', pg_temp.id('p1'));
select public.set_work_item_state(pg_temp.id('design'), 'ready');
insert into ids select 'v1', public.add_design_version(pg_temp.id('design'), 'https://drive.example/v1.ai');
select throws_like($$select public.record_design_answer(pg_temp.id('v1'), 'approved', 'phone', 'Ali')$$, 'design_not_sent%', 'no answer before sending');
select public.record_design_sent(pg_temp.id('v1'));
select is(pg_temp.state('design'), 'pending_review', 'a sent design waits for the client');
select throws_like($$select public.record_design_answer(pg_temp.id('v1'), 'changes_requested')$$, 'reason_required%', 'requested changes are written down');
select public.record_design_answer(pg_temp.id('v1'), 'changes_requested', p_note => 'bigger logo');
select is(pg_temp.state('design'), 'rework', 'requested changes mean rework');
select throws_like($$select public.record_design_answer(pg_temp.id('v1'), 'approved', 'phone', 'Ali')$$, 'design_version_locked%', 'one answer per version');
insert into ids select 'v2', public.add_design_version(pg_temp.id('design'), 'https://drive.example/v2.ai');
select throws_like($$select public.set_work_item_state(pg_temp.id('design'), 'approved')$$, 'illegal_transition%', 'nobody approves a design by hand');

-- ---------------------------------------------------------------- pre-flight lock
insert into ids select 'exec', public.create_work_item('execution', 'Install', pg_temp.id('p1'), pg_temp.id('d1'),
  p_assignee_id => pg_temp.u(1), p_supervisor_id => pg_temp.u(2), p_spec => '{"dimensions":"3x2 m"}');
select is((select quantity from public.work_items where id = pg_temp.id('exec')), 10::numeric, 'the quantity comes from the deliverable');
select public.set_work_item_state(pg_temp.id('exec'), 'ready');
select throws_like($$select public.set_work_item_state(pg_temp.id('exec'), 'in_progress')$$, 'preflight_required%', 'no start without the pre-flight confirmation');
select throws_like($$select pg_temp.confirm('exec')$$, 'spec_incomplete: material,finishing,sides,colours', 'every field is confirmed');
select public.set_work_item_spec(pg_temp.id('exec'), pg_temp.spec(), 10);
select throws_like($$select pg_temp.confirm('exec')$$, 'artwork_not_approved%', 'artwork or a reason is needed');
select public.set_work_item_spec(pg_temp.id('exec'), pg_temp.spec(), 10, pg_temp.id('v2'));
select throws_like($$select pg_temp.confirm('exec')$$, 'artwork_not_approved%', 'an unanswered version is not enough');
select public.record_design_sent(pg_temp.id('v2'));
select pg_temp.file('proof', 'proof', 'proof');
select isnt(public.record_design_answer(pg_temp.id('v2'), 'approved', 'whatsapp', 'Ali', p_proof_file_id => pg_temp.id('proof')), null, 'the approval is recorded');
select is((select proof_file_id from public.client_approvals where entity_id = pg_temp.id('v2')), pg_temp.id('proof'), 'with its proof');
select is(pg_temp.state('design'), 'approved', 'client approval approves the design');
select throws_like($$select public.confirm_preflight(pg_temp.id('exec'), now() - interval '1 microsecond')$$, 'stale_work_item%', 'a changed item is read again first');
select pg_temp.confirm('exec');
select public.set_work_item_state(pg_temp.id('exec'), 'in_progress');
select is((select confirmed_spec ->> 'artwork_version_id' from public.work_items where id = pg_temp.id('exec'))::uuid, pg_temp.id('v2'),
  'the confirmed specification is a snapshot with its artwork');
select throws_like($$select public.set_work_item_state(pg_temp.id('exec'), 'on_hold')$$, 'reason_required%', 'a hold needs a reason');
select throws_ok($$select public.set_work_item_state(pg_temp.id('exec'), 'on_hold', 'weather')$$, '23514', null, 'from the fixed list');
select public.set_work_item_state(pg_temp.id('exec'), 'on_hold', 'materials');
select public.set_work_item_state(pg_temp.id('exec'), 'in_progress');
select throws_like($$select public.set_work_item_state(pg_temp.id('exec'), 'approved')$$, 'illegal_transition%', 'nobody approves work by hand');

-- ---------------------------------------------------------------- photos
select pg_temp.photos('exec', 'a', 4);
select throws_like($$select public.submit_for_review(pg_temp.id('exec'), pg_temp.u(3))$$, 'not_enough_photos: 4 of 5', 'execution with 4 photos is refused');
select pg_temp.file('copy', 'a1');
select throws_like($$select public.add_qc_photo(pg_temp.id('exec'), pg_temp.id('copy'))$$, 'duplicate_photo%', 'the same image does not count twice');
select throws_like($$select public.add_qc_photo(pg_temp.id('exec'), pg_temp.id('proof'))$$, 'file_not_ready%', 'only a photo counts');
-- A photo that is still uploading blocks the submission. The same image is caught when it arrives.
select pg_temp.file('late', 'a1', 'photo', false);
insert into ids select 'late_photo', public.add_qc_photo(pg_temp.id('exec'), pg_temp.id('late'));
select throws_like($$select public.submit_for_review(pg_temp.id('exec'), pg_temp.u(3))$$, 'photos_not_confirmed%', 'an unconfirmed photo blocks the submission');
select pg_temp.arrive('late', 'a1');
select throws_like($$select public.submit_for_review(pg_temp.id('exec'), pg_temp.u(3))$$, 'duplicate_photo%', 'a late duplicate is refused at submission');
select public.remove_qc_photo(pg_temp.id('late_photo'));
select pg_temp.file('a5', 'a5');
select public.add_qc_photo(pg_temp.id('exec'), pg_temp.id('a5'), 'full view');

-- ---------------------------------------------------------------- reviewers
select throws_like($$select public.submit_for_review(pg_temp.id('exec'))$$, 'reviewer_required%', 'a reviewer is needed');
select throws_like($$select public.submit_for_review(pg_temp.id('exec'), pg_temp.u(1))$$, 'reviewer_conflict%', 'not the assignee');
select throws_like($$select public.submit_for_review(pg_temp.id('exec'), pg_temp.u(2))$$, 'reviewer_conflict%', 'not the supervisor');
select throws_like($$select public.submit_for_review(pg_temp.id('exec'), pg_temp.u(5))$$, 'reviewer_not_allowed%', 'not a user without qc.review');
select pg_temp.act(4);
select throws_like($$select public.submit_for_review(pg_temp.id('exec'), pg_temp.u(4))$$, 'reviewer_conflict%', 'not the submitter');
select lives_ok($$select public.submit_for_review(pg_temp.id('exec'), pg_temp.u(3))$$, 'execution with 5 photos is accepted');
select throws_like($$select public.assign_reviewer(pg_temp.id('exec'), pg_temp.u(4))$$, 'reviewer_conflict%', 'the submitter cannot become the reviewer later');
select throws_like($$select public.update_work_item(pg_temp.id('exec'), 'Install', pg_temp.id('d1'), p_assignee_id => pg_temp.u(3))$$,
  'reviewer_conflict%', 'the reviewer cannot become the assignee');
select throws_like($$select public.set_work_item_spec(pg_temp.id('exec'), pg_temp.spec('steel'), 10, pg_temp.id('v2'))$$, 'under_review%', 'no change under review');
select throws_like($$select public.remove_qc_photo(id) from public.qc_photos where file_id = pg_temp.id('a5')$$, 'photos_locked%', 'the submitted set is fixed');
select throws_like($$select public.review_qc(pg_temp.cycle('exec'), 'approve')$$, 'not_assigned_reviewer%', 'only the assigned reviewer decides');
select pg_temp.act(5);
select throws_like($$select public.review_qc(pg_temp.cycle('exec'), 'approve')$$, 'permission denied: qc.review', 'reviewing needs the capability');

-- ---------------------------------------------------------------- rejection
select pg_temp.act(3);
select results_eq($$select my_task, title from public.my_work_today$$, $$values ('review'::text, 'Install'::text)$$, 'the reviewer sees the waiting review');
select throws_like($$select public.review_qc(pg_temp.cycle('exec'), 'reject', ' ')$$, 'reason_required%', 'a rejection needs a reason');
insert into ids select 'cycle1', pg_temp.cycle('exec');
select public.review_qc(pg_temp.id('cycle1'), 'reject', 'edges not finished');
select is(pg_temp.state('exec'), 'rework', 'a rejection means rework');
select is(pg_temp.cycles('exec'), '1:rejected 2:open', 'and opens a new cycle');
select is((select count(*) from public.qc_photos where cycle_id = pg_temp.cycle('exec')), 0::bigint, 'which starts empty');
select is((select count(*) from public.qc_photos where cycle_id = pg_temp.id('cycle1')), 5::bigint, 'the old cycle keeps its photos');
select throws_like($$select public.review_qc(pg_temp.id('cycle1'), 'approve')$$, 'illegal_transition%', 'an old cycle is decided once');
select pg_temp.act(1);
select throws_like($$select public.submit_for_review(pg_temp.id('exec'))$$, 'not_enough_photos: 0 of 5', 'the old photos do not count');
select throws_like($$select public.add_qc_photo(pg_temp.id('exec'), pg_temp.id('a1'))$$, 'photo_already_rejected%', 'new photos are needed');

-- ---------------------------------------------------------------- approval and voiding
select pg_temp.approved('exec', 'b', 5);
select is(pg_temp.state('exec'), 'approved', 'the second cycle is approved');
select public.update_work_item(pg_temp.id('exec'), 'Install', pg_temp.id('d1'), p_notes => 'call before arrival',
  p_assignee_id => pg_temp.u(1), p_supervisor_id => pg_temp.u(2));
select public.set_work_item_spec(pg_temp.id('exec'), pg_temp.spec(), 10, pg_temp.id('v2'));
select is(pg_temp.state('exec'), 'approved', 'notes and an unchanged specification keep the approval');

select public.set_work_item_spec(pg_temp.id('exec'), pg_temp.spec('steel'), 10, pg_temp.id('v2'));
select is(pg_temp.state('exec') || ' ' || pg_temp.cycles('exec'), 'rework 1:rejected 2:voided:spec_changed 3:open', 'a changed specification voids the approval');
select pg_temp.photos('exec', 'c_', 5);
select throws_like($$select public.submit_for_review(pg_temp.id('exec'))$$, 'preflight_required%', 'the new specification is confirmed again');
select pg_temp.confirm('exec');
select public.submit_for_review(pg_temp.id('exec'));
select pg_temp.act(3);
select public.review_qc(pg_temp.cycle('exec'), 'approve');
select pg_temp.act(1);
select is((select spec_snapshot ->> 'material' from public.qc_cycles where id = pg_temp.cycle('exec')), 'steel', 'the approval belongs to its snapshot');

select public.set_work_item_spec(pg_temp.id('exec'), pg_temp.spec('steel'), 11, pg_temp.id('v2'));
select is(pg_temp.cycles('exec'), '1:rejected 2:voided:spec_changed 3:voided:quantity_changed 4:open', 'a changed quantity voids it');
select pg_temp.confirm('exec');
select pg_temp.approved('exec', 'd_', 5);
select public.set_work_item_spec(pg_temp.id('exec'), pg_temp.spec('steel'), 11, null, 'client sent the text');
select ok(pg_temp.cycles('exec') like '%4:voided:artwork_changed 5:open', 'changed artwork voids it');
select pg_temp.confirm('exec');
select pg_temp.approved('exec', 'e', 5);
select pg_temp.file('e6', 'e6');
select public.add_qc_photo(pg_temp.id('exec'), pg_temp.id('e6'));
select ok(pg_temp.cycles('exec') like '%5:voided:photos_changed 6:open', 'an added photo voids it');
select is((select count(*) from public.qc_photos where cycle_id = pg_temp.cycle('exec')), 1::bigint, 'and starts the next cycle');
select pg_temp.approved('exec', 'f', 5);
select public.remove_qc_photo(id) from public.qc_photos where file_id = pg_temp.id('f1');
select ok(pg_temp.cycles('exec') like '%6:voided:photos_changed 7:open', 'a removed photo voids it');
select is((select count(*) from public.qc_photos where file_id = pg_temp.id('f1')), 1::bigint, 'and stays in the old cycle');
select pg_temp.approved('exec', 'g', 5);

-- ---------------------------------------------------------------- printing, contractor, reuse
select pg_temp.started('print', 'printing');
select public.record_printing_quantities(pg_temp.id('print'), 100, 90, 5);
select throws_ok($$select public.record_printing_quantities(pg_temp.id('print'), 100, 4, 5)$$, '23514', null, 'rejects are part of what was received');
select is(pg_temp.state('print'), 'in_progress', 'receiving is not passing quality');
select pg_temp.photos('print', 'h', 1);
select throws_like($$select public.submit_for_review(pg_temp.id('print'), pg_temp.u(3))$$, 'not_enough_photos: 1 of 2', 'printing with 1 photo is refused');
select public.add_qc_photo(pg_temp.id('print'), pg_temp.id('g1'));
select public.submit_for_review(pg_temp.id('print'), pg_temp.u(3));
select is(pg_temp.state('print'), 'pending_review', 'printing with 2 photos is accepted');
select results_eq($$select reused_from_work_item_id from public.qc_photos_list where cycle_id = pg_temp.cycle('print') and is_reused_from_other_item$$,
  $$select pg_temp.id('exec')$$, 'reuse from another work item is flagged, not refused');
select is((select count(*) from public.qc_photos_list where cycle_id = pg_temp.cycle('exec') and is_reused_from_other_item), 0::bigint,
  'the first use is not flagged');

reset role;
select is(private.deliverable_qc_blocked(pg_temp.id('d1')), true, 'one item waiting for review blocks the deliverable');
set local role authenticated;
select pg_temp.act(3);
select public.review_qc(pg_temp.cycle('print'), 'approve');
select pg_temp.act(1);
reset role;
select is(private.deliverable_qc_blocked(pg_temp.id('d1')), false, 'all approved: not blocked');

-- Guards hold for the table owner too.
select throws_like($$update public.work_items set state = 'delivered' where id = pg_temp.id('print')$$, 'illegal_transition%', 'delivered only by a delivery');
select throws_like($$update public.qc_cycles set reason = 'x' where id = pg_temp.id('cycle1')$$, 'qc_cycle_locked%', 'an old cycle cannot be rewritten');
select throws_ok($$delete from public.qc_cycles$$, '42501', null, 'or deleted');
select throws_like($$delete from public.qc_photos$$, 'photos_locked%', 'nor its photos');
select throws_like($$update public.files set state = 'archived', archived_at = now(), archive_reason = 'x' where id = pg_temp.id('g1')$$, 'file_in_use%',
  'a photo of a review cannot be archived');

-- Delivery and its reversal move the work items.
update public.project_deliverables set delivered_quantity = 4 where id = pg_temp.id('d1');
select is(pg_temp.state('exec'), 'approved', 'a partial delivery leaves the work approved');
update public.project_deliverables set delivered_quantity = 10 where id = pg_temp.id('d1');
select is(pg_temp.state('exec') || pg_temp.state('print'), 'delivereddelivered', 'full delivery marks the work delivered');
select is(private.deliverable_qc_blocked(pg_temp.id('d1')), false, 'delivered work does not block');
set local role authenticated;
select throws_like($$select public.set_work_item_spec(pg_temp.id('exec'), pg_temp.spec(), 1, null, 'x')$$, 'work_item_locked%', 'delivered work is closed');
select public.set_work_item_state(pg_temp.id('print'), 'done');
reset role;
update public.project_deliverables set delivered_quantity = 4 where id = pg_temp.id('d1');
select is(pg_temp.state('exec') || pg_temp.state('print'), 'approvedapproved', 'a reversed delivery opens it again');
set local role authenticated;

-- With a contractor the supervisor is the executor, and has to be named.
reset role;
insert into ids values ('k1', gen_random_uuid());
insert into public.contractors (id, contractor_number, name) values (pg_temp.id('k1'), 'QC-1', 'Crew');
set local role authenticated;
select pg_temp.started('crew', 'printing');
select public.update_work_item(pg_temp.id('crew'), 'Crew', pg_temp.id('d1'), p_contractor_id => pg_temp.id('k1'));
select pg_temp.photos('crew', 'i', 2);
select throws_like($$select public.submit_for_review(pg_temp.id('crew'), pg_temp.u(3))$$, 'supervisor_required%', 'a contractor needs a supervisor');
select public.update_work_item(pg_temp.id('crew'), 'Crew', pg_temp.id('d1'), p_supervisor_id => pg_temp.u(2), p_contractor_id => pg_temp.id('k1'));
select throws_like($$select public.submit_for_review(pg_temp.id('crew'), pg_temp.u(2))$$, 'reviewer_conflict%', 'who cannot review the work');
select pg_temp.act(2);
select is((select count(*) from public.my_work_today where id = pg_temp.id('crew')), 1::bigint, 'and sees it as own work');
select pg_temp.act(1);
select throws_like($$select public.update_work_item(pg_temp.id('exec'), 'Install', null, p_assignee_id => pg_temp.u(1))$$, 'work_item_locked%',
  'started work cannot leave its deliverable');
select public.set_work_item_state(pg_temp.id('crew'), 'cancelled', p_note => 'not needed');
select throws_like($$select public.set_work_item_state(pg_temp.id('exec'), 'cancelled')$$, 'reason_required%', 'cancelling needs a reason');

-- ---------------------------------------------------------------- templates, checklist, today
insert into ids select 't1', public.create_job_template('Shop', '[
  {"kind":"execution","title":"Install","photo_labels":["full view","detail"],
   "cost_lines":[{"description":"frame","quantity":2,"unit_price":500,"price_date":"2026-12-01"}]},
  {"kind":"general","title":"Call"}]');
select is(cardinality(public.apply_job_template(pg_temp.id('p1'), pg_temp.id('t1'), pg_temp.id('d1'))), 2, 'a template creates its items');
select results_eq($$select kind, state, photo_labels, quantity, expected_cost_lines -> 0 ->> 'price_date' from public.work_items
    where project_id = pg_temp.id('p1') and title in ('Install', 'Call') and id <> pg_temp.id('exec') order by kind$$,
  $$values ('execution'::text, 'draft'::text, array['full view', 'detail'], 10::numeric, '2026-12-01'::text), ('general', 'ready', '{}', null, null)$$,
  'with labels and dated prices');
select public.archive_job_template(pg_temp.id('t1'));
select throws_like($$select public.apply_job_template(pg_temp.id('p1'), pg_temp.id('t1'))$$, 'template_archived%', 'not an archived one');

insert into ids select 'site', public.create_work_item('execution', 'Site', pg_temp.id('p1'), p_assignee_id => pg_temp.u(5), p_due_date => pg_temp.today());
insert into ids select 'todo', public.create_work_item('general', 'Late', p_assignee_id => pg_temp.u(5), p_due_date => pg_temp.today() - 1);
select public.set_work_item_state(pg_temp.id('site'), 'ready');
select public.set_site_checklist(pg_temp.id('site'), jsonb_build_object('permits', jsonb_build_object('value', 'no 7', 'expires_on', pg_temp.today() - 1),
  'access_contact', '{"value":"Ali"}'::jsonb, 'equipment', '{"not_needed":true}'::jsonb));
select throws_like($$select public.set_site_checklist(pg_temp.id('site'), '{"weather":{}}')$$, 'checklist_invalid%', 'fixed checklist items');
select pg_temp.act(5);
select results_eq($$select title, is_overdue, site_warnings from public.my_work_today$$,
  $$values ('Late'::text, true, '{}'::text[]), ('Site', false, array['permits_expired', 'allowed_hours_missing'])$$, 'my work: overdue first, with site warnings');

-- ---------------------------------------------------------------- files
select throws_ok($$insert into public.files (kind, storage_path, mime, size_bytes) values ('photo', 'x', 'image/jpeg', 1)$$, '42501', null, 'the browser never writes files');
select throws_ok($$update public.qc_cycles set state = 'approved'$$, '42501', null, 'or review cycles');
reset role;
select throws_like($$insert into public.files (kind, storage_path, mime, size_bytes) values ('document', 'x', 'text/html', 1)$$, 'file_type_not_allowed%', 'type allow-list');
select throws_like($$insert into public.files (kind, storage_path, mime, size_bytes) values ('photo', 'x', 'image/png', 10485761)$$, 'file_too_large%', 'size limit');
select throws_ok($$update public.app_settings set value = '["image/svg+xml"]' where key = 'files.allowed_types'$$, '23514', null, 'only recognised types can be allowed');
update public.app_settings set value = to_jsonb((select used_bytes * 10 / 9 + 1000 from public.files_usage)) where key = 'files.limit_bytes';
select is((select level from public.files_usage), 'warning', 'the warning starts at 70 percent');
select lives_ok($$insert into public.files (kind, storage_path, mime, size_bytes) values ('photo', 'x1', 'image/png', 800)$$, 'below 90 percent');
select throws_like($$insert into public.files (kind, storage_path, mime, size_bytes) values ('photo', 'x2', 'image/png', 800)$$, 'storage_full%', 'uploads stop at 90 percent');

select * from finish();
rollback;
