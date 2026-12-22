-- Batch B, part 0: owner corrections to batch A. Contract: docs/contracts/part0.md
-- Full copies of earlier functions differ from the originals only where a rule changed.
-- Lock order: quotation, project, change order, deliverable, then the ledger (advisory lock 'period_state', period row).

-- Contracts converted before this migration have no deliverables. None exist outside local tests, so stop instead of guessing.
do $$ begin
  if exists (select 1 from public.projects) then
    raise exception 'projects exist without deliverables: a backfill is needed before this migration';
  end if;
end $$;

-- ================================================================ 1. closed months
create or replace function private.post_journal_entry(
  p_request_id uuid,
  p_description text,
  p_lines jsonb,
  p_entry_date date default null,
  p_source_type text default null,
  p_source_id uuid default null,
  p_reverses uuid default null,
  p_reason text default null,
  p_relates_to_month date default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_date date := coalesce(p_entry_date, (now() at time zone 'Africa/Cairo')::date);
  v_hash text;
  v_existing public.journal_entries;
  v_period uuid;
  v_entry uuid;
  v_constraint text;
begin
  if p_request_id is null then raise exception 'request_id is required' using errcode = '22004'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'lines must be a json array' using errcode = '22023';
  end if;

  v_hash := md5(jsonb_build_object('date', p_entry_date, 'description', p_description, 'source_type', p_source_type,
    'source_id', p_source_id, 'reverses', p_reverses, 'reason', p_reason,
    'relates_to_month', p_relates_to_month, 'lines', p_lines)::text);

  select * into v_existing from public.journal_entries where request_id = p_request_id;
  if found then
    if v_existing.payload_hash = v_hash then return v_existing.id; end if;
    raise exception 'request_id % was already used with a different payload', p_request_id using errcode = '23505';
  end if;

  -- Shared with other postings, exclusive for close_period and reopen_period. Taken before the period row, so a posting
  -- into a month without a row cannot slip past a later month that is being closed.
  perform pg_advisory_xact_lock_shared(hashtext('period_state'));
  if date_trunc('month', v_date)::date <= (select max(period_month) from public.accounting_periods where state = 'closed') then
    raise exception 'period_closed: the month % is closed', to_char(v_date, 'YYYY-MM') using errcode = '55006';
  end if;

  insert into public.accounting_periods (period_month) values (date_trunc('month', v_date)::date)
    on conflict (period_month) do nothing;
  select id into v_period from public.accounting_periods where period_month = date_trunc('month', v_date)::date;

  -- The sub-transaction also rolls back the counter if a parallel request with the same id wins.
  begin
    insert into public.journal_entries (entry_number, entry_date, period_id, relates_to_month, source_type, source_id,
      description, reverses_entry_id, reason, request_id, payload_hash, created_by)
    values (private.next_document_number('JE'), v_date, v_period, p_relates_to_month, p_source_type, p_source_id,
      p_description, p_reverses, p_reason, p_request_id, v_hash, (select auth.uid()))
    returning id into v_entry;

    insert into public.journal_lines (entry_id, line_no, account_code, debit, credit, project_id, client_id, supplier_id,
      contractor_id, employee_id, partner_id, cash_account_id, expense_category_id, memo)
    select v_entry, l.ord, l.value ->> 'account',
      coalesce((l.value ->> 'debit')::bigint, 0), coalesce((l.value ->> 'credit')::bigint, 0),
      (l.value ->> 'project_id')::uuid, (l.value ->> 'client_id')::uuid, (l.value ->> 'supplier_id')::uuid,
      (l.value ->> 'contractor_id')::uuid, (l.value ->> 'employee_id')::uuid, (l.value ->> 'partner_id')::uuid,
      (l.value ->> 'cash_account_id')::uuid, (l.value ->> 'expense_category_id')::uuid, l.value ->> 'memo'
    from jsonb_array_elements(p_lines) with ordinality as l(value, ord);
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint <> 'journal_entries_request_id_key' then raise; end if;
    select * into v_existing from public.journal_entries where request_id = p_request_id;
    if v_existing.payload_hash = v_hash then return v_existing.id; end if;
    raise exception 'request_id % was already used with a different payload', p_request_id using errcode = '23505';
  end;
  return v_entry;
end $$;

-- Where a document posts. A document of a closed month posts today and keeps its own month as a tag.
create function private.posting_date(p_document_date date) returns table (entry_date date, relates_to_month date)
language sql stable security definer set search_path = '' as $$
  select case when d.is_open then p_document_date else d.today end,
    case when not d.is_open then date_trunc('month', p_document_date)::date end
  from (
    select t.today, p_document_date <= t.today and date_trunc('month', p_document_date)::date > coalesce(
      (select max(p.period_month) from public.accounting_periods p where p.state = 'closed'), '-infinity') as is_open
    from (select (now() at time zone 'Africa/Cairo')::date as today) t
  ) d
$$;

-- ================================================================ 9. client and project of a ledger line
-- An unknown project is left to the foreign key.
create function private.journal_line_client_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.projects where id = new.project_id and client_id <> new.client_id) then
    raise exception 'client_project_mismatch: the project belongs to another client' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger journal_lines_client_guard before insert on public.journal_lines
  for each row when (new.client_id is not null and new.project_id is not null)
  execute function private.journal_line_client_guard();

