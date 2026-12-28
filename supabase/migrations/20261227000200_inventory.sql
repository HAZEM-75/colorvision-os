-- Overnight part 3: inventory (SPEC 4 "Inventory", SPEC 5 posting rules). Contract: docs/contracts/inventory.md
-- Stock is quantities and values per material, changed only by append-only movements. Ledger 1200 always equals the stock value.

-- ================================================================ materials and units
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  material_number text not null unique,
  name text not null constraint materials_name_required check (btrim(name) <> ''),
  name_search text generated always as (public.normalize_arabic(name)) stored,
  base_unit text not null constraint materials_base_unit_required check (btrim(base_unit) <> ''),
  min_level numeric(18,3) not null default 0 check (min_level >= 0),
  location text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid()
);
create unique index materials_name_key on public.materials (name_search);

-- One unit of this kind is `factor` base units. The base unit itself is on the material.
create table public.material_units (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials (id) on delete restrict,
  name text not null constraint material_units_name_required check (btrim(name) <> ''),
  factor numeric(18,6) not null check (factor > 0),
  created_at timestamptz not null default now(),
  unique (material_id, name)
);

-- What is on hand. Changed only by private.stock_move, in the same transaction as the movement.
create table public.stock_levels (
  material_id uuid primary key references public.materials (id) on delete restrict,
  quantity numeric(18,3) not null default 0 constraint stock_levels_not_negative check (quantity >= 0),
  value bigint not null default 0 constraint stock_levels_value_not_negative check (value >= 0),
  constraint stock_levels_zero_is_zero check (quantity > 0 or value = 0)
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique, -- the order in which the movements of a material were processed
  material_id uuid not null references public.materials (id) on delete restrict,
  kind text not null check (kind in ('opening', 'purchase', 'issue', 'return', 'adjustment', 'waste', 'transfer')),
  movement_date date not null,
  quantity numeric(18,3) not null,            -- base units, signed
  value bigint not null,                      -- piasters, signed like the quantity
  unit_cost numeric(18,4),                    -- average cost per base unit after the movement
  quantity_after numeric(18,3) not null,
  value_after bigint not null,
  project_id uuid references public.projects (id) on delete restrict,
  document_id uuid references public.money_documents (id) on delete restrict,
  document_line_id uuid references public.money_document_lines (id) on delete restrict,
  opening_id uuid,                            -- set while the opening balances document is being created, so no foreign key check before it exists
  return_of uuid references public.stock_movements (id) on delete restrict,
  reverses uuid references public.stock_movements (id) on delete restrict,
  from_location text,
  to_location text,
  reason text,
  note text,
  request_id uuid unique,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  constraint stock_movements_value_sign check (value = 0 or sign(value) = sign(quantity)),
  constraint stock_movements_transfer check ((kind = 'transfer') = (quantity = 0 and value = 0)),
  constraint stock_movements_kind_sign check (reverses is not null or case kind
    when 'opening' then quantity > 0 when 'purchase' then quantity > 0 when 'return' then quantity > 0
    when 'issue' then quantity < 0 when 'waste' then quantity < 0 else true end),
  constraint stock_movements_return_of check ((kind = 'return') = (return_of is not null)),
  constraint stock_movements_issue_needs_project check (kind <> 'issue' or project_id is not null),
  constraint stock_movements_reason check (kind not in ('adjustment', 'waste') or reverses is not null or btrim(coalesce(reason, '')) <> '' or project_id is not null)
);
create index stock_movements_material_idx on public.stock_movements (material_id, seq);
create index stock_movements_project_idx on public.stock_movements (project_id) where project_id is not null;
create index stock_movements_document_idx on public.stock_movements (document_id) where document_id is not null;
create index stock_movements_opening_idx on public.stock_movements (opening_id) where opening_id is not null;
create unique index stock_movements_one_reversal on public.stock_movements (reverses) where reverses is not null;

create trigger stock_movements_no_change before update or delete on public.stock_movements
  for each row execute function private.forbid_mutation();
create trigger stock_movements_no_truncate before truncate on public.stock_movements
  for each statement execute function private.forbid_mutation();

-- A claim against a supplier for rejected printing. It records the claim, the ledger changes when a credit note arrives.
create table public.supplier_claims (
  id uuid primary key default gen_random_uuid(),
  claim_number text not null unique,
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  work_item_id uuid references public.work_items (id) on delete restrict,
  rejected_quantity numeric(14,3) not null check (rejected_quantity > 0),
  amount bigint check (amount is null or amount between 0 and 1000000000000000),
  description text not null check (btrim(description) <> ''),
  state text not null default 'open' check (state in ('open', 'settled', 'cancelled')),
  closed_at timestamptz,
  closed_by uuid references public.profiles (id) on delete restrict,
  closing_note text,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  constraint supplier_claims_closing check ((state = 'open') = (closed_at is null))
);

