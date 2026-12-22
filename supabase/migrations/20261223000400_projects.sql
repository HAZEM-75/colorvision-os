-- Batch A, part 3: projects, frozen contracts, change orders, job templates, global search.
-- Contract: docs/contracts/projects.md
-- Lock order: quotation, then project, then change order. Money is bigint piasters.

-- ------------------------------------------------------------ projects
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  project_number text not null unique,
  client_id uuid not null references public.clients (id) on delete restrict,
  quotation_id uuid not null unique references public.quotations (id) on delete restrict,
  division text not null references public.division_rules (division) on delete restrict,
  title text not null constraint projects_title_required check (btrim(title) <> ''),
  title_search text generated always as (public.normalize_arabic(title)) stored,
  description text,
  deadline date,
  priority text not null default 'normal' constraint projects_priority check (priority in ('low', 'normal', 'high', 'urgent')),
  coordinator_id uuid references public.profiles (id) on delete restrict,
  designer_id uuid references public.profiles (id) on delete restrict,
  execution_employee_id uuid references public.profiles (id) on delete restrict,
  client_requirements text,
  technical_specs text,
  notes text,
  lifecycle text not null default 'active'
    check (lifecycle in ('active', 'completed', 'closed_with_exception', 'cancelled')),
  lifecycle_reason text,
  lifecycle_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  updated_at timestamptz not null default now(),
  constraint projects_lifecycle_reason check (
    lifecycle in ('active', 'completed') or btrim(coalesce(lifecycle_reason, '')) <> '')
);
create index projects_client_idx on public.projects (client_id);

-- The contract as the client approved it: a copy of the accepted version and its lines.
create table public.project_contracts (
  project_id uuid primary key references public.projects (id) on delete restrict,
  quotation_id uuid not null,
  version_id uuid not null,
  version_no int not null,
  approval_id uuid not null references public.client_approvals (id) on delete restrict,
  title text not null,
  description text,
  client_notes text,
  subtotal bigint not null,
  discount_percent numeric,
  discount_fixed bigint,
  discount_amount bigint not null,
  total bigint not null,
  expected_cost bigint not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  foreign key (quotation_id, version_id) references public.quotation_versions (quotation_id, id) on delete restrict,
  constraint project_contracts_total check (total = subtotal - discount_amount and total >= 0)
);

create table public.project_contract_lines (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.project_contracts (project_id) on delete restrict,
  line_no int not null,
  description text not null,
  is_setup_charge boolean not null,
  pricing_mode text not null,
  unit_label text,
  quantity numeric not null,
  width_m numeric,
  height_m numeric,
  waste_percent numeric not null,
  unit_price bigint not null,
  expected_cost bigint not null,
  billable_quantity numeric not null,
  line_total bigint not null,
  unique (project_id, line_no)
);

-- ------------------------------------------------------- change orders
create table public.change_orders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete restrict,
  change_no int not null check (change_no > 0),
  change_number text not null generated always as ('CO-' || change_no::text) stored,
  description text not null constraint change_orders_description_required check (btrim(description) <> ''),
  -- Negative for a scope reduction. The bound keeps the sums inside bigint.
  amount_delta bigint not null constraint change_orders_amount_range
    check (amount_delta between -1000000000000000 and 1000000000000000),
  expected_cost_delta bigint not null constraint change_orders_cost_range
    check (expected_cost_delta between -1000000000000000 and 1000000000000000),
  state text not null default 'pending' check (state in ('pending', 'approved', 'rejected')),
  approval_id uuid unique references public.client_approvals (id) on delete restrict,
  reject_reason text,
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  unique (project_id, change_no),
  constraint change_orders_decision check (
    (state = 'approved') = (approval_id is not null)
    and (state = 'rejected') = (reject_reason is not null and btrim(reject_reason) <> '')
    and (state = 'pending') = (decided_at is null))
);
create unique index client_approvals_one_per_change_order on public.client_approvals (entity_id) where entity_type = 'change_order';

