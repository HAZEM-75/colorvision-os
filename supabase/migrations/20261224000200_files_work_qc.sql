-- Batch B: files, work items, design versions, quality control. Contract: docs/contracts/work-qc.md
-- Lock order: project, deliverable, work item, QC cycle, file. Every RPC here locks the project first, so a delivery
-- that holds the project lock cannot race with an approval being voided.

-- ================================================================ settings
-- files.limit_bytes: 1 GB, the storage of the Supabase free plan. files.max_upload_bytes: 10 MB for one file.
alter table public.app_settings drop constraint app_settings_value_valid,
  add constraint app_settings_value_valid check (
    case
      when key in ('qc.photos.execution', 'qc.photos.printing') then
        case when jsonb_typeof(value) = 'number'
          then value::numeric between 1 and 100 and value::numeric % 1 = 0 else false end
      when key = 'company.retention_percent' then
        case when jsonb_typeof(value) = 'number' then value::numeric between 0 and 100 else false end
      when key in ('tax.vat_enabled', 'tax.withholding_enabled') then jsonb_typeof(value) = 'boolean'
      when key = 'files.limit_bytes' then
        case when jsonb_typeof(value) = 'number'
          then value::numeric between 1 and 1000000000000000 and value::numeric % 1 = 0 else false end
      -- 50 MB is the largest object of the free plan and the size limit of the bucket.
      when key = 'files.max_upload_bytes' then
        case when jsonb_typeof(value) = 'number'
          then value::numeric between 1 and 52428800 and value::numeric % 1 = 0 else false end
      -- The Edge Function can recognise the content of these four only.
      when key = 'files.allowed_types' then
        case when jsonb_typeof(value) = 'array' then jsonb_array_length(value) > 0
          and value <@ '["image/jpeg", "image/png", "image/webp", "application/pdf"]' else false end
      else false
    end);
insert into public.app_settings (key, value) values
  ('files.limit_bytes', '1073741824'), ('files.max_upload_bytes', '10485760'),
  ('files.allowed_types', '["image/jpeg", "image/png", "image/webp", "application/pdf"]');

-- ================================================================ files
-- Written only by the Edge Function "files" (direct connection). The browser reads rows, never bytes.
create table public.files (
  id uuid primary key default gen_random_uuid(),
  kind text not null constraint files_kind check (kind in ('photo', 'thumbnail', 'proof', 'preview', 'logo', 'document')),
  parent_file_id uuid references public.files (id) on delete restrict,
  name text,
  storage_path text not null unique,
  mime text not null,
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text check (sha256 ~ '^[0-9a-f]{64}$'), -- of the stored bytes, computed on the server
  state text not null default 'pending' check (state in ('pending', 'confirmed', 'archived')),
  uploaded_by uuid not null references public.profiles (id) on delete restrict default auth.uid(),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  archived_at timestamptz,
  archive_reason text,
  constraint files_thumbnail_parent check ((kind = 'thumbnail') = (parent_file_id is not null)),
  constraint files_image_kinds check (kind not in ('photo', 'thumbnail', 'logo') or mime like 'image/%'),
  constraint files_confirmed check ((sha256 is null) = (confirmed_at is null) and (state <> 'confirmed' or sha256 is not null)),
  constraint files_archived check ((state = 'archived') = (archived_at is not null and btrim(coalesce(archive_reason, '')) <> ''))
);
create index files_parent_idx on public.files (parent_file_id);
create index files_sha256_idx on public.files (sha256);

-- An archived confirmed file keeps its bytes. An upload that was never confirmed is counted for one day.
-- shortcut: bytes of an abandoned upload stay uncounted after a day, add a cleanup job when the bucket and this view differ.
create view public.files_usage with (security_invoker = true) as
select u.used_bytes, u.limit_bytes, round(u.used_bytes * 100.0 / u.limit_bytes, 1) as used_percent,
  case when u.used_bytes >= u.limit_bytes * 0.9 then 'stopped' when u.used_bytes >= u.limit_bytes * 0.7 then 'warning' else 'ok' end as level
from (
  select coalesce((select sum(f.size_bytes) from public.files f
      where f.confirmed_at is not null or (f.state = 'pending' and f.created_at > now() - interval '1 day')), 0)::bigint as used_bytes,
    s.value::bigint as limit_bytes
  from public.app_settings s where s.key = 'files.limit_bytes'
) u;

