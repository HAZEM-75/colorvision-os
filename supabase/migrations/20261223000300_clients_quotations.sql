-- Batch A: Arabic search helpers, clients, quotations with frozen versions, client approvals.
-- Money is bigint piasters. Lengths are metres, areas square metres.
-- Rounding: each line is computed exactly in numeric and rounded half up to the piaster once.
-- The subtotal is the sum of rounded lines. The discount applies to the subtotal and is rounded once.
-- Lock order: quotation row, then client, then version, then lines.

create extension if not exists pg_trgm with schema extensions;

-- ------------------------------------------------------------- helpers
-- Equal letters (SPEC section 4, Search): alef with hamza/madda = alef, alef maqsura = yeh, teh marbuta = heh.
-- Diacritics and tatweel are dropped, digits become Latin, spaces collapse, letters are lower-cased.
create function public.normalize_arabic(p_text text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select btrim(regexp_replace(
    translate(
      regexp_replace(lower(p_text), '[\u064b-\u065f\u0670\u0640]', '', 'g'),
      E'\u0623\u0625\u0622\u0649\u0629'
        || E'\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'
        || E'\u06f0\u06f1\u06f2\u06f3\u06f4\u06f5\u06f6\u06f7\u06f8\u06f9',
      E'\u0627\u0627\u0627\u064a\u0647' || '01234567890123456789'),
    '\s+', ' ', 'g'))
$$;

-- Digits only. The Egyptian country code (+20, 0020, 20) becomes the local leading 0. No digits gives null.
create function public.normalize_phone(p_text text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select nullif(regexp_replace(
    regexp_replace(public.normalize_arabic(p_text), '[^0-9]', '', 'g'),
    '^(00)?20(?=[0-9]{9,10}$)', '0'), '')
$$;

create function private.require_active_user() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_active_user() then raise exception 'permission denied' using errcode = '42501'; end if;
end $$;

-- ------------------------------------------------------------- clients
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  client_number text not null unique,
  name text not null constraint clients_name_required check (btrim(name) <> ''),
  contact_name text,
  phone text,
  phone_alt text,
  email text,
  address text,
  category text,
  notes text,
  first_interaction_on date,
  name_search text generated always as (public.normalize_arabic(name)) stored,
  contact_search text generated always as (public.normalize_arabic(contact_name)) stored,
  phone_normalized text generated always as (public.normalize_phone(phone)) stored,
  phone_alt_normalized text generated always as (public.normalize_phone(phone_alt)) stored,
  archived_at timestamptz,
  archived_by uuid references public.profiles (id) on delete restrict,
  archive_reason text,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  updated_at timestamptz not null default now(),
  constraint clients_archive_reason check (archived_at is null or btrim(coalesce(archive_reason, '')) <> '')
);
create index clients_name_search_trgm on public.clients using gin (name_search extensions.gin_trgm_ops);
create index clients_phone_idx on public.clients (phone_normalized);
create index clients_phone_alt_idx on public.clients (phone_alt_normalized);
create trigger clients_no_delete before delete on public.clients
  for each row execute function private.forbid_mutation();
create trigger clients_audit after insert or update on public.clients
  for each row execute function private.audit_row_change('id');

-- ------------------------------------------------------ division rules
-- Also the list of divisions. Values stay empty until a user with settings.manage fills them in.
create table public.division_rules (
  division text primary key check (division ~ '^[a-z_]+$'),
  min_charge bigint constraint division_rules_min_charge check (min_charge >= 0),
  setup_charge bigint constraint division_rules_setup_charge check (setup_charge >= 0),
  min_margin_percent numeric constraint division_rules_min_margin
    check (min_margin_percent between 0 and 100 and min_margin_percent = round(min_margin_percent, 2)),
  updated_at timestamptz not null default now()
);
insert into public.division_rules (division) values ('execution'), ('printing'), ('design');
create trigger division_rules_audit after insert or update or delete on public.division_rules
  for each row execute function private.audit_row_change('division');

-- ---------------------------------------------------------- quotations
create table public.quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_number text not null unique,
  client_id uuid not null references public.clients (id) on delete restrict,
  division text not null references public.division_rules (division) on delete restrict,
  state text not null default 'draft' check (state in ('draft', 'preparing', 'internal_review', 'sent',
    'revision_requested', 'accepted', 'rejected', 'expired', 'converted')),
  request_date date not null default (now() at time zone 'Africa/Cairo')::date,
  assigned_to uuid references public.profiles (id) on delete restrict,
  designer_id uuid references public.profiles (id) on delete restrict,
  accepted_version_id uuid,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  updated_at timestamptz not null default now(),
  constraint quotations_accepted_version check ((state in ('accepted', 'converted')) = (accepted_version_id is not null))
);
create index quotations_client_idx on public.quotations (client_id);

