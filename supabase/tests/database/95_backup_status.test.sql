begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'bk1@users.invalid'), ('00000000-0000-0000-0000-0000000000b2', 'bk2@users.invalid');
insert into public.profiles (id, username, display_name_ar, must_change_password) values
  ('00000000-0000-0000-0000-0000000000b1', 'bk_manager', 'مدير', false),
  ('00000000-0000-0000-0000-0000000000b2', 'bk_limited', 'محدود', false);
delete from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000b2' and capability = 'settings.manage';

-- The test may run on a database that already has runs: hide them inside this transaction.
alter table public.backup_runs disable trigger user;
delete from public.backup_runs;

-- ---------------------------------------------------------------- the browser cannot write or read the log
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$insert into public.backup_runs (started_at, ok) values (now(), false)$$, '42501', null, 'browser: no insert');
select throws_ok('select * from public.backup_runs', '42501', null, 'browser: no direct read');
select throws_ok($$select public.record_backup_run(now(), false)$$, '42501', null, 'browser: cannot record a run');
select throws_ok('select * from public.abandoned_uploads()', '42501', null, 'browser: cannot list abandoned uploads');
select throws_ok('select public.archive_abandoned_uploads()', '42501', null, 'browser: cannot clean uploads');
select results_eq('select finished_at, is_stale, last_run_ok from public.last_backup()',
  $$values (null::timestamptz, true, null::boolean)$$, 'no backup yet is a warning');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok('select * from public.last_backup()', '42501', null, 'last_backup needs settings.manage');
reset role;
set local role anon;
select throws_ok('select * from public.last_backup()', '42501', null, 'anon cannot read the last backup');
select throws_ok($$select public.record_backup_run(now(), false)$$, '42501', null, 'anon cannot record a run');
reset role;

-- ---------------------------------------------------------------- the service role records
set local role service_role;
select lives_ok($$select public.record_backup_run(now(), true, 10, repeat('a', 64))$$, 'service role records a run');
select throws_ok($$select public.record_backup_run(now(), true)$$, '23514', null, 'a successful run needs its size and hash');
select throws_ok($$insert into public.backup_runs (started_at, ok) values (now(), false)$$, '42501', null, 'service role: only the function');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select is_stale from public.last_backup()), false, 'a fresh backup is not a warning');
reset role;

-- A later failed run never hides the age of the last good one.
update public.backup_runs set finished_at = now() - interval '2 days 1 minute';
insert into public.backup_runs (started_at, ok, note) values (now(), false, 'disk full');
set local role authenticated;
select results_eq('select is_stale, last_run_ok, last_run_note from public.last_backup()',
  $$values (true, false, 'disk full')$$, 'older than 2 days is a warning, and the failed run is shown');
reset role;
update public.backup_runs set finished_at = now() - interval '1 day 23 hours' where ok;
set local role authenticated;
select is((select is_stale from public.last_backup()), false, 'under 2 days is not a warning');
reset role;

alter table public.backup_runs enable trigger user;
select throws_ok('delete from public.backup_runs', '42501', null, 'the log cannot be deleted');
select throws_ok('update public.backup_runs set ok = true', '42501', null, 'the log cannot be changed');

-- ---------------------------------------------------------------- abandoned uploads
insert into public.files (id, kind, storage_path, mime, size_bytes, uploaded_by, created_at)
select ('00000000-0000-0000-0000-0000000000' || x)::uuid, 'photo', 'bk-' || x, 'image/png', 10,
  '00000000-0000-0000-0000-0000000000b1', now() - age
from (values ('c1', interval '25 hours'), ('c2', interval '23 hours'), ('c3', interval '25 hours')) v (x, age);
update public.files set state = 'confirmed', sha256 = repeat('b', 64), confirmed_at = now() where storage_path = 'bk-c3';

set local role service_role;
select results_eq($$select storage_path, state, has_bytes from public.abandoned_uploads() where storage_path like 'bk-%'$$,
  $$values ('bk-c1', 'pending', false)$$, 'only the old unconfirmed upload is listed');
select ok(public.archive_abandoned_uploads() >= 1, 'cleanup archives it');
select is((select count(*) from public.abandoned_uploads() where storage_path like 'bk-%'), 0::bigint, 'nothing left to clean');
reset role;
select results_eq($$select storage_path, state, archive_reason from public.files where storage_path like 'bk-%' order by 1$$,
  $$values ('bk-c1', 'archived', 'abandoned_upload'), ('bk-c2', 'pending', null), ('bk-c3', 'confirmed', null)$$,
  'a recent upload and a confirmed file are untouched');

select * from finish();
rollback;