-- ================================================================ 4, 5, 6, 10. quotations
alter table public.quotations drop constraint quotations_state_check,
  add constraint quotations_state_check check (state in ('draft', 'preparing', 'internal_review', 'sent',
    'revision_requested', 'accepted', 'rejected', 'expired', 'converted', 'withdrawn')),
  drop constraint quotations_accepted_version,
  add constraint quotations_accepted_version check (
    (state in ('accepted', 'converted', 'withdrawn')) = (accepted_version_id is not null));

create or replace function private.guard_quotation() returns trigger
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
      when 'accepted' then new.state in ('converted', 'withdrawn')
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

-- Live warnings for an editable version, the stored ones for a sent version. Null when the version does not exist.
-- An expected cost of 0 means "not recorded".
create or replace function public.quotation_warnings(p_version_id uuid) returns text[]
language sql stable set search_path = '' as $$
  select case when v.frozen_at is not null then v.warnings else array_remove(array[
    case when v.total < r.min_charge then 'total_below_minimum' end,
    case when v.expected_margin * 100::numeric < r.min_margin_percent * v.total then 'margin_below_minimum' end,
    case when r.setup_charge > coalesce((select sum(l.line_total) from public.quotation_lines l
      where l.version_id = v.id and l.is_setup_charge), 0) then 'setup_charge_below_minimum' end,
    case when exists (select 1 from public.quotation_lines l
      where l.version_id = v.id and l.expected_cost = 0) then 'expected_cost_missing' end
  ], null) end
  from public.quotation_versions v
  join public.quotations q on q.id = v.quotation_id
  join public.division_rules r on r.division = q.division
  where v.id = p_version_id
$$;

create or replace view public.quotations_list with (security_invoker = true) as
select q.id, q.quotation_number, q.client_id, c.client_number, c.name as client_name, c.name_search as client_name_search,
  q.division, q.state, q.request_date, q.assigned_to, pa.display_name_ar as assigned_to_name,
  q.designer_id, pd.display_name_ar as designer_name, q.accepted_version_id,
  v.id as version_id, v.version_no, v.title, v.valid_until, v.subtotal, v.discount_amount, v.total,
  v.expected_cost, v.expected_margin, round(v.expected_margin * 100::numeric / nullif(v.total, 0), 2) as margin_percent,
  v.frozen_at as sent_at,
  coalesce(q.state in ('sent', 'revision_requested') and v.valid_until < (now() at time zone 'Africa/Cairo')::date, false) as validity_passed,
  q.created_at, q.updated_at,
  exists (select 1 from public.quotation_lines l where l.version_id = v.id and l.expected_cost = 0) as has_missing_cost
from public.quotations q
join public.clients c on c.id = q.client_id
join lateral (
  select * from public.quotation_versions x where x.quotation_id = q.id order by x.version_no desc limit 1
) v on true
left join public.profiles pa on pa.id = q.assigned_to
left join public.profiles pd on pd.id = q.designer_id;