create table public.quotation_versions (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations (id) on delete restrict,
  version_no int not null check (version_no > 0),
  title text not null constraint quotation_versions_title_required check (btrim(title) <> ''),
  description text,
  valid_until date,
  client_notes text,
  internal_notes text,
  subtotal bigint not null default 0 check (subtotal >= 0),
  expected_cost bigint not null default 0 check (expected_cost >= 0),
  discount_percent numeric constraint quotation_versions_discount_percent
    check (discount_percent between 0 and 100 and discount_percent = round(discount_percent, 2)),
  discount_fixed bigint constraint quotation_versions_discount_fixed check (discount_fixed between 0 and subtotal),
  discount_amount bigint not null generated always as (
    coalesce(discount_fixed, round(subtotal * discount_percent * 0.01)::bigint, 0)) stored,
  total bigint not null generated always as (
    subtotal - coalesce(discount_fixed, round(subtotal * discount_percent * 0.01)::bigint, 0)) stored,
  expected_margin bigint not null generated always as (
    subtotal - coalesce(discount_fixed, round(subtotal * discount_percent * 0.01)::bigint, 0) - expected_cost) stored,
  warnings text[] not null default '{}',
  warning_reason text,
  frozen_at timestamptz,
  frozen_by uuid references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  updated_at timestamptz not null default now(),
  unique (quotation_id, version_no),
  unique (quotation_id, id),
  constraint quotation_versions_one_discount check (num_nonnulls(discount_percent, discount_fixed) <= 1),
  constraint quotation_versions_warning_reason check (
    frozen_at is null or cardinality(warnings) = 0 or btrim(coalesce(warning_reason, '')) <> '')
);
-- At most one editable version per quotation.
create unique index quotation_versions_one_editable on public.quotation_versions (quotation_id) where frozen_at is null;
alter table public.quotations add constraint quotations_accepted_version_fk
  foreign key (id, accepted_version_id) references public.quotation_versions (quotation_id, id) on delete restrict;

-- Upper bounds also reject NaN and Infinity.
create table public.quotation_lines (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.quotation_versions (id) on delete restrict,
  line_no int not null check (line_no > 0),
  description text not null constraint quotation_lines_description_required check (btrim(description) <> ''),
  is_setup_charge boolean not null default false,
  pricing_mode text not null constraint quotation_lines_pricing_mode check (pricing_mode in ('unit', 'area')),
  unit_label text,
  quantity numeric not null constraint quotation_lines_quantity
    check (quantity > 0 and quantity <= 1000000000 and quantity = round(quantity, 3)),
  width_m numeric constraint quotation_lines_width check (width_m > 0 and width_m <= 10000 and width_m = round(width_m, 4)),
  height_m numeric constraint quotation_lines_height check (height_m > 0 and height_m <= 10000 and height_m = round(height_m, 4)),
  waste_percent numeric not null default 0 constraint quotation_lines_waste
    check (waste_percent >= 0 and waste_percent <= 1000 and waste_percent = round(waste_percent, 2)),
  -- Piasters per unit, or per square metre for area pricing.
  unit_price bigint not null constraint quotation_lines_unit_price check (unit_price >= 0),
  -- Piasters for the whole line.
  expected_cost bigint not null constraint quotation_lines_expected_cost check (expected_cost >= 0),
  billable_quantity numeric not null generated always as (
    case pricing_mode when 'area' then width_m * height_m * quantity * (100 + waste_percent) * 0.01 else quantity end) stored,
  line_total bigint not null generated always as (round(unit_price *
    case pricing_mode when 'area' then width_m * height_m * quantity * (100 + waste_percent) * 0.01 else quantity end)::bigint) stored,
  unique (version_id, line_no),
  constraint quotation_lines_dimensions check (
    case pricing_mode when 'area' then width_m is not null and height_m is not null else waste_percent = 0 end)
);

-- ----------------------------------------------------- client approvals
create table public.client_approvals (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('quotation', 'design_version', 'change_order')),
  entity_id uuid not null,
  channel text not null constraint client_approvals_channel
    check (channel in ('whatsapp', 'phone', 'email', 'in_person', 'other')),
  contact_name text not null constraint client_approvals_contact_required check (btrim(contact_name) <> ''),
  approved_at timestamptz not null,
  note text,
  proof_file_id uuid, -- the foreign key arrives with the files table in batch B
  logged_by uuid not null references public.profiles (id) on delete restrict,
  logged_at timestamptz not null default now()
);
create index client_approvals_entity_idx on public.client_approvals (entity_type, entity_id);
create unique index client_approvals_one_per_quotation on public.client_approvals (entity_id) where entity_type = 'quotation';
create trigger client_approvals_no_change before update or delete on public.client_approvals
  for each row execute function private.forbid_mutation();