-- Follows every foreign key to public.files, so tables of later migrations are covered without a change here.
create function private.file_in_use(p_file_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ref record;
  v_used boolean;
begin
  for v_ref in
    select c.conrelid::regclass as tbl, a.attname from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.files'::regclass and c.conrelid <> 'public.files'::regclass
  loop
    execute format('select exists (select 1 from %s where %I = $1)', v_ref.tbl, v_ref.attname) into v_used using p_file_id;
    if v_used then return true; end if;
  end loop;
  return false;
end $$;

create function private.guard_file() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_usage public.files_usage;
begin
  if tg_op = 'INSERT' then
    if new.state <> 'pending' then raise exception 'file_locked: a file starts as pending' using errcode = '55006'; end if;
    if not exists (select 1 from public.app_settings where key = 'files.allowed_types' and value ? new.mime) then
      raise exception 'file_type_not_allowed: %', new.mime using errcode = '22023';
    end if;
    if new.size_bytes > (select value::bigint from public.app_settings where key = 'files.max_upload_bytes') then
      raise exception 'file_too_large: % bytes', new.size_bytes using errcode = '22023';
    end if;
    if new.parent_file_id is not null and not exists (
      select 1 from public.files where id = new.parent_file_id and kind <> 'thumbnail' and state <> 'archived') then
      raise exception 'parent file not found' using errcode = 'P0002';
    end if;
    -- One request at a time, so parallel uploads cannot pass the limit together.
    perform pg_advisory_xact_lock(hashtext('files.usage'));
    select * into v_usage from public.files_usage;
    if v_usage.used_bytes + new.size_bytes > v_usage.limit_bytes * 0.9 then
      raise exception 'storage_full: uploads stop at 90 percent of the limit' using errcode = '55006';
    end if;
    return new;
  end if;

  if not coalesce(case old.state when 'pending' then new.state in ('confirmed', 'archived')
      when 'confirmed' then new.state = 'archived' end, false)
    or (to_jsonb(new) - '{state,sha256,confirmed_at,archived_at,archive_reason}'::text[])
      is distinct from (to_jsonb(old) - '{state,sha256,confirmed_at,archived_at,archive_reason}'::text[])
    or (new.state = 'archived' and (new.sha256, new.confirmed_at) is distinct from (old.sha256, old.confirmed_at)) then
    raise exception 'file_locked: a file cannot be changed' using errcode = '55006';
  end if;
  if new.state = 'archived' and private.file_in_use(new.id) then
    raise exception 'file_in_use: the file belongs to a record' using errcode = '55006';
  end if;
  return new;
end $$;
create trigger files_guard before insert or update on public.files
  for each row execute function private.guard_file();

-- Trigger arguments: the column, and the file kind it must hold. The share lock makes a simultaneous archive wait.
create function private.guard_file_ref() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
begin
  if v_id is null or (tg_op = 'UPDATE' and v_id = (to_jsonb(old) ->> tg_argv[0])::uuid) then return new; end if;
  perform 1 from public.files where id = v_id and kind = tg_argv[1] and state = 'confirmed' for share;
  if not found then
    raise exception 'file_not_ready: a confirmed file of kind % is needed', tg_argv[1] using errcode = '23514';
  end if;
  return new;
end $$;

alter table public.client_approvals add constraint client_approvals_proof_file_fk
  foreign key (proof_file_id) references public.files (id) on delete restrict;
create trigger client_approvals_proof_file before insert on public.client_approvals
  for each row execute function private.guard_file_ref('proof_file_id', 'proof');
alter table public.company_profile add constraint company_profile_logo_file_fk
  foreign key (logo_file_id) references public.files (id) on delete restrict;
create trigger company_profile_logo_file before insert or update on public.company_profile
  for each row execute function private.guard_file_ref('logo_file_id', 'logo');

-- Same function with an optional proof file. Existing callers keep passing six arguments.
drop function private.record_client_approval(text, uuid, text, text, timestamptz, text);
create function private.record_client_approval(
  p_entity_type text, p_entity_id uuid, p_channel text, p_contact_name text, p_approved_at timestamptz, p_note text,
  p_proof_file_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_at timestamptz := coalesce(p_approved_at, now());
begin
  if v_at > clock_timestamp() then
    raise exception 'approved_at_future: approval time cannot be in the future' using errcode = '23514';
  end if;
  insert into public.client_approvals (entity_type, entity_id, channel, contact_name, approved_at, note, proof_file_id, logged_by)
  values (p_entity_type, p_entity_id, p_channel, btrim(p_contact_name), v_at, nullif(btrim(p_note), ''), p_proof_file_id, (select auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

-- ================================================================ tables
create table public.work_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null constraint work_items_kind check (kind in ('design', 'printing', 'execution', 'general')),
  requires_qc boolean not null generated always as (kind in ('printing', 'execution')) stored,
  project_id uuid references public.projects (id) on delete restrict,
  deliverable_id uuid references public.project_deliverables (id) on delete restrict,
  title text not null constraint work_items_title_required check (btrim(title) <> ''),
  description text,
  notes text,
  location text,
  priority text not null default 'normal' constraint work_items_priority check (priority in ('low', 'normal', 'high', 'urgent')),
  state text not null check (state in ('draft', 'ready', 'in_progress', 'on_hold', 'pending_review', 'rework',
    'approved', 'delivered', 'done', 'cancelled')),
  hold_reason text constraint work_items_hold_reason check (hold_reason in ('materials', 'client', 'design', 'site', 'other')),
  hold_note text,
  cancel_reason text,
  assignee_id uuid references public.profiles (id) on delete restrict,
  supervisor_id uuid references public.profiles (id) on delete restrict,
  contractor_id uuid, -- the foreign key arrives with the contractors table
  reviewer_id uuid references public.profiles (id) on delete restrict,
  due_date date,
  -- What is to be made. A change clears the confirmation and voids an approval.
  spec jsonb not null default '{}',
  quantity numeric(14,3) constraint work_items_quantity check (quantity > 0),
  artwork_version_id uuid,
  no_artwork_reason text,
  spec_confirmed_at timestamptz,
  spec_confirmed_by uuid references public.profiles (id) on delete restrict,
  confirmed_spec jsonb,
  ordered_quantity numeric(14,3),
  received_quantity numeric(14,3),
  rejected_quantity numeric(14,3),
  site_checklist jsonb,
  photo_labels text[] not null default '{}',
  -- Copied from a job template with the date of each price. Not an actual cost: those are read from the ledger.
  expected_cost_lines jsonb not null default '[]',
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  updated_at timestamptz not null default now(),
  constraint work_items_project_required check (kind = 'general' or project_id is not null),
  constraint work_items_deliverable_project check (deliverable_id is null or project_id is not null),
  constraint work_items_general_states check (kind <> 'general' or state in ('ready', 'in_progress', 'on_hold', 'done', 'cancelled')),
  constraint work_items_hold check ((state = 'on_hold') = (hold_reason is not null)),
  constraint work_items_cancel check ((state = 'cancelled') = (cancel_reason is not null)),
  constraint work_items_reviewer_kind check (kind in ('printing', 'execution') or reviewer_id is null),
  constraint work_items_artwork check (artwork_version_id is null or no_artwork_reason is null),
  constraint work_items_confirmation check (
    (spec_confirmed_at is null) = (confirmed_spec is null) and (spec_confirmed_at is null) = (spec_confirmed_by is null)),
  constraint work_items_printing_quantities check (
    (kind = 'printing' or num_nonnulls(ordered_quantity, received_quantity, rejected_quantity) = 0)
    and ordered_quantity >= 0 and received_quantity >= 0 and rejected_quantity between 0 and coalesce(received_quantity, 0)),
  constraint work_items_site_checklist check (kind = 'execution' or site_checklist is null)
);
create index work_items_project_idx on public.work_items (project_id);
create index work_items_deliverable_idx on public.work_items (deliverable_id);
create index work_items_assignee_idx on public.work_items (assignee_id);
create index work_items_reviewer_idx on public.work_items (reviewer_id);

create table public.design_versions (
  id uuid primary key default gen_random_uuid(),
  work_item_id uuid not null references public.work_items (id) on delete restrict,
  version_no int not null check (version_no > 0),
  external_link text, -- source files stay outside: a link or a path
  checksum text,
  preview_file_id uuid references public.files (id) on delete restrict,
  note text,
  sent_at timestamptz,
  sent_by uuid references public.profiles (id) on delete restrict,
  client_answer text constraint design_versions_answer check (client_answer in ('approved', 'changes_requested')),
  answer_note text,
  answered_at timestamptz,
  approval_id uuid unique references public.client_approvals (id) on delete restrict,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  unique (work_item_id, version_no),
  constraint design_versions_content_required check (external_link is not null or preview_file_id is not null),
  constraint design_versions_answer_complete check (
    (client_answer is null) = (answered_at is null) and (client_answer is null or sent_at is not null)
    and (client_answer is not distinct from 'approved') = (approval_id is not null)
    and (client_answer is distinct from 'changes_requested' or answer_note is not null))
);
create unique index client_approvals_one_per_design_version on public.client_approvals (entity_id) where entity_type = 'design_version';
alter table public.work_items add constraint work_items_artwork_version_fk
  foreign key (artwork_version_id) references public.design_versions (id) on delete restrict;

-- An open cycle first collects photos, then (submitted_at) waits for its reviewer.
create table public.qc_cycles (
  id uuid primary key default gen_random_uuid(),
  work_item_id uuid not null references public.work_items (id) on delete restrict,
  cycle_no int not null check (cycle_no > 0),
  state text not null default 'open' check (state in ('open', 'approved', 'rejected', 'voided')),
  submitted_at timestamptz,
  submitted_by uuid references public.profiles (id) on delete restrict,
  reviewer_id uuid references public.profiles (id) on delete restrict,
  spec_snapshot jsonb,
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete restrict,
  reason text,
  voided_at timestamptz,
  void_reason text check (void_reason in ('spec_changed', 'quantity_changed', 'artwork_changed', 'photos_changed', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (work_item_id, cycle_no),
  constraint qc_cycles_submission check (
    num_nulls(submitted_at, submitted_by, reviewer_id, spec_snapshot) in (0, 4) and (decided_at is null or submitted_at is not null)),
  constraint qc_cycles_decision check (
    (decided_at is null) = (decided_by is null) and (state not in ('approved', 'rejected') or decided_at is not null)
    and (state <> 'open' or decided_at is null)
    and (state <> 'rejected' or btrim(coalesce(reason, '')) <> '')),
  constraint qc_cycles_void check ((state = 'voided') = (voided_at is not null) and (state = 'voided') = (void_reason is not null))
);
create unique index qc_cycles_one_open on public.qc_cycles (work_item_id) where state = 'open';

create table public.qc_photos (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.qc_cycles (id) on delete restrict,
  file_id uuid not null references public.files (id) on delete restrict,
  sha256 text, -- from the file. Null while its upload is not confirmed.
  label text,
  added_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  created_at timestamptz not null default clock_timestamp(),
  unique (cycle_id, file_id),
  unique (cycle_id, sha256)
);
create index qc_photos_file_idx on public.qc_photos (file_id);
create index qc_photos_sha256_idx on public.qc_photos (sha256);

create trigger design_versions_preview_file before insert or update on public.design_versions
  for each row execute function private.guard_file_ref('preview_file_id', 'preview');

-- ================================================================ rules
-- The reviewer is active, holds qc.review and took no part in the work. With a contractor, the supervisor is the executor.
create function private.assert_reviewer(p_item public.work_items, p_reviewer_id uuid, p_submitted_by uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_reviewer_id is null then raise exception 'reviewer_required: assign a reviewer first' using errcode = '23514'; end if;
  if p_reviewer_id in (p_item.assignee_id, p_item.supervisor_id, p_submitted_by) then
    raise exception 'reviewer_conflict: the reviewer took part in the work' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.profiles p join public.user_capabilities c on c.user_id = p.id
    where p.id = p_reviewer_id and p.is_active and c.capability = 'qc.review') then
    raise exception 'reviewer_not_allowed: the reviewer must be active and hold qc.review' using errcode = '23514';
  end if;
end $$;

-- The open cycle of an item. Creates the next one, empty, when there is none.
create function private.open_qc_cycle(p_work_item_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select id into v_id from public.qc_cycles where work_item_id = p_work_item_id and state = 'open';
  if not found then
    insert into public.qc_cycles (work_item_id, cycle_no)
    values (p_work_item_id, (select coalesce(max(cycle_no), 0) + 1 from public.qc_cycles where work_item_id = p_work_item_id))
    returning id into v_id;
  end if;
  return v_id;
end $$;

create function private.deliverable_is_delivered(p_deliverable_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.project_deliverables
    where id = p_deliverable_id and quantity > 0 and delivered_quantity = quantity)
$$;

-- State machine, pre-flight lock and voiding, for every writer.
create function private.guard_work_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_qc boolean := new.kind in ('printing', 'execution');
  v_missing text[];
  v_ok boolean;
begin
  if tg_op = 'INSERT' then
    if new.state <> (case new.kind when 'general' then 'ready' else 'draft' end) or new.spec_confirmed_at is not null then
      raise exception 'illegal_transition: a work item starts as draft, a general one as ready' using errcode = '55006';
    end if;
  else
    if (new.id, new.kind, new.project_id, new.created_at, new.created_by)
        is distinct from (old.id, old.kind, old.project_id, old.created_at, old.created_by)
      or (old.state in ('delivered', 'done', 'cancelled')
        and (to_jsonb(new) - '{state,updated_at,requires_qc}'::text[]) is distinct from (to_jsonb(old) - '{state,updated_at,requires_qc}'::text[]))
      -- Unlinking started work would lift the delivery block without a review.
      or (old.deliverable_id is distinct from new.deliverable_id and old.deliverable_id is not null and old.state not in ('draft', 'ready'))
    then
      raise exception 'work_item_locked: this cannot be changed in state %', old.state using errcode = '55006';
    end if;
    new.updated_at := now();

    if (new.spec, new.quantity, new.artwork_version_id, new.no_artwork_reason)
      is distinct from (old.spec, old.quantity, old.artwork_version_id, old.no_artwork_reason) then
      if v_qc and old.state = 'pending_review' then
        raise exception 'under_review: the reviewer has to decide first' using errcode = '55006';
      end if;
      new.spec_confirmed_at := null; new.spec_confirmed_by := null; new.confirmed_spec := null;
      if v_qc and old.state = 'approved' then new.state := 'rework'; end if;
    elsif new.spec_confirmed_at is distinct from old.spec_confirmed_at then
      v_missing := array(select k from unnest(array['dimensions', 'material', 'finishing', 'sides', 'colours']) k where new.spec ->> k is null);
      if new.quantity is null then v_missing := v_missing || 'quantity'::text; end if;
      if v_missing <> '{}' then
        raise exception 'spec_incomplete: %', array_to_string(v_missing, ',') using errcode = '23514';
      end if;
      if new.no_artwork_reason is null and not exists (
        select 1 from public.design_versions where id = new.artwork_version_id and client_answer = 'approved') then
        raise exception 'artwork_not_approved: a client-approved artwork version or a reason is needed' using errcode = '23514';
      end if;
      new.confirmed_spec := new.spec || jsonb_build_object('quantity', new.quantity,
        'artwork_version_id', new.artwork_version_id, 'no_artwork_reason', new.no_artwork_reason);
    end if;
    if new.state <> 'on_hold' then new.hold_reason := null; new.hold_note := null; end if;
  end if;

  if new.deliverable_id is not null and not exists (
    select 1 from public.project_deliverables where id = new.deliverable_id and project_id = new.project_id) then
    raise exception 'deliverable not found in this project' using errcode = 'P0002';
  end if;
  if new.artwork_version_id is not null and not exists (
    select 1 from public.design_versions v join public.work_items w on w.id = v.work_item_id
    where v.id = new.artwork_version_id and w.project_id = new.project_id) then
    raise exception 'design version not found in this project' using errcode = 'P0002';
  end if;
  if tg_op = 'INSERT' then
    if new.reviewer_id is not null then perform private.assert_reviewer(new, new.reviewer_id, null); end if;
    return new;
  end if;
  if new.reviewer_id is not null and new.state not in ('delivered', 'done', 'cancelled')
    and (new.reviewer_id, new.assignee_id, new.supervisor_id) is distinct from (old.reviewer_id, old.assignee_id, old.supervisor_id) then
    perform private.assert_reviewer(new, new.reviewer_id, null);
  end if;
  if new.state = 'pending_review' and new.contractor_id is not null and new.supervisor_id is null then
    raise exception 'supervisor_required: work of a contractor needs a supervising employee' using errcode = '23514';
  end if;
  if new.state = old.state then return new; end if;

  if new.state = 'cancelled' then
    v_ok := old.state not in ('delivered', 'done');
  elsif new.kind = 'general' then
    v_ok := old.state in ('ready', 'in_progress', 'on_hold') or (old.state = 'done' and new.state = 'in_progress');
  else
    v_ok := case old.state
      when 'draft' then new.state = 'ready'
      when 'ready' then new.state in ('draft', 'in_progress', 'on_hold')
      when 'delivered' then new.state = 'done' or (new.state = 'approved' and not private.deliverable_is_delivered(new.deliverable_id))
      when 'done' then new.state = 'approved' and new.deliverable_id is not null and not private.deliverable_is_delivered(new.deliverable_id)
      when 'cancelled' then false
      else case
        when new.state = 'delivered' then old.state = 'approved' and private.deliverable_is_delivered(new.deliverable_id)
        when new.state = 'done' then old.state = 'approved' and (not v_qc or new.deliverable_id is null)
        when not v_qc then new.state <> 'draft' -- design follows its versions, checked below
        when old.state = 'in_progress' then new.state in ('ready', 'on_hold', 'pending_review')
        when old.state = 'on_hold' then new.state in ('ready', 'in_progress')
        when old.state = 'rework' then new.state in ('in_progress', 'on_hold', 'pending_review')
        when old.state = 'pending_review' then new.state in ('approved', 'rework')
        when old.state = 'approved' then new.state = 'rework'
      end
    end;
  end if;
  if not coalesce(v_ok, false) then
    raise exception 'illegal_transition: % to %', old.state, new.state using errcode = '55006';
  end if;

  if new.kind = 'design' and (
    (new.state = 'approved' and not exists (select 1 from public.design_versions where work_item_id = new.id and client_answer = 'approved'))
    or (new.state = 'pending_review' and not exists (
      select 1 from public.design_versions where work_item_id = new.id and sent_at is not null and client_answer is null))) then
    raise exception 'illegal_transition: % does not match the design versions', new.state using errcode = '55006';
  end if;
  if not v_qc then return new; end if;

  if new.state in ('in_progress', 'pending_review') and new.spec_confirmed_at is null then
    raise exception 'preflight_required: confirm the specification and the artwork first' using errcode = '55006';
  end if;
  if new.state = 'approved' and (select state from public.qc_cycles where work_item_id = new.id order by cycle_no desc limit 1) is distinct from 'approved'
    or new.state = 'pending_review' and not exists (
      select 1 from public.qc_cycles where work_item_id = new.id and state = 'open' and submitted_at is not null)
    or old.state = 'pending_review' and new.state = 'rework' and exists (
      select 1 from public.qc_cycles where work_item_id = new.id and state = 'open') then
    raise exception 'illegal_transition: % does not match the review', new.state using errcode = '55006';
  end if;
  if new.state = 'rework' then
    if old.state = 'approved' then
      update public.qc_cycles set state = 'voided', voided_at = now(), void_reason = case
        when new.spec is distinct from old.spec then 'spec_changed'
        when new.quantity is distinct from old.quantity then 'quantity_changed'
        when (new.artwork_version_id, new.no_artwork_reason) is distinct from (old.artwork_version_id, old.no_artwork_reason) then 'artwork_changed'
        else 'photos_changed' end
      where work_item_id = new.id and state = 'approved';
    end if;
    perform private.open_qc_cycle(new.id);
  elsif new.state = 'cancelled' then
    update public.qc_cycles set state = 'voided', voided_at = now(), void_reason = 'cancelled'
    where work_item_id = new.id and state = 'open';
  end if;
  return new;
end $$;
create trigger work_items_guard before insert or update on public.work_items
  for each row execute function private.guard_work_item();

-- A version is never edited: a change is a new version. Sending and the answer are each recorded once.
create function private.guard_design_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.sent_at is not null or not exists (select 1 from public.work_items where id = new.work_item_id and kind = 'design') then
      raise exception 'illegal_transition: versions belong to design work and start unsent' using errcode = '55006';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - '{sent_at,sent_by,client_answer,answer_note,answered_at,approval_id}'::text[])
      is distinct from (to_jsonb(old) - '{sent_at,sent_by,client_answer,answer_note,answered_at,approval_id}'::text[])
    or old.client_answer is not null
    or (old.sent_at is not null and (new.sent_at, new.sent_by) is distinct from (old.sent_at, old.sent_by)) then
    raise exception 'design_version_locked: this is already recorded' using errcode = '55006';
  end if;
  if new.approval_id is not null and not exists (
    select 1 from public.client_approvals where id = new.approval_id and entity_type = 'design_version' and entity_id = new.id) then
    raise exception 'approval_required: approval needs a client approval record' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger design_versions_guard before insert or update on public.design_versions
  for each row execute function private.guard_design_version();

create function private.guard_qc_cycle() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_item public.work_items;
  v_required int;
  v_photos int;
  v_unconfirmed int;
begin
  if tg_op = 'INSERT' then
    if new.state <> 'open' or new.submitted_at is not null then
      raise exception 'qc_cycle_locked: a cycle starts open and empty' using errcode = '55006';
    end if;
    return new;
  end if;
  if (new.id, new.work_item_id, new.cycle_no, new.created_at) is distinct from (old.id, old.work_item_id, old.cycle_no, old.created_at)
    or old.state in ('rejected', 'voided')
    or (old.state = 'approved' and (new.state <> 'voided'
      or (to_jsonb(new) - '{state,voided_at,void_reason}'::text[]) is distinct from (to_jsonb(old) - '{state,voided_at,void_reason}'::text[])))
    or (old.submitted_at is not null
      and (new.submitted_at, new.submitted_by, new.spec_snapshot) is distinct from (old.submitted_at, old.submitted_by, old.spec_snapshot))
    or (new.state in ('approved', 'rejected') and new.decided_by is distinct from old.reviewer_id) then
    raise exception 'qc_cycle_locked: a review cycle cannot be rewritten' using errcode = '55006';
  end if;
  if new.state <> 'open' or new.submitted_at is null or new.reviewer_id is not distinct from old.reviewer_id then return new; end if;

  -- Submission, or another reviewer for a submitted cycle.
  select * into strict v_item from public.work_items where id = new.work_item_id;
  perform private.assert_reviewer(v_item, new.reviewer_id, new.submitted_by);
  if old.submitted_at is null then
    select value::int into strict v_required from public.app_settings where key = 'qc.photos.' || v_item.kind;
    select count(*), count(*) filter (where p.sha256 is null or f.state <> 'confirmed') into v_photos, v_unconfirmed
    from public.qc_photos p join public.files f on f.id = p.file_id where p.cycle_id = new.id;
    if v_photos < v_required then
      raise exception 'not_enough_photos: % of %', v_photos, v_required using errcode = '23514';
    end if;
    if v_unconfirmed > 0 then
      raise exception 'photos_not_confirmed: % photos are not uploaded yet', v_unconfirmed using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger qc_cycles_guard before insert or update on public.qc_cycles
  for each row execute function private.guard_qc_cycle();

-- Photos move only while the cycle collects them, so a submitted or old photo set never changes.
create function private.guard_qc_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_cycle public.qc_cycles;
  v_file public.files;
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'sha256') is distinct from (to_jsonb(old) - 'sha256') then
    raise exception 'photos_locked: remove the photo and add it again' using errcode = '55006';
  end if;
  select * into v_cycle from public.qc_cycles where id = case when tg_op = 'DELETE' then old.cycle_id else new.cycle_id end;
  if v_cycle.state <> 'open' or v_cycle.submitted_at is not null then
    raise exception 'photos_locked: this photo set was submitted' using errcode = '55006';
  end if;
  if tg_op = 'DELETE' then return old; end if;

  select * into v_file from public.files where id = new.file_id for share;
  if v_file.kind is distinct from 'photo' or v_file.state = 'archived' then
    raise exception 'file_not_ready: a photo file is needed' using errcode = '23514';
  end if;
  new.sha256 := v_file.sha256;
  if exists (select 1 from public.qc_photos where cycle_id = new.cycle_id and id <> new.id
    and (file_id = new.file_id or sha256 = new.sha256)) then
    raise exception 'duplicate_photo: this photo is already in the set' using errcode = '23505';
  end if;
  if exists (select 1 from public.qc_photos p join public.qc_cycles c on c.id = p.cycle_id
    where c.work_item_id = v_cycle.work_item_id and c.state = 'rejected' and p.sha256 = new.sha256) then
    raise exception 'photo_already_rejected: a rejected review needs new photos' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger qc_photos_guard before insert or update or delete on public.qc_photos
  for each row execute function private.guard_qc_photo();

-- Full delivery closes approved work, a reversed delivery opens it again.
create function private.sync_delivered_work() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.deliverable_is_delivered(new.id) then
    update public.work_items set state = 'delivered' where deliverable_id = new.id and kind <> 'general' and state = 'approved';
  else
    update public.work_items set state = 'approved' where deliverable_id = new.id and kind <> 'general' and state in ('delivered', 'done');
  end if;
  return null;
end $$;
create trigger project_deliverables_work after update on public.project_deliverables
  for each row when ((new.quantity > 0 and new.delivered_quantity = new.quantity) <> (old.quantity > 0 and old.delivered_quantity = old.quantity))
  execute function private.sync_delivered_work();

-- For delivery. Call it while holding the project row lock.
create function private.deliverable_qc_blocked(p_deliverable_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.work_items
    where deliverable_id = p_deliverable_id and requires_qc and state not in ('approved', 'delivered', 'done', 'cancelled'))
$$;

do $$
declare t text;
begin
  foreach t in array array['files', 'work_items', 'design_versions', 'qc_cycles', 'qc_photos'] loop
    execute format('create trigger %I after insert or update or delete on public.%I
      for each row execute function private.audit_row_change(''id'')', t || '_audit', t);
    execute format('create trigger %I before truncate on public.%I
      for each statement execute function private.forbid_mutation()', t || '_no_truncate', t);
    if t <> 'qc_photos' then
      execute format('create trigger %I before delete on public.%I
        for each row execute function private.forbid_mutation()', t || '_no_delete', t);
    end if;
  end loop;
end $$;

-- ================================================================ views
create view public.work_items_list with (security_invoker = true) as
select w.id, w.kind, w.title, w.state, w.hold_reason, w.priority, w.due_date,
  coalesce(w.due_date < d.today and w.state not in ('approved', 'delivered', 'done', 'cancelled'), false) as is_overdue,
  w.project_id, p.project_number, p.title as project_title, p.client_id, p.client_name, p.lifecycle as project_lifecycle,
  w.deliverable_id, pd.deliverable_no, pd.description as deliverable_description,
  w.assignee_id, ua.display_name_ar as assignee_name, w.supervisor_id, us.display_name_ar as supervisor_name,
  w.contractor_id, w.reviewer_id, ur.display_name_ar as reviewer_name,
  w.quantity, w.spec_confirmed_at is not null as is_preflight_confirmed, w.artwork_version_id,
  w.requires_qc, s.value::int as required_photos, c.id as cycle_id, c.cycle_no, c.state as cycle_state, c.submitted_at,
  (select count(*) from public.qc_photos q where q.cycle_id = c.id)::int as photo_count,
  dv.version_no as design_version_no, dv.sent_at as design_sent_at, dv.client_answer as design_answer,
  case when w.kind <> 'execution' or w.state in ('approved', 'delivered', 'done', 'cancelled') then '{}' else array(
    select k || case when (w.site_checklist -> k ->> 'expires_on')::date < d.today then '_expired' else '_missing' end
    from unnest(array['permits', 'allowed_hours', 'access_contact', 'equipment']) with ordinality u(k, n)
    where (w.site_checklist -> k ->> 'not_needed') is null
      and (w.site_checklist -> k ->> 'value' is null or (w.site_checklist -> k ->> 'expires_on')::date < d.today)
    order by n) end as site_warnings,
  w.created_at, w.updated_at
from public.work_items w
cross join (select (now() at time zone 'Africa/Cairo')::date as today) d
left join public.projects_list p on p.id = w.project_id
left join public.project_deliverables pd on pd.id = w.deliverable_id
left join public.profiles ua on ua.id = w.assignee_id
left join public.profiles us on us.id = w.supervisor_id
left join public.profiles ur on ur.id = w.reviewer_id
left join public.app_settings s on w.requires_qc and s.key = 'qc.photos.' || w.kind
left join lateral (select * from public.qc_cycles x where x.work_item_id = w.id order by x.cycle_no desc limit 1) c on true
left join lateral (select * from public.design_versions x where x.work_item_id = w.id order by x.version_no desc limit 1) dv on true;

-- What the caller must act on now. Work of a contractor belongs to its supervisor.
create view public.my_work_today with (security_invoker = true) as
select case when l.state = 'pending_review' and l.requires_qc then 'review' else 'do' end as my_task, l.*
from public.work_items_list l
where coalesce(l.project_lifecycle, 'active') = 'active' and case
  when l.state = 'pending_review' and l.requires_qc then l.reviewer_id = (select auth.uid())
  when l.state in ('ready', 'in_progress', 'on_hold', 'rework', 'pending_review') then
    l.assignee_id = (select auth.uid()) or (l.contractor_id is not null and l.supervisor_id = (select auth.uid()))
  else false end
order by l.is_overdue desc, l.due_date nulls last, l.created_at;

-- reused_from: the earliest other review where the same image was already used. Show it to the reviewer.
create view public.qc_photos_list with (security_invoker = true) as
select q.id, q.cycle_id, c.work_item_id, c.cycle_no, c.state as cycle_state, q.file_id, f.state as file_state,
  t.id as thumbnail_file_id, q.sha256, q.label, q.added_by, q.created_at,
  r.work_item_id as reused_from_work_item_id, r.title as reused_from_title, r.cycle_no as reused_from_cycle_no,
  coalesce(r.work_item_id <> c.work_item_id, false) as is_reused_from_other_item
from public.qc_photos q
join public.qc_cycles c on c.id = q.cycle_id
join public.files f on f.id = q.file_id
left join lateral (select x.id from public.files x where x.parent_file_id = q.file_id and x.state = 'confirmed' order by x.created_at desc limit 1) t on true
left join lateral (
  select rc.work_item_id, rc.cycle_no, w.title from public.qc_photos x
  join public.qc_cycles rc on rc.id = x.cycle_id join public.work_items w on w.id = rc.work_item_id
  where x.sha256 = q.sha256 and x.cycle_id <> q.cycle_id and (x.created_at, x.id) < (q.created_at, q.id)
  order by rc.work_item_id = c.work_item_id, x.created_at limit 1 -- another item first
) r on true;

-- ================================================================ RPC helpers
create function private.lock_work_item(p_work_item_id uuid) returns public.work_items
language plpgsql security definer set search_path = '' as $$
declare
  v_w public.work_items;
begin
  perform private.require_active_user();
  select * into v_w from public.work_items where id = p_work_item_id; -- project_id never changes
  if not found then raise exception 'work item not found' using errcode = 'P0002'; end if;
  if v_w.project_id is not null then perform private.lock_project(v_w.project_id, true); end if;
  select * into v_w from public.work_items where id = p_work_item_id for update;
  return v_w;
end $$;

create function private.clean_quantity(p_quantity numeric) returns numeric
language plpgsql immutable set search_path = '' as $$
begin
  -- The column type would round silently.
  if p_quantity <> round(p_quantity, 3) then
    raise exception 'quantity_invalid: a quantity has at most 3 decimals' using errcode = '22023';
  end if;
  return p_quantity;
end $$;

-- Trims the known fields and drops the blank ones.
create function private.clean_spec(p_spec jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if p_spec is null then return '{}'; end if;
  if jsonb_typeof(p_spec) <> 'object' then raise exception 'spec_invalid: a JSON object is expected' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_object_keys(p_spec) k where k not in ('dimensions', 'material', 'finishing', 'sides', 'colours')) then
    raise exception 'spec_invalid: unknown field' using errcode = '22023';
  end if;
  return (select coalesce(jsonb_object_agg(key, btrim(value)), '{}') from jsonb_each_text(p_spec) where btrim(value) <> '');
end $$;

create function private.clean_labels(p_labels text[]) returns text[]
language sql immutable set search_path = '' as $$
  select array(select btrim(l) from unnest(p_labels) with ordinality t(l, n) where btrim(l) <> '' order by n)
$$;

-- ================================================================ work item RPCs
-- Without p_quantity, printing and execution start with the quantity of the deliverable.
create function public.create_work_item(
  p_kind text, p_title text, p_project_id uuid default null, p_deliverable_id uuid default null, p_description text default null,
  p_notes text default null, p_location text default null, p_priority text default 'normal', p_due_date date default null,
  p_assignee_id uuid default null, p_supervisor_id uuid default null, p_contractor_id uuid default null,
  p_reviewer_id uuid default null, p_spec jsonb default null, p_quantity numeric default null, p_photo_labels text[] default '{}'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform private.require_active_user();
  if p_project_id is not null then perform private.lock_project(p_project_id, true); end if;
  insert into public.work_items (kind, title, project_id, deliverable_id, description, notes, location, priority, due_date,
    assignee_id, supervisor_id, contractor_id, reviewer_id, spec, quantity, photo_labels, state)
  values (p_kind, btrim(p_title), p_project_id, p_deliverable_id, nullif(btrim(p_description), ''), nullif(btrim(p_notes), ''),
    nullif(btrim(p_location), ''), p_priority, p_due_date, p_assignee_id, p_supervisor_id, p_contractor_id, p_reviewer_id,
    private.clean_spec(p_spec),
    coalesce(private.clean_quantity(p_quantity), (select nullif(d.quantity, 0) from public.project_deliverables d
      where d.id = p_deliverable_id and p_kind in ('printing', 'execution'))),
    private.clean_labels(p_photo_labels), case when p_kind = 'general' then 'ready' else 'draft' end)
  returning id into v_id;
  return v_id;
end $$;

-- Replaces every listed field. An omitted value is cleared. The specification and the reviewer have their own functions.
create function public.update_work_item(
  p_work_item_id uuid, p_title text, p_deliverable_id uuid default null, p_description text default null,
  p_notes text default null, p_location text default null, p_priority text default 'normal', p_due_date date default null,
  p_assignee_id uuid default null, p_supervisor_id uuid default null, p_contractor_id uuid default null,
  p_photo_labels text[] default '{}'
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_work_item(p_work_item_id);
  -- The submitter is known only on the cycle, so the reviewer rule is checked there and in the item guard.
  update public.work_items set title = btrim(p_title), deliverable_id = p_deliverable_id, description = nullif(btrim(p_description), ''),
    notes = nullif(btrim(p_notes), ''), location = nullif(btrim(p_location), ''), priority = p_priority, due_date = p_due_date,
    assignee_id = p_assignee_id, supervisor_id = p_supervisor_id, contractor_id = p_contractor_id,
    photo_labels = private.clean_labels(p_photo_labels)
  where id = p_work_item_id;
end $$;

-- Replaces the specification, the quantity and the artwork choice. A real change clears the confirmation and voids an approval.
create function public.set_work_item_spec(
  p_work_item_id uuid, p_spec jsonb, p_quantity numeric, p_artwork_version_id uuid default null, p_no_artwork_reason text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_work_item(p_work_item_id);
  update public.work_items set spec = private.clean_spec(p_spec), quantity = private.clean_quantity(p_quantity),
    artwork_version_id = p_artwork_version_id, no_artwork_reason = nullif(btrim(p_no_artwork_reason), '')
  where id = p_work_item_id;
end $$;

-- p_expected_updated_at is work_items.updated_at as the user saw it, so nobody confirms a specification they did not read.
create function public.confirm_preflight(p_work_item_id uuid, p_expected_updated_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_w public.work_items := private.lock_work_item(p_work_item_id);
begin
  if not v_w.requires_qc then
    raise exception 'preflight_not_applicable: only printing and execution are confirmed' using errcode = '55006';
  end if;
  if v_w.updated_at is distinct from p_expected_updated_at then
    raise exception 'stale_work_item: the work item was changed after it was opened' using errcode = '55006';
  end if;
  update public.work_items set spec_confirmed_at = clock_timestamp(), spec_confirmed_by = (select auth.uid()) where id = p_work_item_id;
end $$;

-- For the moves a user makes by hand. Review, client answers and delivery move an item through their own functions.
create function public.set_work_item_state(
  p_work_item_id uuid, p_to text, p_hold_reason text default null, p_note text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_w public.work_items := private.lock_work_item(p_work_item_id);
  v_note text := nullif(btrim(p_note), '');
begin
  if p_to is null or p_to = v_w.state or p_to in ('pending_review', 'rework', 'approved', 'delivered')
    or (p_to = 'on_hold' and v_w.state in ('pending_review', 'approved')) or (v_w.state in ('pending_review', 'approved') and p_to in ('ready', 'in_progress')) then
    raise exception 'illegal_transition: % to %', v_w.state, p_to using errcode = '55006';
  end if;
  if (p_to = 'on_hold' and p_hold_reason is null) or (p_to = 'cancelled' and v_note is null) then
    raise exception 'reason_required: a reason is required' using errcode = '22023';
  end if;
  perform set_config('app.audit_reason', coalesce(v_note, ''), true);
  update public.work_items set state = p_to,
    hold_reason = case when p_to = 'on_hold' then p_hold_reason end, hold_note = case when p_to = 'on_hold' then v_note end,
    cancel_reason = case when p_to = 'cancelled' then v_note end
  where id = p_work_item_id;
  perform set_config('app.audit_reason', '', true);
end $$;

-- Running totals, not deltas. Receiving is not passing quality.
create function public.record_printing_quantities(
  p_work_item_id uuid, p_ordered numeric, p_received numeric default null, p_rejected numeric default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_work_item(p_work_item_id);
  update public.work_items set ordered_quantity = private.clean_quantity(p_ordered),
    received_quantity = private.clean_quantity(p_received), rejected_quantity = private.clean_quantity(p_rejected)
  where id = p_work_item_id;
end $$;

create function public.set_site_checklist(p_work_item_id uuid, p_checklist jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_work_item(p_work_item_id);
  if coalesce(jsonb_typeof(p_checklist), '') <> 'object' then
    raise exception 'checklist_invalid: a JSON object is expected' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_each(p_checklist) e
    where e.key not in ('permits', 'allowed_hours', 'access_contact', 'equipment') or jsonb_typeof(e.value) <> 'object') then
    raise exception 'checklist_invalid: unknown item' using errcode = '22023';
  end if;
  update public.work_items set site_checklist = (
    select coalesce(jsonb_object_agg(key, jsonb_strip_nulls(jsonb_build_object('value', nullif(btrim(value ->> 'value'), ''),
      'expires_on', (value ->> 'expires_on')::date, 'not_needed', nullif((value ->> 'not_needed')::boolean, false)))), '{}')
    from jsonb_each(p_checklist))
  where id = p_work_item_id;
end $$;

-- One work item per template item. Cost lines keep the date of their price.
create function public.apply_job_template(p_project_id uuid, p_template_id uuid, p_deliverable_id uuid default null) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_archived timestamptz;
  v_item public.job_template_items;
  v_id uuid;
  v_ids uuid[] := '{}';
begin
  perform private.lock_project(p_project_id, true);
  select archived_at into v_archived from public.job_templates where id = p_template_id for share;
  if not found then raise exception 'template not found' using errcode = 'P0002'; end if;
  if v_archived is not null then raise exception 'template_archived: restore the template first' using errcode = '55006'; end if;
  for v_item in select * from public.job_template_items where template_id = p_template_id order by item_no loop
    insert into public.work_items (kind, title, project_id, deliverable_id, quantity, photo_labels, state, expected_cost_lines)
    values (v_item.kind, v_item.title, p_project_id, p_deliverable_id,
      (select nullif(d.quantity, 0) from public.project_deliverables d where d.id = p_deliverable_id and v_item.kind in ('printing', 'execution')),
      v_item.photo_labels, case when v_item.kind = 'general' then 'ready' else 'draft' end,
      (select coalesce(jsonb_agg(jsonb_build_object('description', l.description, 'quantity', l.quantity, 'unit_label', l.unit_label,
        'unit_price', l.unit_price, 'price_date', l.price_date) order by l.line_no), '[]')
       from public.job_template_cost_lines l where l.item_id = v_item.id))
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;
  return v_ids;
end $$;

-- ================================================================ design RPCs
create function public.add_design_version(
  p_work_item_id uuid, p_external_link text default null, p_checksum text default null, p_preview_file_id uuid default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_w public.work_items := private.lock_work_item(p_work_item_id);
  v_id uuid;
begin
  if v_w.kind <> 'design' or v_w.state not in ('ready', 'in_progress', 'pending_review', 'rework', 'approved') then
    raise exception 'illegal_transition: no new design version in state %', v_w.state using errcode = '55006';
  end if;
  insert into public.design_versions (work_item_id, version_no, external_link, checksum, preview_file_id, note)
  values (p_work_item_id, (select coalesce(max(version_no), 0) + 1 from public.design_versions where work_item_id = p_work_item_id),
    nullif(btrim(p_external_link), ''), nullif(btrim(p_checksum), ''), p_preview_file_id, nullif(btrim(p_note), ''))
  returning id into v_id;
  update public.work_items set state = 'in_progress' where id = p_work_item_id;
  return v_id;
end $$;

-- Locks the item of a version and returns the version.
create function private.lock_design_version(p_version_id uuid) returns public.design_versions
language plpgsql security definer set search_path = '' as $$
declare
  v_v public.design_versions;
  v_state text;
begin
  perform private.require_active_user();
  select * into v_v from public.design_versions where id = p_version_id;
  if not found then raise exception 'design version not found' using errcode = 'P0002'; end if;
  v_state := (private.lock_work_item(v_v.work_item_id)).state;
  if v_state in ('delivered', 'done', 'cancelled') then
    raise exception 'work_item_locked: this cannot be changed in state %', v_state using errcode = '55006';
  end if;
  select * into v_v from public.design_versions where id = p_version_id for update;
  return v_v;
end $$;

create function public.record_design_sent(p_version_id uuid, p_sent_at timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_v public.design_versions := private.lock_design_version(p_version_id);
begin
  if v_v.sent_at is not null then raise exception 'design_version_locked: this is already recorded' using errcode = '55006'; end if;
  if p_sent_at > clock_timestamp() then
    raise exception 'sent_at_future: the time cannot be in the future' using errcode = '23514';
  end if;
  update public.design_versions set sent_at = coalesce(p_sent_at, now()), sent_by = (select auth.uid()) where id = p_version_id;
  update public.work_items set state = 'pending_review' where id = v_v.work_item_id;
end $$;

-- The answer, the approval record and the state change are one transaction. Returns the approval id, null for requested changes.
create function public.record_design_answer(
  p_version_id uuid, p_answer text, p_channel text default null, p_contact_name text default null,
  p_approved_at timestamptz default null, p_note text default null, p_proof_file_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_v public.design_versions := private.lock_design_version(p_version_id);
  v_note text := nullif(btrim(p_note), '');
  v_approval uuid;
begin
  if v_v.sent_at is null then raise exception 'design_not_sent: record the sending first' using errcode = '55006'; end if;
  if v_v.client_answer is not null then raise exception 'design_version_locked: this is already recorded' using errcode = '55006'; end if;
  if p_answer = 'approved' then
    v_approval := private.record_client_approval('design_version', p_version_id, p_channel, p_contact_name, p_approved_at, v_note, p_proof_file_id);
  elsif p_answer is distinct from 'changes_requested' then
    raise exception 'answer_invalid: approved or changes_requested' using errcode = '22023';
  elsif v_note is null then
    raise exception 'reason_required: write what the client asked for' using errcode = '22023';
  end if;
  update public.design_versions set client_answer = p_answer, answer_note = v_note, answered_at = now(), approval_id = v_approval
  where id = p_version_id;
  update public.work_items set state = case p_answer when 'approved' then 'approved' else 'rework' end where id = v_v.work_item_id;
  return v_approval;
end $$;

-- ================================================================ quality control RPCs
-- The file may still be uploading. After an approval a new photo voids it and starts the next cycle.
create function public.add_qc_photo(p_work_item_id uuid, p_file_id uuid, p_label text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_w public.work_items := private.lock_work_item(p_work_item_id);
  v_id uuid;
begin
  if v_w.requires_qc and v_w.state = 'pending_review' then
    raise exception 'under_review: the reviewer has to decide first' using errcode = '55006';
  end if;
  if not v_w.requires_qc or v_w.state not in ('ready', 'in_progress', 'on_hold', 'rework', 'approved') then
    raise exception 'illegal_transition: no review photos in state %', v_w.state using errcode = '55006';
  end if;
  if v_w.state = 'approved' then update public.work_items set state = 'rework' where id = p_work_item_id; end if;
  insert into public.qc_photos (cycle_id, file_id, label)
  values (private.open_qc_cycle(p_work_item_id), p_file_id, nullif(btrim(p_label), '')) returning id into v_id;
  return v_id;
end $$;

-- From an approved set nothing is deleted: the approval is voided and the old cycle keeps its photos.
create function public.remove_qc_photo(p_photo_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_item uuid;
  v_state text;
begin
  perform private.require_active_user();
  select c.work_item_id into v_item from public.qc_photos p join public.qc_cycles c on c.id = p.cycle_id where p.id = p_photo_id;
  if not found then raise exception 'photo not found' using errcode = 'P0002'; end if;
  perform private.lock_work_item(v_item);
  select c.state into v_state from public.qc_photos p join public.qc_cycles c on c.id = p.cycle_id where p.id = p_photo_id;
  if v_state = 'approved' then
    update public.work_items set state = 'rework' where id = v_item;
  else
    delete from public.qc_photos where id = p_photo_id;
  end if;
end $$;

create function public.assign_reviewer(p_work_item_id uuid, p_reviewer_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_work_item(p_work_item_id);
  update public.work_items set reviewer_id = p_reviewer_id where id = p_work_item_id;
  update public.qc_cycles set reviewer_id = p_reviewer_id
  where work_item_id = p_work_item_id and state = 'open' and submitted_at is not null;
end $$;

-- Returns the cycle id. p_reviewer_id is optional when a reviewer is already assigned.
create function public.submit_for_review(p_work_item_id uuid, p_reviewer_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_w public.work_items := private.lock_work_item(p_work_item_id);
  v_cycle uuid;
begin
  if not v_w.requires_qc or v_w.state not in ('in_progress', 'rework') then
    raise exception 'illegal_transition: % to pending_review', v_w.state using errcode = '55006';
  end if;
  if v_w.spec_confirmed_at is null then
    raise exception 'preflight_required: confirm the specification and the artwork first' using errcode = '55006';
  end if;
  if coalesce(p_reviewer_id, v_w.reviewer_id) is null then
    raise exception 'reviewer_required: assign a reviewer first' using errcode = '23514';
  end if;
  update public.work_items set reviewer_id = coalesce(p_reviewer_id, reviewer_id) where id = p_work_item_id;
  v_cycle := private.open_qc_cycle(p_work_item_id);
  -- Photos added before their upload was confirmed get their hash now. The photo guard fills it in and refuses duplicates.
  update public.qc_photos q set sha256 = f.sha256 from public.files f
  where q.cycle_id = v_cycle and q.sha256 is null and f.id = q.file_id and f.state = 'confirmed';
  update public.qc_cycles set submitted_at = now(), submitted_by = (select auth.uid()),
    reviewer_id = coalesce(p_reviewer_id, v_w.reviewer_id), spec_snapshot = v_w.confirmed_spec
  where id = v_cycle;
  update public.work_items set state = 'pending_review' where id = p_work_item_id;
  return v_cycle;
end $$;

-- Takes the cycle the reviewer looked at, not the item, so a decision never lands on a later submission.
create function public.review_qc(p_cycle_id uuid, p_decision text, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_c public.qc_cycles;
  v_reason text := nullif(btrim(p_reason), '');
begin
  perform private.require_capability('qc.review');
  select * into v_c from public.qc_cycles where id = p_cycle_id;
  if not found then raise exception 'review cycle not found' using errcode = 'P0002'; end if;
  perform private.lock_work_item(v_c.work_item_id);
  select * into v_c from public.qc_cycles where id = p_cycle_id for update;
  if v_c.state <> 'open' or v_c.submitted_at is null then
    raise exception 'illegal_transition: this cycle is not waiting for a review' using errcode = '55006';
  end if;
  if v_c.reviewer_id <> (select auth.uid()) then
    raise exception 'not_assigned_reviewer: only the assigned reviewer decides' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approve', 'reject') then
    raise exception 'decision_invalid: approve or reject' using errcode = '22023';
  end if;
  if p_decision = 'reject' and v_reason is null then
    raise exception 'reason_required: a reason is required' using errcode = '22023';
  end if;
  perform set_config('app.audit_reason', coalesce(v_reason, ''), true);
  update public.qc_cycles set state = case p_decision when 'approve' then 'approved' else 'rejected' end,
    decided_at = now(), decided_by = (select auth.uid()), reason = v_reason
  where id = p_cycle_id;
  update public.work_items set state = case p_decision when 'approve' then 'approved' else 'rework' end where id = v_c.work_item_id;
  perform set_config('app.audit_reason', '', true);
end $$;

-- ================================================================ access
alter table public.files enable row level security;
alter table public.work_items enable row level security;
alter table public.design_versions enable row level security;
alter table public.qc_cycles enable row level security;
alter table public.qc_photos enable row level security;
create policy files_read on public.files for select to authenticated using (public.is_active_user());
create policy work_items_read on public.work_items for select to authenticated using (public.is_active_user());
create policy design_versions_read on public.design_versions for select to authenticated using (public.is_active_user());
create policy qc_cycles_read on public.qc_cycles for select to authenticated using (public.is_active_user());
create policy qc_photos_read on public.qc_photos for select to authenticated using (public.is_active_user());
grant select on public.files, public.work_items, public.design_versions, public.qc_cycles, public.qc_photos,
  public.files_usage, public.work_items_list, public.my_work_today, public.qc_photos_list to authenticated;

revoke execute on all functions in schema private from public, anon, authenticated;

revoke execute on function
  public.create_work_item(text, text, uuid, uuid, text, text, text, text, date, uuid, uuid, uuid, uuid, jsonb, numeric, text[]),
  public.update_work_item(uuid, text, uuid, text, text, text, text, date, uuid, uuid, uuid, text[]),
  public.set_work_item_spec(uuid, jsonb, numeric, uuid, text), public.confirm_preflight(uuid, timestamptz),
  public.set_work_item_state(uuid, text, text, text), public.record_printing_quantities(uuid, numeric, numeric, numeric),
  public.set_site_checklist(uuid, jsonb), public.apply_job_template(uuid, uuid, uuid),
  public.add_design_version(uuid, text, text, uuid, text), public.record_design_sent(uuid, timestamptz),
  public.record_design_answer(uuid, text, text, text, timestamptz, text, uuid),
  public.add_qc_photo(uuid, uuid, text), public.remove_qc_photo(uuid), public.assign_reviewer(uuid, uuid),
  public.submit_for_review(uuid, uuid), public.review_qc(uuid, text, text)
from public, anon;
grant execute on function
  public.create_work_item(text, text, uuid, uuid, text, text, text, text, date, uuid, uuid, uuid, uuid, jsonb, numeric, text[]),
  public.update_work_item(uuid, text, uuid, text, text, text, text, date, uuid, uuid, uuid, text[]),
  public.set_work_item_spec(uuid, jsonb, numeric, uuid, text), public.confirm_preflight(uuid, timestamptz),
  public.set_work_item_state(uuid, text, text, text), public.record_printing_quantities(uuid, numeric, numeric, numeric),
  public.set_site_checklist(uuid, jsonb), public.apply_job_template(uuid, uuid, uuid),
  public.add_design_version(uuid, text, text, uuid, text), public.record_design_sent(uuid, timestamptz),
  public.record_design_answer(uuid, text, text, text, timestamptz, text, uuid),
  public.add_qc_photo(uuid, uuid, text), public.remove_qc_photo(uuid), public.assign_reviewer(uuid, uuid),
  public.submit_for_review(uuid, uuid), public.review_qc(uuid, text, text)
to authenticated;