do $$
declare t text;
begin
  foreach t in array array['materials', 'material_units', 'supplier_claims'] loop
    execute format('create trigger %I after insert or update on public.%I
      for each row execute function private.audit_row_change(''id'')', t || '_audit', t);
    execute format('create trigger %I before delete on public.%I
      for each row execute function private.forbid_mutation()', t || '_no_delete', t);
  end loop;
end $$;

-- ================================================================ access
alter table public.materials enable row level security;
alter table public.material_units enable row level security;
alter table public.stock_levels enable row level security;
alter table public.stock_movements enable row level security;
alter table public.supplier_claims enable row level security;
create policy materials_read on public.materials for select to authenticated using (public.has_capability('finance.view')
  or public.has_capability('finance.post') or public.has_capability('inventory.adjust'));
create policy material_units_read on public.material_units for select to authenticated using (public.has_capability('finance.view')
  or public.has_capability('finance.post') or public.has_capability('inventory.adjust'));
create policy stock_levels_read on public.stock_levels for select to authenticated using (public.has_capability('finance.view')
  or public.has_capability('finance.post') or public.has_capability('inventory.adjust'));
create policy stock_movements_read on public.stock_movements for select to authenticated using (public.has_capability('finance.view')
  or public.has_capability('finance.post') or public.has_capability('inventory.adjust'));
create policy supplier_claims_read on public.supplier_claims for select to authenticated using (public.has_capability('finance.view')
  or public.has_capability('finance.post'));
grant select on public.materials, public.material_units, public.stock_levels, public.stock_movements, public.supplier_claims to authenticated;

create function private.require_stock_manager() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.has_capability('inventory.adjust') or public.has_capability('finance.post')) then
    raise exception 'permission denied: inventory.adjust or finance.post' using errcode = '42501';
  end if;
end $$;

-- ================================================================ the one place where stock changes
-- Quantity in base units from a quantity in the unit of a line.
create function private.base_quantity(p_material_id uuid, p_quantity numeric, p_unit_id uuid) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  v_factor numeric := 1;
  v_q numeric;
begin
  if p_quantity is null or p_quantity <= 0 or p_quantity <> round(p_quantity, 3) then
    raise exception 'lines_invalid: the quantity must be above zero with at most 3 decimals' using errcode = '22023';
  end if;
  if p_unit_id is not null then
    select factor into v_factor from public.material_units where id = p_unit_id and material_id = p_material_id;
    if not found then raise exception 'unit_invalid: the unit does not belong to this material' using errcode = '22023'; end if;
  end if;
  v_q := round(p_quantity * v_factor, 3);
  if v_q <= 0 then raise exception 'lines_invalid: the quantity is too small' using errcode = '22023'; end if;
  return v_q;
end $$;

-- Moves quantity and value of one material and writes the movement. Callers post the ledger entry.
-- The level row is locked, so the movements of one material are processed one after the other, and an issue never sees stale stock.
-- p_value null: an outflow is valued at the moving average (everything when the stock runs out), an inflow likewise.
create function private.stock_move(
  p_material_id uuid, p_kind text, p_quantity numeric, p_value bigint, p_date date,
  p_id uuid default gen_random_uuid(), p_project_id uuid default null, p_document_id uuid default null,
  p_document_line_id uuid default null, p_opening_id uuid default null, p_return_of uuid default null, p_reverses uuid default null,
  p_reason text default null, p_note text default null, p_request_id uuid default null,
  p_from text default null, p_to text default null
) returns public.stock_movements
language plpgsql security definer set search_path = '' as $$
declare
  v_l public.stock_levels;
  v_value bigint := p_value;
  v_q numeric(18,3) := round(p_quantity, 3);
  v_m public.stock_movements;
begin
  select * into v_l from public.stock_levels where material_id = p_material_id for update;
  if not found then raise exception 'material not found' using errcode = 'P0002'; end if;
  if v_value is null then
    if v_q < 0 then
      if -v_q > v_l.quantity then
        raise exception 'negative_stock: only % in stock', trim_scale(v_l.quantity) using errcode = '23514';
      end if;
      v_value := case when -v_q = v_l.quantity then -v_l.value else -private.ratio(v_l.value, -v_q, v_l.quantity) end;
    elsif v_q > 0 and v_l.quantity > 0 then
      v_value := private.ratio(v_l.value, v_q, v_l.quantity);
    elsif v_q > 0 then
      raise exception 'unit_cost_required: nothing is in stock to price the quantity by' using errcode = '22023';
    else
      v_value := 0;
    end if;
  end if;
  if v_l.quantity + v_q < 0 then
    raise exception 'negative_stock: only % in stock', trim_scale(v_l.quantity) using errcode = '23514';
  end if;
  if v_l.value + v_value < 0 or (v_l.quantity + v_q = 0 and v_l.value + v_value <> 0) then
    raise exception 'stock_value_invalid: the value of the stock would not match its quantity' using errcode = '23514';
  end if;
  insert into public.stock_movements (id, material_id, kind, movement_date, quantity, value, unit_cost, quantity_after, value_after,
    project_id, document_id, document_line_id, opening_id, return_of, reverses, from_location, to_location, reason, note, request_id)
  values (p_id, p_material_id, p_kind, p_date, v_q, v_value,
    case when v_l.quantity + v_q > 0 then round((v_l.value + v_value)::numeric / (v_l.quantity + v_q), 4) end,
    v_l.quantity + v_q, v_l.value + v_value, p_project_id, p_document_id, p_document_line_id, p_opening_id, p_return_of, p_reverses,
    p_from, p_to, nullif(btrim(p_reason), ''), nullif(btrim(p_note), ''), p_request_id)
  returning * into v_m;
  update public.stock_levels set quantity = v_l.quantity + v_q, value = v_l.value + v_value where material_id = p_material_id;
  return v_m;
end $$;

-- A reversed purchase or opening takes its stock out again, unless the stock was used since.
create function private.reverse_stock_for(p_document_id uuid, p_opening_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.stock_movements;
begin
  for m in select * from public.stock_movements
    where reverses is null and kind in ('purchase', 'opening')
      and ((p_document_id is not null and document_id = p_document_id) or (p_opening_id is not null and opening_id = p_opening_id))
    order by seq desc
  loop
    perform 1 from public.stock_levels where material_id = m.material_id for update;
    if exists (select 1 from public.stock_movements x where x.material_id = m.material_id and x.seq > m.seq
        and x.quantity < 0 and x.reverses is null) then
      raise exception 'stock_already_used: the stock of this document was issued, wasted or adjusted since' using errcode = '55006';
    end if;
    perform private.stock_move(m.material_id, m.kind, -m.quantity, -m.value, m.movement_date, p_document_id => m.document_id,
      p_opening_id => m.opening_id, p_reverses => m.id, p_reason => 'reversal');
  end loop;
end $$;

create function private.stock_reverse_on_document() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.state = 'posted' and new.state = 'reversed' then perform private.reverse_stock_for(old.id, null); end if;
  return new;
end $$;
create trigger money_documents_stock_reversal before update of state on public.money_documents
  for each row when (old.state is distinct from new.state) execute function private.stock_reverse_on_document();

create function private.stock_reverse_on_opening() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.state = 'posted' and new.state = 'reversed' then perform private.reverse_stock_for(null, old.id); end if;
  return new;
end $$;
create trigger opening_balances_stock_reversal before update of state on public.opening_balances
  for each row when (old.state is distinct from new.state) execute function private.stock_reverse_on_opening();

-- ================================================================ purchases: a stock line of a supplier bill or a paid expense
alter table public.money_document_lines drop constraint money_document_lines_kind_check;
alter table public.money_document_lines add constraint money_document_lines_kind_check
  check (kind in ('receipt', 'refund', 'project_cost', 'operating_expense', 'equipment', 'cash_returned', 'stock'));
alter table public.money_document_lines
  add column material_id uuid references public.materials (id) on delete restrict,
  add column quantity numeric(18,3),
  add column unit_id uuid references public.material_units (id) on delete restrict;
alter table public.money_document_lines drop constraint money_document_lines_content;
alter table public.money_document_lines add constraint money_document_lines_content check (
  (project_id is not null) = (kind in ('receipt', 'refund', 'project_cost'))
  and case kind when 'operating_expense' then expense_category_id is not null
    when 'equipment' then true else expense_category_id is null end
  and (kind = 'stock') = (material_id is not null and coalesce(quantity > 0, false))
  and (kind = 'stock' or (material_id is null and quantity is null and unit_id is null)));

-- The stock line is the purchase movement: same transaction, same amount as its 1200 debit.
create function private.stock_purchase_from_line() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d public.money_documents;
  v_m public.materials;
begin
  if new.kind <> 'stock' then return new; end if;
  select * into d from public.money_documents where id = new.document_id;
  select * into v_m from public.materials where id = new.material_id;
  if not v_m.is_active then raise exception 'material_inactive: the material is not active' using errcode = '23514'; end if;
  perform private.stock_move(new.material_id, 'purchase', private.base_quantity(new.material_id, new.quantity, new.unit_id), new.amount,
    d.document_date, p_document_id => d.id, p_document_line_id => new.id, p_note => new.description);
  return new;
end $$;
create trigger money_document_lines_stock after insert on public.money_document_lines
  for each row when (new.kind = 'stock') execute function private.stock_purchase_from_line();

-- ================================================================ public: materials
create function public.upsert_material(p_id uuid, p_name text, p_base_unit text, p_min_level numeric default 0,
  p_location text default null, p_notes text default null, p_is_active boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_old public.materials;
begin
  perform private.require_stock_manager();
  if btrim(coalesce(p_name, '')) = '' or btrim(coalesce(p_base_unit, '')) = '' then
    raise exception 'lines_invalid: a name and a base unit are required' using errcode = '22023';
  end if;
  if p_min_level is null or p_min_level < 0 or p_min_level <> round(p_min_level, 3) then
    raise exception 'lines_invalid: the minimum level is zero or more, with at most 3 decimals' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.materials (material_number, name, base_unit, min_level, location, notes, is_active)
    values (private.next_document_number('MAT'), btrim(p_name), btrim(p_base_unit), p_min_level, nullif(btrim(p_location), ''),
      nullif(btrim(p_notes), ''), p_is_active) returning id into v_id;
    insert into public.stock_levels (material_id) values (v_id);
  else
    select * into v_old from public.materials where id = p_id for update;
    if not found then raise exception 'material not found' using errcode = 'P0002'; end if;
    if btrim(p_base_unit) <> v_old.base_unit and exists (select 1 from public.stock_movements where material_id = p_id) then
      raise exception 'base_unit_locked: the base unit cannot change once there are movements' using errcode = '55006';
    end if;
    update public.materials set name = btrim(p_name), base_unit = btrim(p_base_unit), min_level = p_min_level,
      location = nullif(btrim(p_location), ''), notes = nullif(btrim(p_notes), ''), is_active = p_is_active
    where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

-- Adds or changes a conversion unit: one of it is p_factor base units. The factor of a unit used on a document stays.
create function public.set_material_unit(p_material_id uuid, p_name text, p_factor numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_base text;
  v_id uuid;
begin
  perform private.require_stock_manager();
  select base_unit into v_base from public.materials where id = p_material_id for update;
  if not found then raise exception 'material not found' using errcode = 'P0002'; end if;
  if btrim(coalesce(p_name, '')) = '' or p_factor is null or p_factor <= 0 or p_factor <> round(p_factor, 6) then
    raise exception 'lines_invalid: a unit needs a name and a factor above zero with at most 6 decimals' using errcode = '22023';
  end if;
  if btrim(p_name) = v_base then
    raise exception 'lines_invalid: this is the base unit already' using errcode = '22023';
  end if;
  select id into v_id from public.material_units where material_id = p_material_id and name = btrim(p_name);
  if v_id is null then
    insert into public.material_units (material_id, name, factor) values (p_material_id, btrim(p_name), p_factor) returning id into v_id;
  else
    if exists (select 1 from public.material_units where id = v_id and factor <> p_factor)
        and exists (select 1 from public.money_document_lines where unit_id = v_id) then
      raise exception 'unit_in_use: a document uses this unit, add another unit instead' using errcode = '55006';
    end if;
    update public.material_units set factor = p_factor where id = v_id;
  end if;
  return v_id;
end $$;

-- ================================================================ public: movements
create function public.issue_stock(p_request_id uuid, p_material_id uuid, p_project_id uuid, p_quantity numeric,
  p_unit_id uuid default null, p_date date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_date date := coalesce(p_date, (now() at time zone 'Africa/Cairo')::date);
  v_q numeric;
  v_m public.stock_movements;
  v_entry date;
  v_month date;
  v_name text;
  v_project text;
begin
  perform private.require_stock_manager();
  v_done := private.claim_request(p_request_id, jsonb_build_array('issue', p_material_id, p_project_id, p_quantity, p_unit_id, p_date, p_note), v_id);
  if v_done is not null then return v_done; end if;
  perform private.assert_entry_date_allowed(v_date);
  v_q := private.base_quantity(p_material_id, p_quantity, p_unit_id);
  perform private.lock_projects(array[p_project_id]);
  select p.project_number into v_project from public.projects p where p.id = p_project_id and p.lifecycle = 'active';
  if not found then raise exception 'project_not_active: stock goes to an active project' using errcode = '55006'; end if;
  v_m := private.stock_move(p_material_id, 'issue', -v_q, null, v_date, p_id => v_id, p_project_id => p_project_id,
    p_note => p_note, p_request_id => p_request_id);
  select name into v_name from public.materials where id = p_material_id;
  select entry_date, relates_to_month into v_entry, v_month from private.posting_date(v_date);
  perform private.post_journal_entry_checked(p_request_id, 'Stock issue: ' || v_name || ' to ' || v_project,
    private.jline('1150', -v_m.value, jsonb_build_object('project_id', p_project_id)) || private.jline('1200', v_m.value, '{}'),
    v_entry, 'stock_issue', v_m.id, null, null, v_month);
  perform private.reconcile_project(p_project_id, 'stock_issue', v_m.id);
  return v_m.id;
end $$;

-- Goes back at the cost of the issue it comes from.
create function public.return_stock(p_request_id uuid, p_issue_id uuid, p_quantity numeric, p_unit_id uuid default null,
  p_date date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_date date := coalesce(p_date, (now() at time zone 'Africa/Cairo')::date);
  v_i public.stock_movements;
  v_q numeric;
  v_back_q numeric;
  v_back_v bigint;
  v_value bigint;
  v_m public.stock_movements;
  v_entry date;
  v_month date;
begin
  perform private.require_stock_manager();
  v_done := private.claim_request(p_request_id, jsonb_build_array('return', p_issue_id, p_quantity, p_unit_id, p_date, p_note), v_id);
  if v_done is not null then return v_done; end if;
  perform private.assert_entry_date_allowed(v_date);
  select * into v_i from public.stock_movements where id = p_issue_id and kind = 'issue' and reverses is null;
  if not found then raise exception 'issue not found' using errcode = 'P0002'; end if;
  v_q := private.base_quantity(v_i.material_id, p_quantity, p_unit_id);
  perform private.lock_projects(array[v_i.project_id]);
  perform 1 from public.stock_levels where material_id = v_i.material_id for update;
  select coalesce(sum(quantity), 0), coalesce(sum(value), 0) into v_back_q, v_back_v from public.stock_movements where return_of = p_issue_id;
  if v_q > -v_i.quantity - v_back_q then
    raise exception 'return_exceeds_issue: only % of this issue is left to return', trim_scale(-v_i.quantity - v_back_q) using errcode = '23514';
  end if;
  -- The last piece takes what is left of the issue's cost, so the parts add up to it exactly.
  v_value := case when v_q = -v_i.quantity - v_back_q then -v_i.value - v_back_v
    else private.ratio(-v_i.value, v_q, -v_i.quantity) end;
  v_m := private.stock_move(v_i.material_id, 'return', v_q, v_value, v_date, p_id => v_id, p_project_id => v_i.project_id,
    p_return_of => p_issue_id, p_note => p_note, p_request_id => p_request_id);
  select entry_date, relates_to_month into v_entry, v_month from private.posting_date(v_date);
  perform private.post_journal_entry_checked(p_request_id, 'Stock return',
    private.jline('1200', v_value, '{}') || private.jline('1150', -v_value, jsonb_build_object('project_id', v_i.project_id)),
    v_entry, 'stock_return', v_m.id, null, null, v_month);
  perform private.reconcile_project(v_i.project_id, 'stock_return', v_m.id);
  return v_m.id;
end $$;

-- Waste goes to the project when one is given, otherwise to 5100 and a reason is needed.
create function public.waste_stock(p_request_id uuid, p_material_id uuid, p_quantity numeric, p_reason text default null,
  p_project_id uuid default null, p_unit_id uuid default null, p_date date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_date date := coalesce(p_date, (now() at time zone 'Africa/Cairo')::date);
  v_q numeric;
  v_m public.stock_movements;
  v_entry date;
  v_month date;
begin
  perform private.require_stock_manager();
  v_done := private.claim_request(p_request_id, jsonb_build_array('waste', p_material_id, p_quantity, p_reason, p_project_id, p_unit_id, p_date, p_note), v_id);
  if v_done is not null then return v_done; end if;
  if p_project_id is null and btrim(coalesce(p_reason, '')) = '' then
    raise exception 'reason_required: waste that is not on a project needs a reason' using errcode = '22023';
  end if;
  perform private.assert_entry_date_allowed(v_date);
  v_q := private.base_quantity(p_material_id, p_quantity, p_unit_id);
  if p_project_id is not null then perform private.lock_projects(array[p_project_id]); end if;
  v_m := private.stock_move(p_material_id, 'waste', -v_q, null, v_date, p_id => v_id, p_project_id => p_project_id,
    p_reason => p_reason, p_note => p_note, p_request_id => p_request_id);
  select entry_date, relates_to_month into v_entry, v_month from private.posting_date(v_date);
  perform private.post_journal_entry_checked(p_request_id, 'Stock waste',
    case when p_project_id is null then private.jline('5100', -v_m.value, '{}')
      else private.jline('1150', -v_m.value, jsonb_build_object('project_id', p_project_id)) end || private.jline('1200', v_m.value, '{}'),
    v_entry, 'stock_waste', v_m.id, null, null, v_month);
  if p_project_id is not null then perform private.reconcile_project(p_project_id, 'stock_waste', v_m.id); end if;
  return v_m.id;
end $$;

-- A stock count: sets the quantity on hand to what was counted. Needs inventory.adjust and a reason.
-- More than the book says is valued at the average, or at p_total_value when nothing is in stock. The difference goes to 5100.
create function public.adjust_stock(p_request_id uuid, p_material_id uuid, p_counted_quantity numeric, p_reason text,
  p_unit_id uuid default null, p_total_value bigint default null, p_date date default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_date date := coalesce(p_date, (now() at time zone 'Africa/Cairo')::date);
  v_counted numeric;
  v_l public.stock_levels;
  v_delta numeric;
  v_m public.stock_movements;
  v_entry date;
  v_month date;
begin
  perform private.require_capability('inventory.adjust');
  v_done := private.claim_request(p_request_id, jsonb_build_array('adjust', p_material_id, p_counted_quantity, p_reason, p_unit_id, p_total_value, p_date), v_id);
  if v_done is not null then return v_done; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a count needs a reason' using errcode = '22023'; end if;
  perform private.assert_entry_date_allowed(v_date);
  if p_counted_quantity is null or p_counted_quantity < 0 or p_counted_quantity <> round(p_counted_quantity, 3) then
    raise exception 'lines_invalid: the counted quantity is zero or more, with at most 3 decimals' using errcode = '22023';
  end if;
  v_counted := case when p_counted_quantity = 0 then 0 else private.base_quantity(p_material_id, p_counted_quantity, p_unit_id) end;
  select * into v_l from public.stock_levels where material_id = p_material_id for update;
  if not found then raise exception 'material not found' using errcode = 'P0002'; end if;
  v_delta := v_counted - v_l.quantity;
  if v_delta = 0 then return null; end if; -- nothing to correct
  if v_delta > 0 and v_l.quantity = 0 and coalesce(p_total_value, 0) <= 0 then
    raise exception 'unit_cost_required: nothing is in stock, say what the found quantity is worth' using errcode = '22023';
  end if;
  v_m := private.stock_move(p_material_id, 'adjustment', v_delta, case when v_delta > 0 and v_l.quantity = 0 then p_total_value end, v_date,
    p_id => v_id, p_reason => p_reason, p_request_id => p_request_id);
  select entry_date, relates_to_month into v_entry, v_month from private.posting_date(v_date);
  perform private.post_journal_entry_checked(p_request_id, 'Stock count adjustment',
    private.jline('1200', v_m.value, '{}') || private.jline('5100', -v_m.value, '{}'),
    v_entry, 'stock_adjustment', v_m.id, null, null, v_month);
  return v_m.id;
end $$;

-- Moves the material to another place. Stock is not split by place: this changes where it is kept, not how much.
create function public.transfer_stock(p_request_id uuid, p_material_id uuid, p_to_location text, p_note text default null,
  p_date date default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_from text;
begin
  perform private.require_stock_manager();
  v_done := private.claim_request(p_request_id, jsonb_build_array('transfer', p_material_id, p_to_location, p_note, p_date), v_id);
  if v_done is not null then return v_done; end if;
  if btrim(coalesce(p_to_location, '')) = '' then raise exception 'lines_invalid: the new place is required' using errcode = '22023'; end if;
  select location into v_from from public.materials where id = p_material_id for update;
  if not found then raise exception 'material not found' using errcode = 'P0002'; end if;
  perform private.stock_move(p_material_id, 'transfer', 0, 0, coalesce(p_date, (now() at time zone 'Africa/Cairo')::date), p_id => v_id,
    p_note => p_note, p_request_id => p_request_id, p_from => v_from, p_to => btrim(p_to_location));
  update public.materials set location = btrim(p_to_location) where id = p_material_id;
  return v_id;
end $$;

-- ================================================================ supplier claims for rejected printing
create function public.create_supplier_claim(p_supplier_id uuid, p_rejected_quantity numeric, p_description text,
  p_amount bigint default null, p_work_item_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_capability('finance.post');
  if p_rejected_quantity is null or p_rejected_quantity <= 0 or p_rejected_quantity <> round(p_rejected_quantity, 3) then
    raise exception 'lines_invalid: the rejected quantity must be above zero' using errcode = '22023';
  end if;
  insert into public.supplier_claims (claim_number, supplier_id, work_item_id, rejected_quantity, amount, description)
  values (private.next_document_number('CLM'), p_supplier_id, p_work_item_id, p_rejected_quantity, p_amount, btrim(p_description))
  returning id into v_id;
  return v_id;
end $$;

create function public.close_supplier_claim(p_claim_id uuid, p_state text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_capability('finance.post');
  if p_state not in ('settled', 'cancelled') then raise exception 'lines_invalid: settled or cancelled' using errcode = '22023'; end if;
  if btrim(coalesce(p_note, '')) = '' then raise exception 'reason_required: a note is required' using errcode = '22023'; end if;
  update public.supplier_claims set state = p_state, closed_at = now(), closed_by = (select auth.uid()), closing_note = btrim(p_note)
  where id = p_claim_id and state = 'open';
  if not found then raise exception 'illegal_transition: the claim is not open' using errcode = '55006'; end if;
end $$;

-- ================================================================ views
create view public.material_stock with (security_invoker = true) as
select m.id as material_id, m.material_number, m.name, m.base_unit, m.min_level, m.location, m.is_active, m.notes,
  s.quantity, s.value,
  case when s.quantity > 0 then round(s.value::numeric / s.quantity, 4) end as average_cost,
  (m.min_level > 0 and s.quantity <= m.min_level) as is_low,
  greatest(m.min_level - s.quantity, 0) as shortage
from public.materials m join public.stock_levels s on s.material_id = m.id;

-- The ledger and the stock must always agree. Zero difference is the rule, anything else is a defect.
create view public.stock_ledger_check with (security_invoker = true) as
select coalesce((select sum(debit - credit) from public.journal_lines where account_code = '1200'), 0)::bigint as ledger_1200,
  coalesce((select sum(value) from public.stock_levels), 0)::bigint as stock_value,
  (coalesce((select sum(debit - credit) from public.journal_lines where account_code = '1200'), 0)
    - coalesce((select sum(value) from public.stock_levels), 0))::bigint as difference
where public.has_capability('finance.view') or public.has_capability('finance.post') or public.has_capability('inventory.adjust');

-- The last three purchases of each material: supplier, price per base unit and the change against the purchase before.
create view public.material_recent_prices with (security_invoker = true) as
with p as (
  select mv.material_id, mv.seq, mv.movement_date, d.supplier_id, s.name as supplier_name, d.doc_number,
    round(mv.value::numeric / mv.quantity, 4) as unit_price
  from public.stock_movements mv
  join public.money_documents d on d.id = mv.document_id and d.state = 'posted'
  left join public.suppliers s on s.id = d.supplier_id
  where mv.kind = 'purchase' and mv.reverses is null
), q as (
  select p.*, lag(p.unit_price) over (partition by p.material_id order by p.seq) as previous_price,
    row_number() over (partition by p.material_id order by p.seq desc) as recency
  from p
)
select material_id, seq, movement_date, supplier_id, supplier_name, doc_number, unit_price, previous_price,
  case when previous_price > 0 then round((unit_price - previous_price) * 100 / previous_price, 1) end as change_percent, recency
from q where recency <= 3;
grant select on public.material_stock, public.stock_ledger_check, public.material_recent_prices to authenticated;

-- ================================================================ grants
revoke execute on function private.require_stock_manager(), private.base_quantity(uuid, numeric, uuid),
  private.stock_move(uuid, text, numeric, bigint, date, uuid, uuid, uuid, uuid, uuid, uuid, uuid, text, text, uuid, text, text),
  private.reverse_stock_for(uuid, uuid), private.stock_reverse_on_document(), private.stock_reverse_on_opening(),
  private.stock_purchase_from_line() from public, anon, authenticated;
revoke execute on function public.upsert_material(uuid, text, text, numeric, text, text, boolean),
  public.set_material_unit(uuid, text, numeric),
  public.issue_stock(uuid, uuid, uuid, numeric, uuid, date, text), public.return_stock(uuid, uuid, numeric, uuid, date, text),
  public.waste_stock(uuid, uuid, numeric, text, uuid, uuid, date, text),
  public.adjust_stock(uuid, uuid, numeric, text, uuid, bigint, date), public.transfer_stock(uuid, uuid, text, text, date),
  public.create_supplier_claim(uuid, numeric, text, bigint, uuid), public.close_supplier_claim(uuid, text, text) from public, anon;
grant execute on function public.upsert_material(uuid, text, text, numeric, text, text, boolean),
  public.set_material_unit(uuid, text, numeric),
  public.issue_stock(uuid, uuid, uuid, numeric, uuid, date, text), public.return_stock(uuid, uuid, numeric, uuid, date, text),
  public.waste_stock(uuid, uuid, numeric, text, uuid, uuid, date, text),
  public.adjust_stock(uuid, uuid, numeric, text, uuid, bigint, date), public.transfer_stock(uuid, uuid, text, text, date),
  public.create_supplier_claim(uuid, numeric, text, bigint, uuid), public.close_supplier_claim(uuid, text, text) to authenticated;

-- ================================================================ the money document poster, with the stock line
-- Copy of the function of 20261224000300_money_documents.sql. Changed: kind 'stock' (debit 1200, material and quantity on the line,
-- the purchase movement comes from the line's trigger), and the materials are locked after the projects in a fixed order.
create or replace function private.post_money_document(d public.money_documents, p_lines jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_agreement public.contractor_agreements;
  v_projects uuid[];
  v_clients uuid[];
  v_kinds text[] := case d.doc_type
    when 'client_receipt' then '{receipt}' when 'client_refund' then '{refund}'
    when 'supplier_bill' then '{project_cost,operating_expense,equipment,stock}'
    when 'expense' then '{project_cost,operating_expense,equipment,stock}'
    when 'custody_settlement' then '{project_cost,operating_expense,equipment,cash_returned}' end;
  v_party jsonb;
  v_cash jsonb;
  v_out jsonb;                -- the credit side when money leaves
  v_j jsonb := '[]';
  v_l record;
  v_part bigint;
  v_paid bigint;
  v_capitalise_from bigint;
  v_warnings text[] := '{}';
  v_entry_date date;
  v_month date;
begin
  v_done := private.claim_request(d.request_id, jsonb_build_object('document', to_jsonb(d), 'lines', p_lines), v_id);
  if v_done is not null then return v_done; end if;

  d.id := v_id;
  d.state := 'posted';
  d.created_at := now();
  d.created_by := (select auth.uid());
  d.document_date := coalesce(d.document_date, (now() at time zone 'Africa/Cairo')::date);
  d.reference := nullif(btrim(d.reference), '');
  d.description := nullif(btrim(d.description), '');
  d.warning_reason := nullif(btrim(d.warning_reason), '');
  d.override_reason := nullif(btrim(d.override_reason), '');
  d.deduction_reason := nullif(btrim(d.deduction_reason), '');
  d.deduction_amount := coalesce(d.deduction_amount, 0);
  d.retention_amount := 0;
  perform private.assert_entry_date_allowed(d.document_date);

  -- lines: the amount of the document is their sum.
  if v_kinds is not null then
    if coalesce(jsonb_typeof(p_lines), '') <> 'array' or jsonb_array_length(p_lines) = 0 then
      raise exception 'lines_invalid: at least one line is required' using errcode = '22023';
    end if;
    if cardinality(v_kinds) = 1 then
      p_lines := (select jsonb_agg(l || jsonb_build_object('kind', v_kinds[1])) from jsonb_array_elements(p_lines) l);
      if (select count(*) <> count(distinct l ->> 'project_id') from jsonb_array_elements(p_lines) l) then
        raise exception 'lines_invalid: one line per project' using errcode = '22023';
      end if;
    end if;
    if exists (select 1 from jsonb_array_elements(p_lines) l where (l ->> 'kind' = any (v_kinds)) is not true
      or ((l ->> 'amount')::bigint > 0) is not true) then
      raise exception 'lines_invalid: unknown kind or amount not above zero' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(p_lines) l join public.expense_categories c
      on c.id = (l ->> 'expense_category_id')::uuid where not c.is_active) then
      raise exception 'expense_category_inactive: the category is not active' using errcode = '23514';
    end if;
    if exists (select 1 from jsonb_array_elements(p_lines) l where l ->> 'kind' = 'stock'
        and (nullif(l ->> 'material_id', '') is null or coalesce((l ->> 'quantity')::numeric, 0) <= 0)) then
      raise exception 'lines_invalid: a stock line needs a material and a quantity above zero' using errcode = '22023';
    end if;
    select sum((l ->> 'amount')::bigint) into d.amount from jsonb_array_elements(p_lines) l;
  end if;

  -- parties and locks.
  if d.agreement_id is not null then
    select * into v_agreement from public.contractor_agreements where id = d.agreement_id;
    if not found then raise exception 'agreement not found' using errcode = 'P0002'; end if;
    d.contractor_id := v_agreement.contractor_id;
  end if;
  select coalesce(array_agg(distinct p order by p), '{}') into v_projects from (
    select (l ->> 'project_id')::uuid from jsonb_array_elements(coalesce(p_lines, '[]')) l
    union select v_agreement.project_id) x(p) where p is not null;
  perform private.lock_projects(v_projects);
  perform 1 from public.stock_levels where material_id in (select (l ->> 'material_id')::uuid from jsonb_array_elements(coalesce(p_lines, '[]')) l
    where l ->> 'kind' = 'stock') order by material_id for update;
  if d.doc_type in ('client_receipt', 'client_refund') then
    select array_agg(distinct client_id) into v_clients from public.projects where id = any (v_projects);
    if cardinality(v_clients) > 1 then
      raise exception 'mixed_clients: all projects must belong to one client' using errcode = '23514';
    end if;
    d.client_id := v_clients[1];
  end if;
  if d.agreement_id is not null then
    select * into v_agreement from public.contractor_agreements where id = d.agreement_id for update;
    if v_agreement.state <> 'active' then
      raise exception 'agreement_cancelled: the agreement is cancelled' using errcode = '55006';
    end if;
  end if;
  perform 1 from public.suppliers where id = d.supplier_id for no key update;
  perform 1 from public.profiles where id = d.employee_id for no key update;
  perform 1 from public.cash_accounts where id in (d.cash_account_id, d.to_cash_account_id) order by id for no key update;
  if exists (select 1 from public.cash_accounts where id in (d.cash_account_id, d.to_cash_account_id) and not is_active) then
    raise exception 'cash_account_inactive: the cash account is not active' using errcode = '23514';
  end if;

  v_party := jsonb_build_object('supplier_id', d.supplier_id, 'contractor_id', d.contractor_id, 'project_id', v_agreement.project_id);
  v_cash := jsonb_build_object('cash_account_id', d.cash_account_id);
  v_out := case when d.method = 'cheque' then private.jline('2050', -d.amount, v_party)
    else private.jline('1010', -d.amount, v_cash) end;
  if d.method = 'cheque' then d.cheque_state := case when d.doc_type = 'client_receipt' then 'pending' else 'issued' end;
  else d.cheque_bank := null; end if;

  -- what was bought (bill, expense, custody settlement).
  if v_kinds && '{project_cost}' then
    select value::bigint into strict v_capitalise_from from public.app_settings where key = 'equipment.capitalise_from';
    for v_l in select l ->> 'kind' as kind, (l ->> 'project_id')::uuid as project_id, (l ->> 'amount')::bigint as amount,
        (l ->> 'expense_category_id')::uuid as category_id, nullif(btrim(l ->> 'description'), '') as memo
      from jsonb_array_elements(p_lines) with ordinality t(l, n) order by n
    loop
      if v_l.kind = 'equipment' and v_l.amount < v_capitalise_from and v_l.category_id is null then
        raise exception 'equipment_category_required: equipment below the asset limit needs an expense category' using errcode = '23514';
      end if;
      v_j := v_j || case
        when v_l.kind = 'project_cost' then
          private.jline('1150', v_l.amount, jsonb_build_object('project_id', v_l.project_id, 'memo', v_l.memo))
        when v_l.kind = 'stock' then private.jline('1200', v_l.amount, jsonb_build_object('memo', v_l.memo))
        when v_l.kind = 'cash_returned' then private.jline('1010', v_l.amount, v_cash || jsonb_build_object('memo', v_l.memo))
        when v_l.kind = 'equipment' and v_l.amount >= v_capitalise_from then
          private.jline('1500', v_l.amount, jsonb_build_object('memo', v_l.memo))
        else private.jline('6000', v_l.amount, jsonb_build_object('expense_category_id', v_l.category_id, 'memo', v_l.memo)) end;
    end loop;
  end if;

  case d.doc_type
  when 'client_receipt' then
    v_j := case when d.method = 'cheque' then private.jline('1020', d.amount, jsonb_build_object('client_id', d.client_id))
      else private.jline('1010', d.amount, v_cash) end;
    for v_l in select (l ->> 'project_id')::uuid as project_id, (l ->> 'amount')::bigint as amount
      from jsonb_array_elements(p_lines) with ordinality t(l, n) order by n
    loop
      v_part := least(v_l.amount, greatest(private.ledger_net('1100', 'project', v_l.project_id), 0));
      v_party := jsonb_build_object('project_id', v_l.project_id, 'client_id', d.client_id);
      v_j := v_j || private.jline('1100', -v_part, v_party) || private.jline('2100', v_part - v_l.amount, v_party);
    end loop;
  when 'client_refund' then
    -- Never more than the cleared money the client paid for this project.
    if d.amount > private.ledger_net('1100', 'project', v_projects[1]) * -1 - private.ledger_net('2100', 'project', v_projects[1])
        - private.ledger_net('4000', 'project', v_projects[1])
        - (select coalesce(sum(l.amount), 0) from public.money_document_lines l join public.money_documents r on r.id = l.document_id
           where l.project_id = v_projects[1] and r.doc_type = 'client_receipt' and r.cheque_state = 'pending') then
      raise exception 'refund_exceeds_received: more than the client paid for this project' using errcode = '23514';
    end if;
    v_part := least(d.amount, greatest(-private.ledger_net('2100', 'project', v_projects[1]), 0));
    v_party := jsonb_build_object('project_id', v_projects[1], 'client_id', d.client_id);
    v_j := private.jline('2100', v_part, v_party) || private.jline('1100', d.amount - v_part, v_party) || v_out;
  when 'supplier_bill' then
    -- The payable keeps the project, so a project can tell what it still owes.
    select v_j || jsonb_agg(private.jline('2000', -amount, jsonb_build_object('supplier_id', d.supplier_id, 'project_id', project_id)) -> 0
      order by project_id nulls last) into v_j
    from (select (l ->> 'project_id')::uuid as project_id, sum((l ->> 'amount')::bigint)::bigint as amount
      from jsonb_array_elements(p_lines) l group by 1) s;
  when 'expense' then
    v_j := v_j || v_out;
  when 'custody_settlement' then
    v_j := v_j || private.jline('1300', -d.amount, jsonb_build_object('employee_id', d.employee_id));
    if d.amount > private.ledger_net('1300', 'employee', d.employee_id) then v_warnings := v_warnings || 'custody_overspend'::text; end if;
  when 'payment', 'advance_application' then
    if d.amount > -(case when d.agreement_id is null then private.ledger_net('2000', 'supplier', d.supplier_id)
        else private.agreement_net('2000', d.agreement_id) end) then
      raise exception 'payment_exceeds_payable: pay the rest as an advance' using errcode = '23514';
    end if;
    if d.doc_type = 'payment' then
      v_j := private.jline('2000', d.amount, v_party) || v_out;
    else
      if d.amount > (case when d.agreement_id is null then private.ledger_net('1310', 'supplier', d.supplier_id)
          else private.agreement_net('1310', d.agreement_id) end) then
        raise exception 'advance_exceeded: the open advance is smaller' using errcode = '23514';
      end if;
      v_j := private.jline('2000', d.amount, v_party) || private.jline('1310', -d.amount, v_party);
    end if;
  when 'advance' then
    v_j := private.jline('1310', d.amount, v_party) || v_out;
  when 'contractor_acceptance' then
    if d.amount + (select coalesce(sum(amount), 0) from public.money_documents
        where agreement_id = d.agreement_id and doc_type = d.doc_type and state = 'posted') > v_agreement.agreed_price then
      raise exception 'acceptance_exceeds_agreement: more than the agreed price' using errcode = '23514';
    end if;
    if d.deduction_amount >= d.amount then
      raise exception 'deduction_too_large: the deduction must be smaller than the accepted amount' using errcode = '23514';
    end if;
    v_part := d.amount - d.deduction_amount;
    d.retention_amount := private.ratio(v_part, v_agreement.retention_percent, 100);
    v_j := private.jline('1150', v_part, v_party) || private.jline('2000', d.retention_amount - v_part, v_party)
      || private.jline('2300', -d.retention_amount, v_party);
  when 'retention_release' then
    if d.amount > -private.agreement_net('2300', d.agreement_id) then
      raise exception 'retention_exceeded: the retention held is smaller' using errcode = '23514';
    end if;
    v_j := private.jline('2300', d.amount, v_party) || private.jline('2000', d.deduction_amount - d.amount, v_party)
      || private.jline('1150', -d.deduction_amount, v_party);
  when 'custody_give' then
    v_j := private.jline('1300', d.amount, jsonb_build_object('employee_id', d.employee_id)) || v_out;
  when 'other_income' then
    v_j := private.jline('1010', d.amount, v_cash) || private.jline('4100', -d.amount, '{}');
  when 'partner_capital' then
    v_j := private.jline('1010', d.amount, v_cash) || private.jline('3000', -d.amount, jsonb_build_object('partner_id', d.partner_id));
  when 'partner_withdrawal' then
    v_j := private.jline('3100', d.amount, jsonb_build_object('partner_id', d.partner_id)) || v_out;
  when 'cash_transfer' then
    v_j := private.jline('1010', d.amount, jsonb_build_object('cash_account_id', d.to_cash_account_id)) || v_out;
  end case;

  -- Final contractor payment: cash paid (payments and advances) reaches the price less deductions and retention.
  if d.doc_type in ('payment', 'advance') and d.agreement_id is not null then
    select coalesce(sum(amount) filter (where doc_type in ('payment', 'advance')), 0),
      v_agreement.agreed_price - coalesce(sum(deduction_amount), 0)
      into v_paid, v_part from public.money_documents where agreement_id = d.agreement_id and state = 'posted';
    if v_paid + d.amount >= v_part - private.ratio(v_part, v_agreement.retention_percent, 100)
      and not private.contractor_qc_ok(d.agreement_id) then
      if d.override_reason is null then
        raise exception 'qc_override_required: final payment before quality approval needs a reason' using errcode = '23514';
      end if;
      perform private.require_capability('contractor.pay_override');
    else
      d.override_reason := null;
    end if;
  else
    d.override_reason := null;
  end if;

  -- warnings.
  if v_j @> v_out and d.method is distinct from 'cheque' and d.cash_account_id is not null
    and private.ledger_net('1010', 'cash', d.cash_account_id) < d.amount then
    v_warnings := v_warnings || 'cash_below_zero'::text;
  end if;
  if exists (select 1 from public.money_documents x where x.state = 'posted' and x.doc_type = d.doc_type
      and x.document_date = d.document_date and x.amount = d.amount
      and case d.doc_type when 'supplier_bill' then x.supplier_id = d.supplier_id else x.client_id = d.client_id end) then
    v_warnings := v_warnings || 'duplicate_amount_day'::text;
  end if;
  if d.doc_type = 'supplier_bill' and exists (select 1 from public.money_documents x where x.state = 'posted'
      and x.doc_type = d.doc_type and x.supplier_id = d.supplier_id
      and public.normalize_arabic(x.reference) = public.normalize_arabic(d.reference)) then
    v_warnings := v_warnings || 'duplicate_bill_reference'::text;
  end if;
  perform private.require_warning_reason(v_warnings, d.warning_reason);
  d.warnings := v_warnings;
  if cardinality(v_warnings) = 0 then d.warning_reason := null; end if;

  d.doc_number := private.next_document_number(case d.doc_type
    when 'client_receipt' then 'RC' when 'client_refund' then 'RF' when 'supplier_bill' then 'SB' when 'payment' then 'PY'
    when 'advance' then 'AD' when 'advance_application' then 'AA' when 'contractor_acceptance' then 'WA'
    when 'retention_release' then 'RR' when 'custody_give' then 'CG' when 'custody_settlement' then 'CS'
    when 'expense' then 'EX' when 'other_income' then 'OI' when 'partner_capital' then 'PC'
    when 'partner_withdrawal' then 'PW' when 'cash_transfer' then 'TR' end);
  insert into public.money_documents select d.*;
  if v_kinds is not null then
    insert into public.money_document_lines (document_id, line_no, kind, project_id, expense_category_id, amount, description,
      material_id, quantity, unit_id)
    select v_id, n, l ->> 'kind', (l ->> 'project_id')::uuid, (l ->> 'expense_category_id')::uuid, (l ->> 'amount')::bigint,
      nullif(btrim(l ->> 'description'), ''), (l ->> 'material_id')::uuid, (l ->> 'quantity')::numeric, (l ->> 'unit_id')::uuid
    from jsonb_array_elements(p_lines) with ordinality t(l, n);
  end if;

  select * into v_entry_date, v_month from private.posting_date(d.document_date);
  perform private.post_journal_entry_checked(d.request_id, concat_ws(' - ', d.doc_number, d.description), v_j, v_entry_date,
    d.doc_type, v_id, null, null, v_month);
  for v_l in select unnest(v_projects) as project_id loop
    perform private.reconcile_project(v_l.project_id, d.doc_type, v_id);
  end loop;
  return v_id;
end $$;

-- ================================================================ opening balances: a stock line (1200 with its opening movement)
create or replace function private.apply_opening_balances(p_id uuid, p_request_id uuid, p_go_live_date date, p_lines jsonb,
  out o_entry_id uuid, out o_lines jsonb, out o_difference bigint) returns record
language plpgsql security definer set search_path = '' as $$
declare
  v_l jsonb;
  v_n int := 0;
  v_kind text;
  v_party uuid;
  v_amount bigint;
  v_deposit bigint;
  v_cost bigint;
  v_p public.projects;
  v_dims jsonb;
  v_seen text[] := '{}';
  v_j jsonb := '[]';
  v_memo text;
  v_left text;
  v_new uuid;
  v_qty numeric;
begin
  o_lines := '[]';
  if p_go_live_date is null then raise exception 'lines_invalid: the go-live date is required' using errcode = '22023'; end if;
  perform private.assert_entry_date_allowed(p_go_live_date);
  if coalesce(jsonb_typeof(p_lines), '') <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'lines_invalid: at least one line is required' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('opening_balances'));
  if exists (select 1 from public.opening_balances where state = 'posted') then
    raise exception 'opening_already_posted: reverse the posted opening balances first' using errcode = '55006';
  end if;

  for v_l in select value from jsonb_array_elements(p_lines) loop
    v_n := v_n + 1;
    v_kind := v_l ->> 'kind';
    v_amount := (v_l ->> 'amount')::bigint;
    v_memo := nullif(btrim(v_l ->> 'description'), '');
    v_party := (v_l ->> case v_kind when 'cash' then 'cash_account_id' when 'client_debt' then 'client_id'
      when 'supplier' then 'supplier_id' when 'supplier_advance' then 'supplier_id' when 'contractor' then 'contractor_id'
      when 'custody' then 'employee_id' when 'partner_current' then 'partner_id' when 'partner_capital' then 'partner_id'
      when 'open_project' then 'client_id' when 'stock' then 'material_id' end)::uuid;
    if v_kind is null or v_kind not in ('cash', 'client_debt', 'supplier', 'supplier_advance', 'contractor', 'custody', 'partner_current',
        'partner_capital', 'fixed_asset', 'open_project', 'stock') then
      raise exception 'lines_invalid: line % has an unknown kind', v_n using errcode = '22023';
    end if;
    if (v_kind <> 'fixed_asset' and v_party is null and v_l ->> 'project_id' is null) or (v_kind = 'fixed_asset' and v_memo is null) then
      raise exception 'lines_invalid: line % does not say whose balance it is', v_n using errcode = '22023';
    end if;
    -- The custody and the current account of a partner can stand on either side.
    if v_kind <> 'open_project' and (case when v_kind in ('custody', 'partner_current') then v_amount <> 0 else v_amount > 0 end
        and abs(v_amount) <= 1000000000000000) is not true then
      raise exception 'lines_invalid: line % needs an amount', v_n using errcode = '22023';
    end if;
    if v_kind not in ('fixed_asset', 'open_project') then
      if v_kind || v_party = any (v_seen) then
        raise exception 'lines_invalid: line % repeats an earlier line', v_n using errcode = '22023';
      end if;
      v_seen := v_seen || (v_kind || v_party);
    end if;

    if v_kind in ('client_debt', 'open_project') then
      if v_kind = 'client_debt' then
        select * into v_p from public.projects where client_id = v_party and opening_kind = 'client_balance' for update;
      else
        select * into v_p from public.projects where id = (v_l ->> 'project_id')::uuid for update;
        if v_l ->> 'project_id' is not null and not found then raise exception 'project not found' using errcode = 'P0002'; end if;
      end if;
      if v_p.id is null then
        -- Called once, into a variable. A function that writes must never stand in a WHERE clause: it would run once per row.
        v_new := private.create_opening_project(case v_kind when 'client_debt' then 'client_balance' else v_kind end, v_party, v_l);
        select * into v_p from public.projects where id = v_new;
      end if;
      if v_p.id::text = any (v_seen) then raise exception 'lines_invalid: line % repeats a project', v_n using errcode = '22023'; end if;
      v_seen := v_seen || v_p.id::text;
      v_l := v_l || jsonb_build_object('project_id', v_p.id, 'client_id', v_p.client_id);
      v_dims := jsonb_build_object('project_id', v_p.id, 'client_id', v_p.client_id);
    end if;

    case v_kind
    when 'cash' then v_j := v_j || private.jline('1010', v_amount, jsonb_build_object('cash_account_id', v_party));
    when 'client_debt' then v_j := v_j || private.jline('1100', v_amount, v_dims);
    when 'supplier' then v_j := v_j || private.jline('2000', -v_amount, jsonb_build_object('supplier_id', v_party));
    when 'supplier_advance' then v_j := v_j || private.jline('1310', v_amount, jsonb_build_object('supplier_id', v_party));
    when 'contractor' then
      insert into public.contractor_agreements (agreement_number, contractor_id, scope, agreed_price, is_opening)
      select private.next_document_number('AG'), v_party, 'رصيد سابق', v_amount, true
      where not exists (select 1 from public.contractor_agreements where contractor_id = v_party and is_opening);
      update public.contractor_agreements set agreed_price = v_amount where contractor_id = v_party and is_opening and agreed_price <> v_amount;
      v_j := v_j || private.jline('2000', -v_amount, jsonb_build_object('contractor_id', v_party));
    when 'custody' then v_j := v_j || private.jline('1300', v_amount, jsonb_build_object('employee_id', v_party));
    when 'partner_current' then v_j := v_j || private.jline('3100', -v_amount, jsonb_build_object('partner_id', v_party));
    when 'partner_capital' then v_j := v_j || private.jline('3000', -v_amount, jsonb_build_object('partner_id', v_party));
    when 'fixed_asset' then v_j := v_j || private.jline('1500', v_amount, jsonb_build_object('memo', v_memo));
    when 'stock' then
      -- Quantity in the unit given (the base unit when none), value for the whole quantity. Reversed with the document.
      v_qty := private.base_quantity(v_party, (v_l ->> 'quantity')::numeric, (v_l ->> 'unit_id')::uuid);
      perform private.stock_move(v_party, 'opening', v_qty, v_amount, p_go_live_date, p_opening_id => p_id, p_note => v_memo);
      v_j := v_j || private.jline('1200', v_amount, jsonb_build_object('memo', v_memo));
    when 'open_project' then
      v_deposit := coalesce((v_l ->> 'deposit')::bigint, 0);
      v_cost := coalesce((v_l ->> 'cost_to_date')::bigint, 0);
      if v_deposit < 0 or v_cost < 0 or greatest(v_deposit, v_cost) > 1000000000000000 then
        raise exception 'lines_invalid: line % has a deposit or a cost below zero', v_n using errcode = '22023';
      end if;
      if v_p.lifecycle <> 'active' then
        raise exception 'project_not_active: the project is %', v_p.lifecycle using errcode = '55006';
      end if;
      v_j := v_j || private.jline('2100', -v_deposit, v_dims) || private.jline('1150', v_cost, jsonb_build_object('project_id', v_p.id));
    end case;
    o_lines := o_lines || jsonb_build_array(v_l);
    v_p := null;
  end loop;

  -- A corrected document must name the open projects of the reversed one, or they would silently exist twice.
  select string_agg(p.project_number, ', ' order by p.project_number) into v_left from public.projects p
  where p.opening_kind = 'open_project' and p.lifecycle = 'active' and p.id::text <> all (v_seen);
  if v_left is not null then
    raise exception 'open_project_left_out: %', v_left using errcode = '55006', detail = v_left;
  end if;

  select coalesce(sum(coalesce((x ->> 'debit')::bigint, 0) - coalesce((x ->> 'credit')::bigint, 0)), 0) into o_difference from jsonb_array_elements(v_j) x;
  v_j := v_j || private.jline('3900', -o_difference, '{}');
  if v_j = '[]' then
    -- Only projects without deposit and cost: they need no opening entry, nor a document.
    raise exception 'lines_invalid: no line has an amount' using errcode = '22023';
  end if;
  o_entry_id := private.post_journal_entry_checked(p_request_id, 'Opening balances', v_j, p_go_live_date, 'opening_balance', p_id);
end $$;