-- ------------------------------------------------------------ activity
create table public.project_activity (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects (id) on delete restrict,
  event text not null check (event in ('project_created', 'lifecycle_changed', 'change_order_created',
    'change_order_approved', 'change_order_rejected')),
  change_order_id uuid references public.change_orders (id) on delete restrict,
  from_state text,
  to_state text not null,
  note text,
  actor_id uuid references public.profiles (id) on delete restrict default auth.uid(),
  created_at timestamptz not null default clock_timestamp()
);
create index project_activity_project_idx on public.project_activity (project_id, id);

-- ------------------------------------------------------- job templates
create table public.job_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null constraint job_templates_name_required check (btrim(name) <> ''),
  division text references public.division_rules (division) on delete restrict,
  description text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  updated_at timestamptz not null default now()
);

create table public.job_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.job_templates (id) on delete restrict,
  item_no int not null check (item_no > 0),
  kind text not null constraint job_template_items_kind check (kind in ('design', 'printing', 'execution', 'general')),
  title text not null constraint job_template_items_title_required check (btrim(title) <> ''),
  photo_labels text[] not null default '{}',
  unique (template_id, item_no)
);

create table public.job_template_cost_lines (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.job_template_items (id) on delete cascade,
  line_no int not null check (line_no > 0),
  description text not null constraint job_template_cost_lines_description_required check (btrim(description) <> ''),
  quantity numeric not null constraint job_template_cost_lines_quantity
    check (quantity > 0 and quantity <= 1000000000 and quantity = round(quantity, 3)),
  unit_label text,
  unit_price bigint not null constraint job_template_cost_lines_unit_price check (unit_price >= 0),
  -- The day the price was true. Always shown next to the price (SPEC, Templates).
  price_date date not null,
  unique (item_id, line_no)
);

-- -------------------------------------------------------------- guards
-- These hold for every writer, including later migrations and the table owner.
create function private.guard_project() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.lifecycle <> 'active' or not exists (
      select 1 from public.quotations q where q.id = new.quotation_id and q.state = 'accepted'
        and q.client_id = new.client_id and q.division = new.division) then
      raise exception 'illegal_transition: a project comes only from an accepted quotation' using errcode = '55006';
    end if;
    return new;
  end if;
  if (new.id, new.project_number, new.client_id, new.quotation_id, new.division, new.created_at, new.created_by)
    is distinct from (old.id, old.project_number, old.client_id, old.quotation_id, old.division, old.created_at, old.created_by) then
    raise exception 'project_locked: the identity of a project cannot change' using errcode = '55006';
  end if;
  -- Cancelled is final. A completed or closed project can be reopened.
  if new.lifecycle <> old.lifecycle and not (case old.lifecycle
      when 'active' then true
      when 'completed' then new.lifecycle = 'active'
      when 'closed_with_exception' then new.lifecycle = 'active'
      else false end) then
    raise exception 'illegal_transition: % to %', old.lifecycle, new.lifecycle using errcode = '55006';
  end if;
  return new;
end $$;
create trigger projects_guard before insert or update on public.projects
  for each row execute function private.guard_project();
create trigger projects_no_delete before delete on public.projects
  for each row execute function private.forbid_mutation();

-- The snapshot can be written only while the quotation is still 'accepted', that is inside the conversion.
-- 'converted' is final, so nothing can be added, changed or removed afterwards.
create function private.guard_contract() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and exists (
    select 1 from public.projects p join public.quotations q on q.id = p.quotation_id
    where p.id = new.project_id and q.state = 'accepted') then
    return new;
  end if;
  raise exception 'contract_locked: a contract cannot change after conversion, use a change order' using errcode = '55006';
end $$;
create trigger project_contracts_guard before insert or update or delete on public.project_contracts
  for each row execute function private.guard_contract();
create trigger project_contract_lines_guard before insert or update or delete on public.project_contract_lines
  for each row execute function private.guard_contract();