-- Replaces the whole header and all lines of the editable version. Omitted optional values are cleared.
-- p_expected_updated_at is quotations.updated_at as it was when the editor opened.
drop function public.save_quotation_draft(uuid, uuid, text, text, date, jsonb, text, date, uuid, uuid, text, text, numeric, bigint);
create function public.save_quotation_draft(
  p_quotation_id uuid, p_client_id uuid, p_division text, p_title text, p_request_date date, p_lines jsonb,
  p_expected_updated_at timestamptz,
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
  if v_q.updated_at is distinct from p_expected_updated_at then
    raise exception 'stale_draft: the quotation was changed after it was opened' using errcode = '55006';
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

create or replace function public.accept_quotation(
  p_quotation_id uuid, p_channel text, p_contact_name text, p_approved_at timestamptz default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_q public.quotations := private.lock_quotation(p_quotation_id);
  v_approval uuid;
begin
  if v_q.state <> 'sent' then
    raise exception 'illegal_transition: % to accepted', v_q.state using errcode = '55006';
  end if;
  if btrim(coalesce(p_note, '')) = '' and (now() at time zone 'Africa/Cairo')::date > (
    select valid_until from public.quotation_versions where quotation_id = p_quotation_id order by version_no desc limit 1) then
    raise exception 'note_required_after_validity: the validity date has passed, a note is required' using errcode = '22023';
  end if;
  v_approval := private.record_client_approval('quotation', p_quotation_id, p_channel, p_contact_name, p_approved_at, p_note);
  update public.quotations set state = 'accepted', updated_at = now(), accepted_version_id = (
    select id from public.quotation_versions where quotation_id = p_quotation_id order by version_no desc limit 1)
  where id = p_quotation_id;
  return v_approval;
end $$;

-- The client changed their mind before the project started. The approval record and the accepted version stay.
create function public.withdraw_quotation(p_quotation_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_q public.quotations := private.lock_quotation(p_quotation_id);
begin
  if v_q.state <> 'accepted' then
    raise exception 'illegal_transition: % to withdrawn', v_q.state using errcode = '55006';
  end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  perform private.set_quotation_state(p_quotation_id, 'withdrawn', p_reason);
end $$;

-- ================================================================ 2, 3. deliverables
-- Splits p_total by weight, exactly. Leftover piasters go to the largest remainders, ties to the earlier position.
create function private.allocate_by_largest_remainder(p_weights bigint[], p_total bigint) returns bigint[]
language plpgsql immutable set search_path = '' as $$
declare
  v_sum numeric;
  v_left numeric;
begin
  if p_total is null or p_total < 0 or exists (select 1 from unnest(p_weights) w where w is null or w < 0) then
    raise exception 'weights and total must be zero or more' using errcode = '22023';
  end if;
  select coalesce(sum(w), 0) into v_sum from unnest(p_weights) w;
  if v_sum = 0 then
    if p_total <> 0 then raise exception 'nothing to allocate % to', p_total using errcode = '22023'; end if;
    return coalesce(p_weights, '{}');
  end if;
  -- div() is exact, "/" rounds.
  select p_total - sum(div(p_total::numeric * w, v_sum)) into v_left from unnest(p_weights) w;
  return (
    select array_agg((base + case when rk <= v_left then 1 else 0 end)::bigint order by i)
    from (
      select i, div(p_total::numeric * w, v_sum) as base,
        row_number() over (order by (p_total::numeric * w) % v_sum desc, i) as rk
      from unnest(p_weights) with ordinality t(w, i)
    ) q
  );
end $$;

-- What the client is owed now: contract lines plus approved change orders. Written only by private code paths.
create table public.project_deliverables (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete restrict,
  deliverable_no int not null check (deliverable_no > 0),
  source text not null check (source in ('contract', 'change_order')),
  contract_line_id uuid unique references public.project_contract_lines (id) on delete restrict,
  change_order_id uuid references public.change_orders (id) on delete restrict,
  description text not null,
  unit_label text,
  quantity numeric(14,3) not null check (quantity >= 0), -- pieces, not billable area
  net_value bigint not null check (net_value >= 0),      -- piasters after discount
  expected_cost bigint not null constraint project_deliverables_expected_cost check (expected_cost >= 0),
  delivered_quantity numeric(14,3) not null default 0 check (delivered_quantity >= 0),
  created_at timestamptz not null default now(),
  unique (project_id, deliverable_no),
  constraint project_deliverables_not_over_delivered check (delivered_quantity <= quantity),
  constraint project_deliverables_source_link check (
    (source = 'contract') = (contract_line_id is not null) and (source = 'change_order') = (change_order_id is not null))
);

create table public.change_order_lines (
  id uuid primary key default gen_random_uuid(),
  change_order_id uuid not null references public.change_orders (id) on delete restrict,
  line_no int not null check (line_no > 0),
  kind text not null constraint change_order_lines_kind check (kind in ('add', 'adjust')),
  deliverable_id uuid references public.project_deliverables (id) on delete restrict,
  description text,
  quantity_delta numeric(14,3) not null default 0 constraint change_order_lines_quantity
    check (quantity_delta between -1000000000 and 1000000000),
  unit_price bigint constraint change_order_lines_unit_price check (unit_price >= 0),
  new_quantity numeric(14,3), -- as it stood when the order was written, for display. Approval applies the delta.
  amount_delta bigint not null,
  expected_cost_delta bigint not null,
  unique (change_order_id, line_no),
  constraint change_order_lines_one_per_deliverable unique (change_order_id, deliverable_id),
  constraint change_order_lines_content check (case kind
    when 'add' then deliverable_id is null and btrim(coalesce(description, '')) <> '' and quantity_delta > 0
      and unit_price is not null and amount_delta = round(quantity_delta * unit_price) and expected_cost_delta >= 0
    else deliverable_id is not null and unit_price is null and (quantity_delta <> 0 or amount_delta <> 0) end)
);

-- What the client approves is what was written: lines join an order only in the transaction that creates it.
create function private.guard_change_order_line() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.change_orders o where o.id = new.change_order_id and o.state = 'pending' and o.created_at = now()) then
    raise exception 'change_order_locked: lines cannot be added later' using errcode = '55006';
  end if;
  if new.deliverable_id is not null and not exists (
    select 1 from public.project_deliverables d join public.change_orders o on o.project_id = d.project_id
    where d.id = new.deliverable_id and o.id = new.change_order_id) then
    raise exception 'deliverable not found in this project' using errcode = 'P0002';
  end if;
  return new;
end $$;
create trigger change_order_lines_guard before insert on public.change_order_lines
  for each row execute function private.guard_change_order_line();

-- Checked at commit, whatever code path wrote the rows: the header is the sum of at least one line.
create function private.check_change_order_sums() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.change_orders o join public.change_order_lines l on l.change_order_id = o.id
    where o.id = new.id group by o.id
    having sum(l.amount_delta) = o.amount_delta and sum(l.expected_cost_delta) = o.expected_cost_delta) then
    raise exception 'change_order_sum_mismatch: the header must equal the sum of its lines' using errcode = '23514';
  end if;
  return null;
end $$;
create constraint trigger change_orders_sums after insert on public.change_orders
  deferrable initially deferred for each row execute function private.check_change_order_sums();

create trigger project_deliverables_no_delete before delete on public.project_deliverables
  for each row execute function private.forbid_mutation();
create trigger project_deliverables_no_truncate before truncate on public.project_deliverables
  for each statement execute function private.forbid_mutation();
create trigger project_deliverables_audit after insert or update on public.project_deliverables
  for each row execute function private.audit_row_change('id');
create trigger change_order_lines_no_change before update or delete on public.change_order_lines
  for each row execute function private.forbid_mutation();
create trigger change_order_lines_no_truncate before truncate on public.change_order_lines
  for each statement execute function private.forbid_mutation();
create trigger change_order_lines_audit after insert on public.change_order_lines
  for each row execute function private.audit_row_change('id');

-- Empty on purpose. 20261224000400 replaces it with the real postings (docs/contracts/batch-b-design.md, "Money").
create function private.reconcile_project(p_project_id uuid, p_source_type text, p_source_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  null;
end $$;

create or replace function public.convert_quotation_to_project(p_quotation_id uuid) returns uuid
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

  -- The discounted total is spread over the lines, so the net values add up to the contract total exactly.
  with l as (
    select *, row_number() over (order by line_no) as n from public.project_contract_lines where project_id = v_id
  ), a as (
    select * from unnest(private.allocate_by_largest_remainder(
      (select array_agg(line_total order by n) from l), v_version.total)) with ordinality t(part, n)
  )
  insert into public.project_deliverables (project_id, deliverable_no, source, contract_line_id, description, unit_label,
    quantity, net_value, expected_cost)
  select v_id, l.n, 'contract', l.id, l.description, l.unit_label, l.quantity, a.part, l.expected_cost
  from l join a using (n);

  perform private.set_quotation_state(v_q.id, 'converted');
  return v_id;
end $$;

drop function public.create_change_order(uuid, text, bigint, bigint);
create function public.create_change_order(p_project_id uuid, p_description text, p_lines jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform private.lock_project(p_project_id, true);
  if coalesce(jsonb_typeof(p_lines), '') <> 'array' then
    raise exception 'lines_invalid: lines must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) = 0 then
    raise exception 'no_lines: a change order needs at least one line' using errcode = '23514';
  end if;
  -- The column type would round silently.
  if exists (select 1 from jsonb_array_elements(p_lines) l,
      lateral (values ((l ->> 'quantity')::numeric), ((l ->> 'quantity_delta')::numeric)) v(q) where q <> round(q, 3)) then
    raise exception 'lines_invalid: a quantity has at most 3 decimals' using errcode = '22023';
  end if;

  insert into public.change_orders (project_id, change_no, description, amount_delta, expected_cost_delta)
  select p_project_id, (select coalesce(max(change_no), 0) + 1 from public.change_orders where project_id = p_project_id),
    btrim(p_description),
    sum(case when l ->> 'kind' = 'add' then round((l ->> 'quantity')::numeric * (l ->> 'unit_price')::bigint)
      else coalesce((l ->> 'amount_delta')::bigint, 0) end),
    sum(case when l ->> 'kind' = 'add' then (l ->> 'expected_cost')::bigint
      else coalesce((l ->> 'expected_cost_delta')::bigint, 0) end)
  from jsonb_array_elements(p_lines) l
  returning id into v_id;

  insert into public.change_order_lines (change_order_id, line_no, kind, deliverable_id, description, quantity_delta,
    unit_price, new_quantity, amount_delta, expected_cost_delta)
  select v_id, t.n, 'add', null, btrim(l ->> 'description'), (l ->> 'quantity')::numeric, (l ->> 'unit_price')::bigint,
    (l ->> 'quantity')::numeric, round((l ->> 'quantity')::numeric * (l ->> 'unit_price')::bigint), (l ->> 'expected_cost')::bigint
  from jsonb_array_elements(p_lines) with ordinality t(l, n) where l ->> 'kind' = 'add'
  union all
  select v_id, t.n, l ->> 'kind', (l ->> 'deliverable_id')::uuid, nullif(btrim(l ->> 'description'), ''),
    coalesce((l ->> 'quantity_delta')::numeric, 0), null,
    (select d.quantity from public.project_deliverables d where d.id = (l ->> 'deliverable_id')::uuid)
      + coalesce((l ->> 'quantity_delta')::numeric, 0),
    coalesce((l ->> 'amount_delta')::bigint, 0), coalesce((l ->> 'expected_cost_delta')::bigint, 0)
  from jsonb_array_elements(p_lines) with ordinality t(l, n) where l ->> 'kind' is distinct from 'add';
  return v_id;
end $$;

-- The approval record, the state change and the new deliverables are one transaction. Returns the approval id.
create or replace function public.approve_change_order(
  p_id uuid, p_channel text, p_contact_name text, p_approved_at timestamptz default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_o public.change_orders := private.lock_change_order(p_id, 'approved');
  v_approval uuid;
  v_l public.change_order_lines;
  v_d public.project_deliverables;
begin
  if (select current_value from public.project_contract_value where project_id = v_o.project_id) + v_o.amount_delta < 0 then
    raise exception 'contract_value_negative: the contract value cannot go below zero' using errcode = '23514';
  end if;
  v_approval := private.record_client_approval('change_order', p_id, p_channel, p_contact_name, p_approved_at, p_note);
  update public.change_orders set state = 'approved', approval_id = v_approval, decided_at = now(), decided_by = (select auth.uid())
  where id = p_id;

  for v_l in select * from public.change_order_lines where change_order_id = p_id order by line_no loop
    if v_l.kind = 'add' then
      insert into public.project_deliverables (project_id, deliverable_no, source, change_order_id, description,
        quantity, net_value, expected_cost)
      values (v_o.project_id,
        (select coalesce(max(deliverable_no), 0) + 1 from public.project_deliverables where project_id = v_o.project_id),
        'change_order', p_id, v_l.description, v_l.quantity_delta, v_l.amount_delta, v_l.expected_cost_delta);
    else
      select * into strict v_d from public.project_deliverables where id = v_l.deliverable_id for update;
      if v_d.quantity + v_l.quantity_delta < v_d.delivered_quantity then
        raise exception 'deliverable_below_delivered: line % would leave less than the delivered quantity', v_l.line_no
          using errcode = '23514';
      end if;
      if v_d.net_value + v_l.amount_delta < 0 then
        raise exception 'deliverable_value_negative: line % would leave a value below zero', v_l.line_no using errcode = '23514';
      end if;
      update public.project_deliverables set quantity = quantity + v_l.quantity_delta,
        net_value = net_value + v_l.amount_delta, expected_cost = expected_cost + v_l.expected_cost_delta
      where id = v_d.id;
    end if;
  end loop;
  perform private.reconcile_project(v_o.project_id, 'change_order', p_id);
  return v_approval;
end $$;

-- ================================================================ 12. company profile
-- Exactly one row. Empty fields stay null until a user with settings.manage fills them in.
create table public.company_profile (
  id boolean primary key default true check (id),
  name text,
  logo_file_id uuid, -- the foreign key arrives with the files table
  phone text,
  email text,
  address text,
  registration_no text,
  tax_no text,
  bank_details text,
  terms text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create trigger company_profile_audit after insert or update or delete on public.company_profile
  for each row execute function private.audit_row_change('id');
insert into public.company_profile default values;

-- Replaces every field. An omitted value is cleared.
create function public.set_company_profile(
  p_name text default null, p_logo_file_id uuid default null, p_phone text default null, p_email text default null,
  p_address text default null, p_registration_no text default null, p_tax_no text default null,
  p_bank_details text default null, p_terms text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_capability('settings.manage');
  update public.company_profile set name = nullif(btrim(p_name), ''), logo_file_id = p_logo_file_id,
    phone = nullif(btrim(p_phone), ''), email = nullif(btrim(p_email), ''), address = nullif(btrim(p_address), ''),
    registration_no = nullif(btrim(p_registration_no), ''), tax_no = nullif(btrim(p_tax_no), ''),
    bank_details = nullif(btrim(p_bank_details), ''), terms = nullif(btrim(p_terms), ''),
    updated_at = clock_timestamp(), updated_by = (select auth.uid())
  where id;
end $$;

-- ================================================================ access
alter table public.project_deliverables enable row level security;
alter table public.change_order_lines enable row level security;
alter table public.company_profile enable row level security;
create policy project_deliverables_read on public.project_deliverables for select to authenticated using (public.is_active_user());
create policy change_order_lines_read on public.change_order_lines for select to authenticated using (public.is_active_user());
create policy company_profile_read on public.company_profile for select to authenticated using (public.is_active_user());
grant select on public.project_deliverables, public.change_order_lines, public.company_profile to authenticated;

revoke execute on function private.posting_date(date), private.journal_line_client_guard(),
  private.allocate_by_largest_remainder(bigint[], bigint), private.guard_change_order_line(),
  private.check_change_order_sums(), private.reconcile_project(uuid, text, uuid) from public, anon, authenticated;

revoke execute on function
  public.save_quotation_draft(uuid, uuid, text, text, date, jsonb, timestamptz, text, date, uuid, uuid, text, text, numeric, bigint),
  public.withdraw_quotation(uuid, text), public.create_change_order(uuid, text, jsonb),
  public.set_company_profile(text, uuid, text, text, text, text, text, text, text)
from public;
grant execute on function
  public.save_quotation_draft(uuid, uuid, text, text, date, jsonb, timestamptz, text, date, uuid, uuid, text, text, numeric, bigint),
  public.withdraw_quotation(uuid, text), public.create_change_order(uuid, text, jsonb),
  public.set_company_profile(text, uuid, text, text, text, text, text, text, text)
to authenticated;