create trigger client_approvals_no_truncate before truncate on public.client_approvals
  for each statement execute function private.forbid_mutation();
create trigger client_approvals_audit after insert on public.client_approvals
  for each row execute function private.audit_row_change('id');

-- Shared by every approval. Call it in the transaction that marks the item approved.
create function private.record_client_approval(
  p_entity_type text, p_entity_id uuid, p_channel text, p_contact_name text, p_approved_at timestamptz, p_note text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_at timestamptz := coalesce(p_approved_at, now());
begin
  if v_at > clock_timestamp() then
    raise exception 'approved_at_future: approval time cannot be in the future' using errcode = '23514';
  end if;
  insert into public.client_approvals (entity_type, entity_id, channel, contact_name, approved_at, note, logged_by)
  values (p_entity_type, p_entity_id, p_channel, btrim(p_contact_name), v_at, nullif(btrim(p_note), ''), (select auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

-- ------------------------------------------------------ status history
create table public.quotation_status_history (
  id bigint generated always as identity primary key,
  quotation_id uuid not null references public.quotations (id) on delete restrict,
  version_no int,
  from_state text,
  to_state text not null,
  note text,
  actor_id uuid,
  created_at timestamptz not null default clock_timestamp()
);
create index quotation_status_history_quotation_idx on public.quotation_status_history (quotation_id, id);
create trigger quotation_status_history_no_change before update or delete on public.quotation_status_history
  for each row execute function private.forbid_mutation();
create trigger quotation_status_history_no_truncate before truncate on public.quotation_status_history
  for each statement execute function private.forbid_mutation();

-- -------------------------------------------------------------- guards
-- The state machine and header rules hold for every writer, including later migrations and the table owner.
create function private.guard_quotation() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_archived timestamptz;
  v_editable boolean;
  v_frozen boolean;
begin
  if tg_op = 'INSERT' and new.state <> 'draft' then
    raise exception 'illegal_transition: a quotation starts as draft' using errcode = '55006';
  end if;

  if tg_op = 'INSERT' or new.client_id <> old.client_id then
    -- The share lock makes a simultaneous archive wait, or makes us see it.
    -- Not filtered by archived_at: a filter would skip the row before waiting for the lock.
    select archived_at into v_archived from public.clients where id = new.client_id for share;
    if v_archived is not null then
      raise exception 'client_archived: an archived client cannot get new quotations' using errcode = '55006';
    end if;
  end if;
  if tg_op = 'INSERT' then return new; end if;

  select coalesce(bool_or(frozen_at is null), false), coalesce(bool_or(frozen_at is not null), false)
    into v_editable, v_frozen from public.quotation_versions where quotation_id = new.id;

  if new.quotation_number <> old.quotation_number
    or (old.accepted_version_id is not null and new.accepted_version_id is distinct from old.accepted_version_id)
    or (v_frozen and (new.client_id, new.division, new.request_date) is distinct from (old.client_id, old.division, old.request_date))
  then
    raise exception 'quotation_locked: this field is locked once a version was sent' using errcode = '55006';
  end if;

  if new.state <> old.state then
    if not coalesce(case old.state
      when 'draft' then new.state in ('preparing', 'internal_review', 'sent')
      when 'preparing' then new.state in ('internal_review', 'sent')
      when 'internal_review' then new.state in ('preparing', 'sent')
      when 'sent' then new.state in ('preparing', 'revision_requested', 'accepted', 'rejected', 'expired')
      when 'revision_requested' then new.state in ('preparing', 'rejected', 'expired')
      when 'accepted' then new.state = 'converted'
    end, false) then
      raise exception 'illegal_transition: % to %', old.state, new.state using errcode = '55006';
    end if;
    -- An editable version exists exactly while the quotation is being prepared.
    if v_editable <> (new.state in ('draft', 'preparing', 'internal_review')) then
      raise exception 'illegal_transition: % to % does not match the version state', old.state, new.state using errcode = '55006';
    end if;
    if new.state = 'accepted' and not exists (
      select 1 from public.client_approvals where entity_type = 'quotation' and entity_id = new.id) then
      raise exception 'approval_required: acceptance needs a client approval record' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger quotations_guard before insert or update on public.quotations
  for each row execute function private.guard_quotation();
create trigger quotations_no_delete before delete on public.quotations
  for each row execute function private.forbid_mutation();

create function private.log_quotation_state() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.state = old.state then return null; end if;
  insert into public.quotation_status_history (quotation_id, version_no, from_state, to_state, note, actor_id)
  values (new.id, (select max(version_no) from public.quotation_versions where quotation_id = new.id),
    case when tg_op = 'UPDATE' then old.state end, new.state,
    nullif(current_setting('app.audit_reason', true), ''), (select auth.uid()));
  return null;
end $$;
create trigger quotations_log_state after insert or update on public.quotations
  for each row execute function private.log_quotation_state();
create trigger quotations_audit after insert or update on public.quotations
  for each row execute function private.audit_row_change('id');

create function private.guard_quotation_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.frozen_at is not null then
      raise exception 'version_frozen: a version is created editable' using errcode = '55006';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' or old.frozen_at is not null then
    raise exception 'version_frozen: quotation version cannot be changed or deleted' using errcode = '55006';
  end if;
  if (new.id, new.quotation_id, new.version_no) is distinct from (old.id, old.quotation_id, old.version_no) then
    raise exception 'version_frozen: version identity cannot change' using errcode = '55006';
  end if;
  return new;
end $$;
create trigger quotation_versions_guard before insert or update or delete on public.quotation_versions
  for each row execute function private.guard_quotation_version();
create trigger quotation_versions_audit after insert or update on public.quotation_versions
  for each row execute function private.audit_row_change('id');

create function private.guard_quotation_line() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_frozen timestamptz;
begin
  -- The share lock waits for a send in progress and then sees its result.
  for v_frozen in
    select v.frozen_at from public.quotation_versions v
    where v.id in (case when tg_op <> 'INSERT' then old.version_id end, case when tg_op <> 'DELETE' then new.version_id end)
    for share
  loop
    if v_frozen is not null then
      raise exception 'version_frozen: lines of a sent version cannot be changed' using errcode = '55006';
    end if;
  end loop;
  return coalesce(new, old);
end $$;
create trigger quotation_lines_guard before insert or update or delete on public.quotation_lines
  for each row execute function private.guard_quotation_line();

create trigger quotations_no_truncate before truncate on public.quotations
  for each statement execute function private.forbid_mutation();
create trigger quotation_versions_no_truncate before truncate on public.quotation_versions
  for each statement execute function private.forbid_mutation();
create trigger quotation_lines_no_truncate before truncate on public.quotation_lines
  for each statement execute function private.forbid_mutation();

-- ---------------------------------------------------------- client RPCs
create function public.create_client(
  p_name text, p_contact_name text default null, p_phone text default null, p_phone_alt text default null,
  p_email text default null, p_address text default null, p_category text default null, p_notes text default null,
  p_first_interaction_on date default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform private.require_active_user();
  insert into public.clients (client_number, name, contact_name, phone, phone_alt, email, address, category, notes, first_interaction_on)
  values (private.next_document_number('C'), btrim(p_name), nullif(btrim(p_contact_name), ''), nullif(btrim(p_phone), ''),
    nullif(btrim(p_phone_alt), ''), nullif(btrim(p_email), ''), nullif(btrim(p_address), ''),
    nullif(btrim(p_category), ''), nullif(btrim(p_notes), ''), p_first_interaction_on)
  returning id into v_id;
  return v_id;
end $$;

create function public.update_client(
  p_client_id uuid, p_name text, p_contact_name text default null, p_phone text default null, p_phone_alt text default null,
  p_email text default null, p_address text default null, p_category text default null, p_notes text default null,
  p_first_interaction_on date default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_archived timestamptz;
begin
  perform private.require_active_user();
  select archived_at into v_archived from public.clients where id = p_client_id for update;
  if not found then raise exception 'client not found' using errcode = 'P0002'; end if;
  if v_archived is not null then
    raise exception 'client_archived: unarchive the client first' using errcode = '55006';
  end if;
  update public.clients set name = btrim(p_name), contact_name = nullif(btrim(p_contact_name), ''),
    phone = nullif(btrim(p_phone), ''), phone_alt = nullif(btrim(p_phone_alt), ''), email = nullif(btrim(p_email), ''),
    address = nullif(btrim(p_address), ''), category = nullif(btrim(p_category), ''), notes = nullif(btrim(p_notes), ''),
    first_interaction_on = p_first_interaction_on, updated_at = now()
  where id = p_client_id;
end $$;

create function public.archive_client(p_client_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_archived timestamptz;
begin
  perform private.require_active_user();
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  select archived_at into v_archived from public.clients where id = p_client_id for update;
  if not found then raise exception 'client not found' using errcode = 'P0002'; end if;
  if v_archived is not null then raise exception 'client_archived: already archived' using errcode = '55006'; end if;
  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.clients set archived_at = now(), archived_by = (select auth.uid()), archive_reason = btrim(p_reason), updated_at = now()
  where id = p_client_id;
  perform set_config('app.audit_reason', '', true);
end $$;

create function public.unarchive_client(p_client_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_archived timestamptz;
begin
  perform private.require_active_user();
  select archived_at into v_archived from public.clients where id = p_client_id for update;
  if not found then raise exception 'client not found' using errcode = 'P0002'; end if;
  if v_archived is null then raise exception 'client_not_archived: client is not archived' using errcode = '55006'; end if;
  update public.clients set archived_at = null, archived_by = null, archive_reason = null, updated_at = now()
  where id = p_client_id;
end $$;

-- ------------------------------------------------------- quotation RPCs
create function public.set_division_rules(
  p_division text, p_min_charge bigint default null, p_setup_charge bigint default null, p_min_margin_percent numeric default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_capability('settings.manage') then raise exception 'permission denied' using errcode = '42501'; end if;
  update public.division_rules set min_charge = p_min_charge, setup_charge = p_setup_charge,
    min_margin_percent = p_min_margin_percent, updated_at = now()
  where division = p_division;
  if not found then raise exception 'division not found' using errcode = 'P0002'; end if;
end $$;

-- Live warnings for an editable version, the stored ones for a sent version. Null when the version does not exist.
create function public.quotation_warnings(p_version_id uuid) returns text[]
language sql stable set search_path = '' as $$
  select case when v.frozen_at is not null then v.warnings else array_remove(array[
    case when v.total < r.min_charge then 'total_below_minimum' end,
    case when v.expected_margin * 100::numeric < r.min_margin_percent * v.total then 'margin_below_minimum' end,
    case when r.setup_charge > coalesce((select sum(l.line_total) from public.quotation_lines l
      where l.version_id = v.id and l.is_setup_charge), 0) then 'setup_charge_below_minimum' end
  ], null) end
  from public.quotation_versions v
  join public.quotations q on q.id = v.quotation_id
  join public.division_rules r on r.division = q.division
  where v.id = p_version_id
$$;

-- Locks the quotation so every change to it is serialised, and returns its row.
create function private.lock_quotation(p_quotation_id uuid) returns public.quotations
language plpgsql security definer set search_path = '' as $$
declare
  v_q public.quotations;
begin
  perform private.require_active_user();
  select * into v_q from public.quotations where id = p_quotation_id for update;
  if not found then raise exception 'quotation not found' using errcode = 'P0002'; end if;
  return v_q;
end $$;

-- Moves the state and carries the note into the audit log and the status history.
create function private.set_quotation_state(p_quotation_id uuid, p_state text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.audit_reason', coalesce(btrim(p_note), ''), true);
  update public.quotations set state = p_state, updated_at = now() where id = p_quotation_id;
  perform set_config('app.audit_reason', '', true);
end $$;

create function public.create_quotation(p_client_id uuid, p_division text, p_title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform private.require_active_user();
  insert into public.quotations (quotation_number, client_id, division)
  values (private.next_document_number('Q'), p_client_id, p_division) returning id into v_id;
  insert into public.quotation_versions (quotation_id, version_no, title) values (v_id, 1, btrim(p_title));
  return v_id;
end $$;

-- Replaces the whole header and all lines of the editable version. Omitted optional values are cleared.
create function public.save_quotation_draft(
  p_quotation_id uuid, p_client_id uuid, p_division text, p_title text, p_request_date date, p_lines jsonb,
  p_description text default null, p_valid_until date default null, p_assigned_to uuid default null,
  p_designer_id uuid default null, p_client_notes text default null, p_internal_notes text default null,
  p_discount_percent numeric default null, p_discount_fixed bigint default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_q public.quotations := private.lock_quotation(p_quotation_id);
  v_version uuid;
  v_subtotal bigint;
  v_cost bigint;
begin
  if v_q.state not in ('draft', 'preparing', 'internal_review') then
    raise exception 'version_frozen: create a new version to change a sent quotation' using errcode = '55006';
  end if;
  if coalesce(jsonb_typeof(p_lines), '') <> 'array' then
    raise exception 'lines_invalid: lines must be a JSON array' using errcode = '22023';
  end if;
  if num_nonnulls(p_discount_percent, p_discount_fixed) > 1 then
    raise exception 'discount_ambiguous: use a percent or a fixed discount, not both' using errcode = '22023';
  end if;
  select id into strict v_version from public.quotation_versions where quotation_id = p_quotation_id and frozen_at is null;

  update public.quotations set client_id = p_client_id, division = p_division, request_date = p_request_date,
    assigned_to = p_assigned_to, designer_id = p_designer_id, updated_at = now()
  where id = p_quotation_id;

  delete from public.quotation_lines where version_id = v_version;
  insert into public.quotation_lines (version_id, line_no, description, is_setup_charge, pricing_mode, unit_label,
    quantity, width_m, height_m, waste_percent, unit_price, expected_cost)
  select v_version, n, btrim(l ->> 'description'), coalesce((l ->> 'is_setup_charge')::boolean, false), l ->> 'pricing_mode',
    nullif(btrim(l ->> 'unit_label'), ''), (l ->> 'quantity')::numeric, (l ->> 'width_m')::numeric, (l ->> 'height_m')::numeric,
    coalesce((l ->> 'waste_percent')::numeric, 0), (l ->> 'unit_price')::bigint, (l ->> 'expected_cost')::bigint
  from jsonb_array_elements(p_lines) with ordinality t(l, n);

  select coalesce(sum(line_total), 0), coalesce(sum(expected_cost), 0) into v_subtotal, v_cost
  from public.quotation_lines where version_id = v_version;
  if p_discount_fixed > v_subtotal then
    raise exception 'discount_exceeds_subtotal: the discount is larger than the subtotal' using errcode = '23514';
  end if;

  update public.quotation_versions set title = btrim(p_title), description = nullif(btrim(p_description), ''),
    valid_until = p_valid_until, client_notes = nullif(btrim(p_client_notes), ''), internal_notes = nullif(btrim(p_internal_notes), ''),
    subtotal = v_subtotal, expected_cost = v_cost, discount_percent = p_discount_percent, discount_fixed = p_discount_fixed,
    updated_at = now()
  where id = v_version;
end $$;

-- Preparation states only. Every other state has its own function.
create function public.set_quotation_state(p_quotation_id uuid, p_state text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_q public.quotations := private.lock_quotation(p_quotation_id);
begin
  if v_q.state not in ('draft', 'preparing', 'internal_review') or p_state is null
    or p_state not in ('preparing', 'internal_review') or p_state = v_q.state then
    raise exception 'illegal_transition: % to %', v_q.state, p_state using errcode = '55006';
  end if;
  perform private.set_quotation_state(p_quotation_id, p_state);
end $$;

create function public.send_quotation(p_quotation_id uuid, p_warning_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_q public.quotations := private.lock_quotation(p_quotation_id);
  v_version uuid;
  v_warnings text[];
  v_reason text := nullif(btrim(p_warning_reason), '');
begin
  if v_q.state not in ('draft', 'preparing', 'internal_review') then
    raise exception 'illegal_transition: % to sent', v_q.state using errcode = '55006';
  end if;
  select id into strict v_version from public.quotation_versions where quotation_id = p_quotation_id and frozen_at is null;
  if not exists (select 1 from public.quotation_lines where version_id = v_version) then
    raise exception 'no_lines: a quotation needs at least one line' using errcode = '23514';
  end if;
  v_warnings := public.quotation_warnings(v_version);
  if cardinality(v_warnings) > 0 and v_reason is null then
    raise exception 'warning_reason_required: %', array_to_string(v_warnings, ',') using errcode = '23514';
  end if;
  update public.quotation_versions set warnings = v_warnings,
    warning_reason = case when cardinality(v_warnings) > 0 then v_reason end,
    frozen_at = now(), frozen_by = (select auth.uid()), updated_at = now()
  where id = v_version;
  perform private.set_quotation_state(p_quotation_id, 'sent', case when cardinality(v_warnings) > 0 then v_reason end);
end $$;

create function public.request_revision(p_quotation_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_quotation(p_quotation_id);
  if btrim(coalesce(p_note, '')) = '' then raise exception 'reason_required: a note is required' using errcode = '22023'; end if;
  perform private.set_quotation_state(p_quotation_id, 'revision_requested', p_note);
end $$;

create function public.reject_quotation(p_quotation_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_quotation(p_quotation_id);
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  perform private.set_quotation_state(p_quotation_id, 'rejected', p_reason);
end $$;

create function public.expire_quotation(p_quotation_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_quotation(p_quotation_id);
  perform private.set_quotation_state(p_quotation_id, 'expired');
end $$;

-- Copies the latest sent version into a new editable one. The old version stays as it was sent.
create function public.create_quotation_version(p_quotation_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_q public.quotations := private.lock_quotation(p_quotation_id);
  v_old public.quotation_versions;
  v_new uuid;
begin
  if v_q.state not in ('sent', 'revision_requested') then
    raise exception 'illegal_transition: no new version from state %', v_q.state using errcode = '55006';
  end if;
  select * into strict v_old from public.quotation_versions where quotation_id = p_quotation_id order by version_no desc limit 1;
  insert into public.quotation_versions (quotation_id, version_no, title, description, valid_until, client_notes, internal_notes,
    subtotal, expected_cost, discount_percent, discount_fixed)
  values (p_quotation_id, v_old.version_no + 1, v_old.title, v_old.description, v_old.valid_until, v_old.client_notes, v_old.internal_notes,
    v_old.subtotal, v_old.expected_cost, v_old.discount_percent, v_old.discount_fixed)
  returning id into v_new;
  insert into public.quotation_lines (version_id, line_no, description, is_setup_charge, pricing_mode, unit_label,
    quantity, width_m, height_m, waste_percent, unit_price, expected_cost)
  select v_new, line_no, description, is_setup_charge, pricing_mode, unit_label,
    quantity, width_m, height_m, waste_percent, unit_price, expected_cost
  from public.quotation_lines where version_id = v_old.id;
  perform private.set_quotation_state(p_quotation_id, 'preparing');
  return v_new;
end $$;

-- The approval record and the state change are one transaction. Returns the approval id.
create function public.accept_quotation(
  p_quotation_id uuid, p_channel text, p_contact_name text, p_approved_at timestamptz default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_q public.quotations := private.lock_quotation(p_quotation_id);
  v_approval uuid;
begin
  if v_q.state <> 'sent' then
    raise exception 'illegal_transition: % to accepted', v_q.state using errcode = '55006';
  end if;
  v_approval := private.record_client_approval('quotation', p_quotation_id, p_channel, p_contact_name, p_approved_at, p_note);
  update public.quotations set state = 'accepted', updated_at = now(), accepted_version_id = (
    select id from public.quotation_versions where quotation_id = p_quotation_id order by version_no desc limit 1)
  where id = p_quotation_id;
  return v_approval;
end $$;

-- --------------------------------------------------------------- views
create view public.clients_list with (security_invoker = true) as
select c.id, c.client_number, c.name, c.contact_name, c.phone, c.phone_alt, c.email, c.address, c.category, c.notes,
  c.first_interaction_on, c.name_search, c.contact_search, c.phone_normalized, c.phone_alt_normalized,
  c.archived_at, c.archive_reason, c.created_at, c.updated_at,
  s.quotation_count, s.open_quotation_count, s.accepted_quotation_count, s.rejected_quotation_count,
  greatest(c.updated_at, s.last_quotation_at) as last_activity_at
from public.clients c
cross join lateral (
  select count(*)::int as quotation_count,
    (count(*) filter (where q.state in ('draft', 'preparing', 'internal_review', 'sent', 'revision_requested')))::int as open_quotation_count,
    (count(*) filter (where q.state in ('accepted', 'converted')))::int as accepted_quotation_count,
    (count(*) filter (where q.state = 'rejected'))::int as rejected_quotation_count,
    max(q.updated_at) as last_quotation_at
  from public.quotations q where q.client_id = c.id
) s;

create view public.quotations_list with (security_invoker = true) as
select q.id, q.quotation_number, q.client_id, c.client_number, c.name as client_name, c.name_search as client_name_search,
  q.division, q.state, q.request_date, q.assigned_to, pa.display_name_ar as assigned_to_name,
  q.designer_id, pd.display_name_ar as designer_name, q.accepted_version_id,
  v.id as version_id, v.version_no, v.title, v.valid_until, v.subtotal, v.discount_amount, v.total,
  v.expected_cost, v.expected_margin, round(v.expected_margin * 100::numeric / nullif(v.total, 0), 2) as margin_percent,
  v.frozen_at as sent_at,
  coalesce(q.state in ('sent', 'revision_requested') and v.valid_until < (now() at time zone 'Africa/Cairo')::date, false) as validity_passed,
  q.created_at, q.updated_at
from public.quotations q
join public.clients c on c.id = q.client_id
join lateral (
  select * from public.quotation_versions x where x.quotation_id = q.id order by x.version_no desc limit 1
) v on true
left join public.profiles pa on pa.id = q.assigned_to
left join public.profiles pd on pd.id = q.designer_id;

-- An escaped "contains" pattern for LIKE.
create function private.like_pattern(p_text text) returns text
language sql immutable set search_path = '' as $$
  select '%' || regexp_replace(p_text, '([\\%_])', '\\\1', 'g') || '%'
$$;

-- Empty query returns everything. The API can filter, order and page the result.
create function public.search_clients(p_query text default null) returns setof public.clients_list
language plpgsql stable security definer set search_path = '' as $$
declare
  v_text text := private.like_pattern(public.normalize_arabic(coalesce(p_query, '')));
  v_phone text := case when p_query !~ '[[:alpha:]]' then private.like_pattern(public.normalize_phone(p_query)) end;
begin
  perform private.require_active_user();
  return query select * from public.clients_list c
    where c.name_search like v_text or c.contact_search like v_text or lower(c.client_number) like v_text
      or c.phone_normalized like v_phone or c.phone_alt_normalized like v_phone;
end $$;

create function public.search_quotations(p_query text default null) returns setof public.quotations_list
language plpgsql stable security definer set search_path = '' as $$
declare
  v_text text := private.like_pattern(public.normalize_arabic(coalesce(p_query, '')));
begin
  perform private.require_active_user();
  return query select * from public.quotations_list q
    where q.client_name_search like v_text or lower(q.quotation_number) like v_text or public.normalize_arabic(q.title) like v_text;
end $$;

-- -------------------------------------------------------------- access
alter table public.clients enable row level security;
alter table public.division_rules enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_versions enable row level security;
alter table public.quotation_lines enable row level security;
alter table public.client_approvals enable row level security;
alter table public.quotation_status_history enable row level security;

create policy clients_read on public.clients for select to authenticated using (public.is_active_user());
create policy division_rules_read on public.division_rules for select to authenticated using (public.is_active_user());
create policy quotations_read on public.quotations for select to authenticated using (public.is_active_user());
create policy quotation_versions_read on public.quotation_versions for select to authenticated using (public.is_active_user());
create policy quotation_lines_read on public.quotation_lines for select to authenticated using (public.is_active_user());
create policy client_approvals_read on public.client_approvals for select to authenticated using (public.is_active_user());
create policy quotation_status_history_read on public.quotation_status_history for select to authenticated using (public.is_active_user());

grant select on public.clients, public.division_rules, public.quotations, public.quotation_versions, public.quotation_lines,
  public.client_approvals, public.quotation_status_history, public.clients_list, public.quotations_list to authenticated;

revoke execute on function private.require_active_user(), private.guard_quotation(), private.log_quotation_state(),
  private.guard_quotation_version(), private.guard_quotation_line(), private.like_pattern(text),
  private.record_client_approval(text, uuid, text, text, timestamptz, text), private.lock_quotation(uuid),
  private.set_quotation_state(uuid, text, text) from public;

revoke execute on function
  public.normalize_arabic(text), public.normalize_phone(text),
  public.create_client(text, text, text, text, text, text, text, text, date),
  public.update_client(uuid, text, text, text, text, text, text, text, text, date),
  public.archive_client(uuid, text), public.unarchive_client(uuid),
  public.set_division_rules(text, bigint, bigint, numeric), public.quotation_warnings(uuid),
  public.create_quotation(uuid, text, text),
  public.save_quotation_draft(uuid, uuid, text, text, date, jsonb, text, date, uuid, uuid, text, text, numeric, bigint),
  public.set_quotation_state(uuid, text), public.send_quotation(uuid, text), public.request_revision(uuid, text),
  public.reject_quotation(uuid, text), public.expire_quotation(uuid), public.create_quotation_version(uuid),
  public.accept_quotation(uuid, text, text, timestamptz, text),
  public.search_clients(text), public.search_quotations(text)
from public;
grant execute on function
  public.normalize_arabic(text), public.normalize_phone(text),
  public.create_client(text, text, text, text, text, text, text, text, date),
  public.update_client(uuid, text, text, text, text, text, text, text, text, date),
  public.archive_client(uuid, text), public.unarchive_client(uuid),
  public.set_division_rules(text, bigint, bigint, numeric), public.quotation_warnings(uuid),
  public.create_quotation(uuid, text, text),
  public.save_quotation_draft(uuid, uuid, text, text, date, jsonb, text, date, uuid, uuid, text, text, numeric, bigint),
  public.set_quotation_state(uuid, text), public.send_quotation(uuid, text), public.request_revision(uuid, text),
  public.reject_quotation(uuid, text), public.expire_quotation(uuid), public.create_quotation_version(uuid),
  public.accept_quotation(uuid, text, text, timestamptz, text),
  public.search_clients(text), public.search_quotations(text)
to authenticated;
