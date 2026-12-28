-- Overnight part 7: backup log, "last backup" for Settings, abandoned uploads. Contract: docs/contracts/backup.md

-- ================================================================ backup log
-- One row per run of scripts/backup.mjs. Closed to every API role: written and read only through the functions below.
create table public.backup_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  ok boolean not null,
  size_bytes bigint check (size_bytes > 0),
  manifest_sha256 text check (manifest_sha256 ~ '^[0-9a-f]{64}$'),
  note text check (length(note) <= 500),
  constraint backup_runs_ok_proof check (not ok or (size_bytes is not null and manifest_sha256 is not null))
);
create index backup_runs_finished_idx on public.backup_runs (finished_at desc);
alter table public.backup_runs enable row level security;
revoke all on public.backup_runs from public, anon, authenticated, service_role;
create trigger backup_runs_no_change before update or delete on public.backup_runs
  for each row execute function private.forbid_mutation();
create trigger backup_runs_no_truncate before truncate on public.backup_runs
  for each statement execute function private.forbid_mutation();

-- finished_at is the database clock, so a wrong clock on the backup machine cannot hide an old backup.
create function public.record_backup_run(p_started_at timestamptz, p_ok boolean, p_size_bytes bigint default null,
  p_manifest_sha256 text default null, p_note text default null) returns uuid
language sql security definer set search_path = '' as $$
  insert into public.backup_runs (started_at, ok, size_bytes, manifest_sha256, note)
  values (least(p_started_at, now()), p_ok, p_size_bytes, p_manifest_sha256, left(p_note, 500))
  returning id;
$$;

-- Always one row. is_stale: no successful backup in the last 2 days, or none at all.
create function public.last_backup() returns table (finished_at timestamptz, size_bytes bigint, is_stale boolean,
  last_run_ok boolean, last_run_at timestamptz, last_run_note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_capability('settings.manage');
  return query
    select g.finished_at, g.size_bytes, coalesce(g.finished_at < now() - interval '2 days', true), r.ok, r.finished_at, r.note
    from (select 1) one
    left join lateral (select b.* from public.backup_runs b where b.ok order by b.finished_at desc limit 1) g on true
    left join lateral (select b.* from public.backup_runs b order by b.finished_at desc limit 1) r on true;
end $$;

-- ================================================================ abandoned uploads
-- Never confirmed and older than one day. Archived rows stay listed while their bytes are still in the bucket,
-- so a cleanup that stopped half way is finished by the next one.
create function public.abandoned_uploads()
returns table (file_id uuid, storage_path text, state text, created_at timestamptz, has_bytes boolean)
language sql stable security definer set search_path = '' as $$
  select f.id, f.storage_path, f.state, f.created_at, o.id is not null
  from public.files f
  left join storage.objects o on o.bucket_id = 'files' and o.name = f.storage_path
  where f.confirmed_at is null and f.created_at < now() - interval '1 day' and (f.state = 'pending' or o.id is not null)
  order by f.created_at;
$$;

-- Archives the pending ones and returns how many. The script removes the bytes afterwards, through the storage API.
create function public.archive_abandoned_uploads() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  update public.files f set state = 'archived', archived_at = now(), archive_reason = 'abandoned_upload'
    where f.state = 'pending' and f.confirmed_at is null and f.created_at < now() - interval '1 day'
      and not private.file_in_use(f.id);
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ================================================================ access
-- The three maintenance functions belong to the scripts (service role) only. The grant is the caller check.
revoke execute on function public.record_backup_run(timestamptz, boolean, bigint, text, text), public.last_backup(),
  public.abandoned_uploads(), public.archive_abandoned_uploads() from public, anon, authenticated;
grant execute on function public.record_backup_run(timestamptz, boolean, bigint, text, text),
  public.abandoned_uploads(), public.archive_abandoned_uploads() to service_role;
revoke execute on function public.last_backup() from service_role;
grant execute on function public.last_backup() to authenticated;