-- What the client approves is what was written: the content never changes, only the decision is added, once.
create function private.guard_change_order() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.state <> 'pending' then
      raise exception 'illegal_transition: a change order starts as pending' using errcode = '55006';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' or old.state <> 'pending'
    or (new.id, new.project_id, new.change_no, new.description, new.amount_delta, new.expected_cost_delta, new.created_at, new.created_by)
      is distinct from (old.id, old.project_id, old.change_no, old.description, old.amount_delta, old.expected_cost_delta, old.created_at, old.created_by)
  then
    raise exception 'change_order_locked: a change order cannot be edited or deleted' using errcode = '55006';
  end if;
  if new.state = 'approved' and not exists (
    select 1 from public.client_approvals a
    where a.id = new.approval_id and a.entity_type = 'change_order' and a.entity_id = new.id) then
    raise exception 'approval_required: approval needs a client approval record' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger change_orders_guard before insert or update or delete on public.change_orders
  for each row execute function private.guard_change_order();

create trigger project_activity_no_change before update or delete on public.project_activity
  for each row execute function private.forbid_mutation();

-- Written by triggers, so no code path can change a state without leaving a line.
create function private.log_project_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'projects' then
    if tg_op = 'INSERT' then
      insert into public.project_activity (project_id, event, to_state) values (new.id, 'project_created', new.lifecycle);
    elsif new.lifecycle <> old.lifecycle then
      insert into public.project_activity (project_id, event, from_state, to_state, note)
      values (new.id, 'lifecycle_changed', old.lifecycle, new.lifecycle, new.lifecycle_reason);
    end if;
  elsif tg_op = 'INSERT' then
    insert into public.project_activity (project_id, event, change_order_id, to_state)
    values (new.project_id, 'change_order_created', new.id, new.state);
  elsif new.state <> old.state then
    insert into public.project_activity (project_id, event, change_order_id, from_state, to_state, note)
    values (new.project_id, 'change_order_' || new.state, new.id, old.state, new.state, new.reject_reason);
  end if;
  return null;
end $$;
create trigger projects_activity after insert or update on public.projects
  for each row execute function private.log_project_activity();
create trigger change_orders_activity after insert or update on public.change_orders
  for each row execute function private.log_project_activity();

do $$
declare t text;
begin
  foreach t in array array['projects', 'change_orders', 'job_templates', 'job_template_items', 'job_template_cost_lines'] loop
    execute format('create trigger %I after insert or update or delete on public.%I
      for each row execute function private.audit_row_change(''id'')', t || '_audit', t);
  end loop;
  -- The lines are an immutable copy of an immutable version, so the header row is enough in the audit log.
  create trigger project_contracts_audit after insert on public.project_contracts
    for each row execute function private.audit_row_change('project_id');
  foreach t in array array['projects', 'project_contracts', 'project_contract_lines', 'change_orders', 'project_activity'] loop
    execute format('create trigger %I before truncate on public.%I
      for each statement execute function private.forbid_mutation()', t || '_no_truncate', t);
  end loop;
end $$;

-- -------------------------------------------------------------- ledger
-- Nothing was ever posted outside local tests, so the constraints are added and checked in one step.
alter table public.journal_lines
  add constraint journal_lines_client_fk foreign key (client_id) references public.clients (id) on delete restrict,
  add constraint journal_lines_project_fk foreign key (project_id) references public.projects (id) on delete restrict;

-- --------------------------------------------------------------- views
create view public.project_contract_value with (security_invoker = true) as
select c.project_id, c.total as original_value, s.approved_total, s.pending_total,
  (c.total + s.approved_total)::bigint as current_value
from public.project_contracts c
cross join lateral (
  select coalesce(sum(o.amount_delta) filter (where o.state = 'approved'), 0)::bigint as approved_total,
    coalesce(sum(o.amount_delta) filter (where o.state = 'pending'), 0)::bigint as pending_total
  from public.change_orders o where o.project_id = c.project_id
) s;

create view public.projects_list with (security_invoker = true) as
select p.id, p.project_number, p.title, p.title_search, p.client_id, c.client_number, c.name as client_name,
  c.name_search as client_name_search, p.quotation_id, q.quotation_number, p.division, p.priority, p.deadline,
  coalesce(p.lifecycle = 'active' and p.deadline < (now() at time zone 'Africa/Cairo')::date, false) as is_overdue,
  p.lifecycle, p.coordinator_id, pc.display_name_ar as coordinator_name, p.designer_id, pd.display_name_ar as designer_name,
  p.execution_employee_id, pe.display_name_ar as execution_employee_name,
  v.current_value, p.created_at, p.updated_at
from public.projects p
join public.clients c on c.id = p.client_id
join public.quotations q on q.id = p.quotation_id
join public.project_contract_value v on v.project_id = p.id
left join public.profiles pc on pc.id = p.coordinator_id
left join public.profiles pd on pd.id = p.designer_id
left join public.profiles pe on pe.id = p.execution_employee_id;

-- -------------------------------------------------------- project RPCs
-- The quotation lock serialises conversions: the second caller waits, then sees 'converted'.
create function public.convert_quotation_to_project(p_quotation_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_q public.quotations := private.lock_quotation(p_quotation_id);
  v_version public.quotation_versions;
  v_approval uuid;
  v_id uuid;
begin
  if v_q.state = 'converted' then
    raise exception 'already_converted: this quotation already has a project' using errcode = '55006';
  elsif v_q.state <> 'accepted' then
    raise exception 'illegal_transition: % to converted', v_q.state using errcode = '55006';
  end if;
  select * into strict v_version from public.quotation_versions where id = v_q.accepted_version_id;
  select id into strict v_approval from public.client_approvals where entity_type = 'quotation' and entity_id = v_q.id;

  insert into public.projects (project_number, client_id, quotation_id, division, title, description, coordinator_id, designer_id)
  values (private.next_document_number('CV'), v_q.client_id, v_q.id, v_q.division, v_version.title, v_version.description,
    v_q.assigned_to, v_q.designer_id)
  returning id into v_id;

  insert into public.project_contracts (project_id, quotation_id, version_id, version_no, approval_id, title, description, client_notes,
    subtotal, discount_percent, discount_fixed, discount_amount, total, expected_cost)
  values (v_id, v_q.id, v_version.id, v_version.version_no, v_approval, v_version.title, v_version.description, v_version.client_notes,
    v_version.subtotal, v_version.discount_percent, v_version.discount_fixed, v_version.discount_amount, v_version.total, v_version.expected_cost);

  insert into public.project_contract_lines (project_id, line_no, description, is_setup_charge, pricing_mode, unit_label,
    quantity, width_m, height_m, waste_percent, unit_price, expected_cost, billable_quantity, line_total)
  select v_id, line_no, description, is_setup_charge, pricing_mode, unit_label,
    quantity, width_m, height_m, waste_percent, unit_price, expected_cost, billable_quantity, line_total
  from public.quotation_lines where version_id = v_version.id;

  perform private.set_quotation_state(v_q.id, 'converted');
  return v_id;
end $$;

-- Every write to a project or its change orders starts here, so they are serialised per project.
create function private.lock_project(p_project_id uuid, p_must_be_active boolean) returns public.projects
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.projects;
begin
  perform private.require_active_user();
  select * into v_p from public.projects where id = p_project_id for update;
  if not found then raise exception 'project not found' using errcode = 'P0002'; end if;
  if p_must_be_active and v_p.lifecycle <> 'active' then
    raise exception 'project_not_active: the project is %', v_p.lifecycle using errcode = '55006';
  end if;
  return v_p;
end $$;

-- Replaces all editable details. Omitted optional values are cleared. The contract is not touched.
create function public.update_project(
  p_project_id uuid, p_title text, p_description text default null, p_deadline date default null, p_priority text default 'normal',
  p_coordinator_id uuid default null, p_designer_id uuid default null, p_execution_employee_id uuid default null,
  p_client_requirements text default null, p_technical_specs text default null, p_notes text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_project(p_project_id, true);
  update public.projects set title = btrim(p_title), description = nullif(btrim(p_description), ''), deadline = p_deadline,
    priority = p_priority, coordinator_id = p_coordinator_id, designer_id = p_designer_id,
    execution_employee_id = p_execution_employee_id, client_requirements = nullif(btrim(p_client_requirements), ''),
    technical_specs = nullif(btrim(p_technical_specs), ''), notes = nullif(btrim(p_notes), ''), updated_at = now()
  where id = p_project_id;
end $$;

-- Every move needs a reason except completing.
create function public.set_project_lifecycle(p_project_id uuid, p_to text, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.projects := private.lock_project(p_project_id, false);
  v_reason text := nullif(btrim(p_reason), '');
begin
  if 'closed_with_exception' in (p_to, v_p.lifecycle) then
    perform private.require_capability('project.close_exception');
  end if;
  if p_to is null or p_to = v_p.lifecycle or v_p.lifecycle = 'cancelled' then
    raise exception 'illegal_transition: % to %', v_p.lifecycle, p_to using errcode = '55006';
  end if;
  if v_reason is null and p_to <> 'completed' then
    raise exception 'reason_required: a reason is required' using errcode = '22023';
  end if;
  perform set_config('app.audit_reason', coalesce(v_reason, ''), true);
  update public.projects set lifecycle = p_to, lifecycle_reason = v_reason, lifecycle_changed_at = now(), updated_at = now()
  where id = p_project_id;
  perform set_config('app.audit_reason', '', true);
end $$;

-- --------------------------------------------------- change order RPCs
create function public.create_change_order(
  p_project_id uuid, p_description text, p_amount_delta bigint, p_expected_cost_delta bigint
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform private.lock_project(p_project_id, true);
  insert into public.change_orders (project_id, change_no, description, amount_delta, expected_cost_delta)
  values (p_project_id, (select coalesce(max(change_no), 0) + 1 from public.change_orders where project_id = p_project_id),
    btrim(p_description), p_amount_delta, p_expected_cost_delta)
  returning id into v_id;
  return v_id;
end $$;

-- Locks the project, then the change order, and requires it to be undecided.
create function private.lock_change_order(p_id uuid, p_to text) returns public.change_orders
language plpgsql security definer set search_path = '' as $$
declare
  v_o public.change_orders;
begin
  perform private.require_active_user();
  select * into v_o from public.change_orders where id = p_id;
  if not found then raise exception 'change order not found' using errcode = 'P0002'; end if;
  -- A change order of a closed project can still be rejected, but not approved.
  perform private.lock_project(v_o.project_id, p_to = 'approved');
  select * into v_o from public.change_orders where id = p_id for update;
  if v_o.state <> 'pending' then
    raise exception 'illegal_transition: % to %', v_o.state, p_to using errcode = '55006';
  end if;
  return v_o;
end $$;

-- The approval record and the state change are one transaction. Returns the approval id.
create function public.approve_change_order(
  p_id uuid, p_channel text, p_contact_name text, p_approved_at timestamptz default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_o public.change_orders := private.lock_change_order(p_id, 'approved');
  v_approval uuid;
begin
  if (select current_value from public.project_contract_value where project_id = v_o.project_id) + v_o.amount_delta < 0 then
    raise exception 'contract_value_negative: the contract value cannot go below zero' using errcode = '23514';
  end if;
  v_approval := private.record_client_approval('change_order', p_id, p_channel, p_contact_name, p_approved_at, p_note);
  update public.change_orders set state = 'approved', approval_id = v_approval, decided_at = now(), decided_by = (select auth.uid())
  where id = p_id;
  return v_approval;
end $$;

create function public.reject_change_order(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_change_order(p_id, 'rejected');
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.change_orders set state = 'rejected', reject_reason = btrim(p_reason), decided_at = now(), decided_by = (select auth.uid())
  where id = p_id;
  perform set_config('app.audit_reason', '', true);
end $$;

-- ------------------------------------------------------- template RPCs
-- Replaces all items and cost lines of a template.
create function private.write_template_items(p_template_id uuid, p_items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_item jsonb;
  v_no int := 0;
  v_id uuid;
begin
  if coalesce(jsonb_typeof(p_items), '') <> 'array' then
    raise exception 'items_invalid: items must be a JSON array' using errcode = '22023';
  end if;
  delete from public.job_template_items where template_id = p_template_id;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_no := v_no + 1;
    if jsonb_typeof(coalesce(v_item -> 'photo_labels', '[]')) <> 'array' or jsonb_typeof(coalesce(v_item -> 'cost_lines', '[]')) <> 'array' then
      raise exception 'items_invalid: photo_labels and cost_lines must be arrays' using errcode = '22023';
    end if;
    insert into public.job_template_items (template_id, item_no, kind, title, photo_labels)
    values (p_template_id, v_no, v_item ->> 'kind', btrim(v_item ->> 'title'), array(
      select btrim(l) from jsonb_array_elements_text(coalesce(v_item -> 'photo_labels', '[]')) with ordinality t(l, n)
      where btrim(l) <> '' order by n))
    returning id into v_id;
    insert into public.job_template_cost_lines (item_id, line_no, description, quantity, unit_label, unit_price, price_date)
    select v_id, n, btrim(l ->> 'description'), (l ->> 'quantity')::numeric, nullif(btrim(l ->> 'unit_label'), ''),
      (l ->> 'unit_price')::bigint, (l ->> 'price_date')::date
    from jsonb_array_elements(coalesce(v_item -> 'cost_lines', '[]')) with ordinality t(l, n);
  end loop;
end $$;

create function public.create_job_template(p_name text, p_items jsonb, p_division text default null, p_description text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform private.require_active_user();
  insert into public.job_templates (name, division, description)
  values (btrim(p_name), p_division, nullif(btrim(p_description), '')) returning id into v_id;
  perform private.write_template_items(v_id, p_items);
  return v_id;
end $$;

create function public.update_job_template(
  p_template_id uuid, p_name text, p_items jsonb, p_division text default null, p_description text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_archived timestamptz;
begin
  perform private.require_active_user();
  select archived_at into v_archived from public.job_templates where id = p_template_id for update;
  if not found then raise exception 'template not found' using errcode = 'P0002'; end if;
  if v_archived is not null then raise exception 'template_archived: restore the template first' using errcode = '55006'; end if;
  update public.job_templates set name = btrim(p_name), division = p_division, description = nullif(btrim(p_description), ''),
    updated_at = now() where id = p_template_id;
  perform private.write_template_items(p_template_id, p_items);
end $$;

create function public.archive_job_template(p_template_id uuid, p_archived boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_active_user();
  update public.job_templates set archived_at = case when p_archived then coalesce(archived_at, now()) end, updated_at = now()
  where id = p_template_id;
  if not found then raise exception 'template not found' using errcode = 'P0002'; end if;
end $$;

-- ------------------------------------------------------- global search
-- Rank: 3 = exact number or phone, 2.5 = project found by its quotation number,
-- 1 to 2 = text or number contains the query, 0.4 to 1 = similar spelling.
-- shortcut: scans clients, quotations and projects, move to indexed branches when a search takes over 200 ms.
create function public.global_search(p_query text, p_limit int default 20)
returns table (kind text, id uuid, label text, sublabel text, is_archived boolean, rank real)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_q text := public.normalize_arabic(coalesce(p_query, ''));
  v_like text := private.like_pattern(v_q);
  v_phone text := case when v_q ~ '^[0-9+() .-]+$' then public.normalize_phone(v_q) end;
begin
  perform private.require_active_user();
  if v_q = '' then return; end if;
  return query
    with docs as (
      select 'client' as kind, 1 as kind_order, c.id, c.name as label, concat_ws(' · ', c.client_number, c.phone) as sublabel,
        c.archived_at is not null as is_archived, lower(c.client_number) as code, null::text as ref,
        c.name_search as main, coalesce(c.contact_search, '') as other, c.phone_normalized as phone_1, c.phone_alt_normalized as phone_2
      from public.clients c
      union all
      select 'project', 2, p.id, p.title, concat_ws(' · ', p.project_number, p.client_name), false, lower(p.project_number),
        lower(p.quotation_number), p.title_search, p.client_name_search, null, null
      from public.projects_list p
      union all
      select 'quotation', 3, q.id, q.title, concat_ws(' · ', q.quotation_number, q.client_name), false, lower(q.quotation_number),
        null, public.normalize_arabic(q.title), q.client_name_search, null, null
      from public.quotations_list q
    ), scored as (
      select d.*, case
        when d.code = v_q or d.phone_1 = v_phone or d.phone_2 = v_phone then 3
        when d.ref = v_q then 2.5
        when d.main like v_like or d.other like v_like or d.code like v_like
          or d.phone_1 like private.like_pattern(v_phone) or d.phone_2 like private.like_pattern(v_phone)
          then 1 + greatest(extensions.similarity(v_q, d.main), extensions.similarity(v_q, d.other))
        else greatest(extensions.word_similarity(v_q, d.main), extensions.word_similarity(v_q, d.other))
      end::real as rank
      from docs d
    )
    select s.kind, s.id, s.label, s.sublabel, s.is_archived, s.rank from scored s
    where s.rank >= 0.4::real
    order by s.rank desc, s.kind_order, s.label, s.id
    limit greatest(1, least(coalesce(p_limit, 20), 100));
end $$;

-- -------------------------------------------------------------- access
alter table public.projects enable row level security;
alter table public.project_contracts enable row level security;
alter table public.project_contract_lines enable row level security;
alter table public.change_orders enable row level security;
alter table public.project_activity enable row level security;
alter table public.job_templates enable row level security;
alter table public.job_template_items enable row level security;
alter table public.job_template_cost_lines enable row level security;

create policy projects_read on public.projects for select to authenticated using (public.is_active_user());
create policy project_contracts_read on public.project_contracts for select to authenticated using (public.is_active_user());
create policy project_contract_lines_read on public.project_contract_lines for select to authenticated using (public.is_active_user());
create policy change_orders_read on public.change_orders for select to authenticated using (public.is_active_user());
create policy project_activity_read on public.project_activity for select to authenticated using (public.is_active_user());
create policy job_templates_read on public.job_templates for select to authenticated using (public.is_active_user());
create policy job_template_items_read on public.job_template_items for select to authenticated using (public.is_active_user());
create policy job_template_cost_lines_read on public.job_template_cost_lines for select to authenticated using (public.is_active_user());

grant select on public.projects, public.project_contracts, public.project_contract_lines, public.change_orders, public.project_activity,
  public.job_templates, public.job_template_items, public.job_template_cost_lines,
  public.project_contract_value, public.projects_list to authenticated;

revoke execute on function private.guard_project(), private.guard_contract(), private.guard_change_order(),
  private.log_project_activity(), private.lock_project(uuid, boolean), private.lock_change_order(uuid, text),
  private.write_template_items(uuid, jsonb) from public;

revoke execute on function
  public.convert_quotation_to_project(uuid),
  public.update_project(uuid, text, text, date, text, uuid, uuid, uuid, text, text, text),
  public.set_project_lifecycle(uuid, text, text),
  public.create_change_order(uuid, text, bigint, bigint),
  public.approve_change_order(uuid, text, text, timestamptz, text), public.reject_change_order(uuid, text),
  public.create_job_template(text, jsonb, text, text), public.update_job_template(uuid, text, jsonb, text, text),
  public.archive_job_template(uuid, boolean), public.global_search(text, int)
from public;
grant execute on function
  public.convert_quotation_to_project(uuid),
  public.update_project(uuid, text, text, date, text, uuid, uuid, uuid, text, text, text),
  public.set_project_lifecycle(uuid, text, text),
  public.create_change_order(uuid, text, bigint, bigint),
  public.approve_change_order(uuid, text, text, timestamptz, text), public.reject_change_order(uuid, text),
  public.create_job_template(text, jsonb, text, text), public.update_job_template(uuid, text, jsonb, text, text),
  public.archive_job_template(uuid, boolean), public.global_search(text, int)
to authenticated;
