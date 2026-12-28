-- Overnight part 2: opening balances and projects that were running at go-live. Contract: docs/contracts/review-fixes-opening.md
-- One document, one date, one entry. Whatever the lines leave over goes to 3900. No revenue and no expense account is touched.
-- Projects and contractor agreements created here outlive a reversal: later receipts and payments may already point to them, and
-- the corrected document uses them again. private.reconcile_project brings each project to the right state either way.

-- ================================================================ projects without a quotation
alter table public.projects
  alter column quotation_id drop not null,
  -- client_balance: the one project that carries what a client owed at go-live. open_project: the undelivered remainder of a running job.
  add column opening_kind text constraint projects_opening_kind check (opening_kind in ('client_balance', 'open_project')),
  add constraint projects_quotation_required check ((quotation_id is null) = (opening_kind is not null));
create unique index projects_one_client_balance on public.projects (client_id) where opening_kind = 'client_balance';
alter table public.project_contracts
  alter column quotation_id drop not null, alter column version_id drop not null,
  alter column version_no drop not null, alter column approval_id drop not null,
  add constraint project_contracts_source check (num_nulls(quotation_id, version_id, version_no, approval_id) in (0, 4));

create or replace function private.guard_project() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.lifecycle <> 'active' or new.opening_kind is null and not exists (
      select 1 from public.quotations q where q.id = new.quotation_id and q.state = 'accepted'
        and q.client_id = new.client_id and q.division = new.division) then
      raise exception 'illegal_transition: a project comes only from an accepted quotation' using errcode = '55006';
    end if;
    return new;
  end if;
  if (new.id, new.project_number, new.client_id, new.quotation_id, new.division, new.opening_kind, new.created_at, new.created_by)
    is distinct from (old.id, old.project_number, old.client_id, old.quotation_id, old.division, old.opening_kind, old.created_at, old.created_by) then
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

create or replace function private.guard_contract() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_opening text;
begin
  if tg_op = 'INSERT' then
    select p.opening_kind into v_opening from public.projects p left join public.quotations q on q.id = p.quotation_id
    where p.id = new.project_id and (q.state = 'accepted' or (p.opening_kind is not null and p.created_at = now()));
    if found and (tg_table_name <> 'project_contracts' or (to_jsonb(new) ->> 'quotation_id' is null) = (v_opening is not null)) then
      return new;
    end if;
  end if;
  raise exception 'contract_locked: a contract cannot change after conversion, use a change order' using errcode = '55006';
end $$;

create or replace view public.projects_list with (security_invoker = true) as
select p.id, p.project_number, p.title, p.title_search, p.client_id, c.client_number, c.name as client_name,
  c.name_search as client_name_search, p.quotation_id, q.quotation_number, p.division, p.priority, p.deadline,
  coalesce(p.lifecycle = 'active' and p.deadline < (now() at time zone 'Africa/Cairo')::date, false) as is_overdue,
  p.lifecycle, p.coordinator_id, pc.display_name_ar as coordinator_name, p.designer_id, pd.display_name_ar as designer_name,
  p.execution_employee_id, pe.display_name_ar as execution_employee_name,
  v.current_value, p.created_at, p.updated_at, p.opening_kind
from public.projects p
join public.clients c on c.id = p.client_id
left join public.quotations q on q.id = p.quotation_id
join public.project_contract_value v on v.project_id = p.id
left join public.profiles pc on pc.id = p.coordinator_id
left join public.profiles pd on pd.id = p.designer_id
left join public.profiles pe on pe.id = p.execution_employee_id;

-- ================================================================ contractors
-- What a contractor was owed at go-live. It names no project, so it takes payments but no new work.
alter table public.contractor_agreements
  alter column project_id drop not null,
  add column is_opening boolean not null default false,
  add constraint contractor_agreements_project check ((project_id is null) = is_opening);
create unique index contractor_agreements_one_opening on public.contractor_agreements (contractor_id) where is_opening;

create function private.guard_opening_agreement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'contractor_agreements' then
    raise exception 'opening_agreement: the opening balance of a contractor is changed through the opening balances' using errcode = '55006';
  end if;
  if exists (select 1 from public.contractor_agreements where id = new.agreement_id and is_opening) then
    raise exception 'opening_agreement: new work needs its own agreement' using errcode = '55006';
  end if;
  return new;
end $$;
create trigger contractor_agreements_opening before update on public.contractor_agreements
  for each row when (old.is_opening and new.state <> 'active') execute function private.guard_opening_agreement();
create trigger money_documents_opening_agreement before insert on public.money_documents
  for each row when (new.doc_type = 'contractor_acceptance') execute function private.guard_opening_agreement();

-- An opening entry has no agreement on its lines: the contractor has one opening agreement, so its lines belong there.
create function private.opening_net(p_account text, p_contractor_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.debit - l.credit), 0)::bigint
  from public.journal_lines l join public.journal_entries e on e.id = l.entry_id
  left join public.journal_entries r on r.id = e.reverses_entry_id
  where l.contractor_id = p_contractor_id and l.account_code = p_account and coalesce(r.source_type, e.source_type) = 'opening_balance'
$$;
create or replace function private.agreement_net(p_account text, p_agreement_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.debit - l.credit), 0)::bigint
    + coalesce((select private.opening_net(p_account, a.contractor_id) from public.contractor_agreements a where a.id = p_agreement_id and a.is_opening), 0)
  from public.money_documents d
  join public.journal_entries e on e.source_id = d.id and e.source_type = d.doc_type
  join public.journal_lines l on l.entry_id = e.id
  where d.agreement_id = p_agreement_id and d.state = 'posted' and l.account_code = p_account
$$;

create or replace view public.contractor_agreement_balances with (security_invoker = true) as
select a.id as agreement_id, a.agreement_number, a.contractor_id, c.name as contractor_name, a.project_id, p.project_number,
  a.scope, a.agreed_price, a.retention_percent, a.state, d.accepted, d.deductions, d.paid,
  (j.payable + o.payable)::bigint as payable, j.advances, j.retention, a.is_opening
from public.contractor_agreements a
join public.contractors c on c.id = a.contractor_id
left join public.projects p on p.id = a.project_id
cross join lateral (
  select coalesce(sum(m.amount) filter (where m.doc_type = 'contractor_acceptance'), 0)::bigint as accepted,
    coalesce(sum(m.deduction_amount), 0)::bigint as deductions,
    coalesce(sum(m.amount) filter (where m.doc_type in ('payment', 'advance')), 0)::bigint as paid
  from public.money_documents m where m.agreement_id = a.id and m.state = 'posted') d
cross join lateral (
  select coalesce(sum(l.credit - l.debit) filter (where l.account_code = '2000'), 0)::bigint as payable,
    coalesce(sum(l.debit - l.credit) filter (where l.account_code = '1310'), 0)::bigint as advances,
    coalesce(sum(l.credit - l.debit) filter (where l.account_code = '2300'), 0)::bigint as retention
  from public.money_documents m
  join public.journal_entries e on e.source_id = m.id and e.source_type = m.doc_type
  join public.journal_lines l on l.entry_id = e.id
  where m.agreement_id = a.id and m.state = 'posted') j
cross join lateral ( -- same as private.opening_net
  select coalesce(sum(l.credit - l.debit), 0)::bigint as payable
  from public.journal_lines l join public.journal_entries e on e.id = l.entry_id
  left join public.journal_entries r on r.id = e.reverses_entry_id
  where a.is_opening and l.contractor_id = a.contractor_id and l.account_code = '2000'
    and coalesce(r.source_type, e.source_type) = 'opening_balance') o;

-- ================================================================ the document
create table public.opening_balances (
  id uuid primary key,
  doc_number text not null unique,
  state text not null default 'posted' check (state in ('posted', 'reversed')),
  go_live_date date not null,
  lines jsonb not null, -- as entered, plus the project each line uses. Send them back to correct a reversed document.
  difference bigint not null, -- credit to 3900: assets less debts less partners
  note text,
  entry_id uuid not null references public.journal_entries (id) on delete restrict,
  request_id uuid not null unique,
  reversed_at timestamptz,
  reversed_by uuid references public.profiles (id) on delete restrict,
  reversal_reason text,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  constraint opening_balances_reversal check ((state = 'reversed') = (reversed_at is not null and btrim(coalesce(reversal_reason, '')) <> ''))
);
create unique index opening_balances_one_posted on public.opening_balances (state) where state = 'posted';

create function private.guard_opening_balance() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_free text[] := array['state', 'reversed_at', 'reversed_by', 'reversal_reason'];
begin
  if old.state = 'reversed' or to_jsonb(new) - v_free <> to_jsonb(old) - v_free then
    raise exception 'document_locked: opening balances are reversed, not edited' using errcode = '55006';
  end if;
  return new;
end $$;
create trigger opening_balances_guard before update on public.opening_balances
  for each row execute function private.guard_opening_balance();
create trigger opening_balances_audit after insert or update on public.opening_balances
  for each row execute function private.audit_row_change('id');
create trigger opening_balances_no_delete before delete on public.opening_balances
  for each row execute function private.forbid_mutation();
create trigger opening_balances_no_truncate before truncate on public.opening_balances
  for each statement execute function private.forbid_mutation();

-- A project that starts with the system. Items: [{description, quantity, unit_label?, unit_price, expected_cost?}], none for a client balance.
create function private.create_opening_project(p_kind text, p_client_id uuid, p_line jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_items jsonb := coalesce(p_line -> 'items', '[]');
  v_title text := btrim(coalesce(p_line ->> 'title', case p_kind when 'client_balance' then 'مديونية سابقة' end));
  v_total bigint;
  v_cost bigint;
begin
  if p_kind = 'open_project' and (jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0) then
    raise exception 'lines_invalid: an open project needs at least one undelivered item' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_items) i where (btrim(i ->> 'description') <> '' and (i ->> 'quantity')::numeric > 0
      and (i ->> 'quantity')::numeric = round((i ->> 'quantity')::numeric, 3) and (i ->> 'unit_price')::bigint >= 0
      and coalesce((i ->> 'expected_cost')::bigint, 0) >= 0) is not true) then
    raise exception 'lines_invalid: an item needs a description, a quantity above zero with at most 3 decimals and a price' using errcode = '22023';
  end if;
  insert into public.projects (project_number, client_id, division, title, description, deadline, opening_kind)
  values (private.next_document_number('CV'), p_client_id, coalesce(p_line ->> 'division', 'execution'), v_title,
    nullif(btrim(p_line ->> 'description'), ''), (p_line ->> 'deadline')::date, p_kind)
  returning id into v_id;
  select coalesce(sum(round((i ->> 'quantity')::numeric * (i ->> 'unit_price')::bigint)), 0), coalesce(sum((i ->> 'expected_cost')::bigint), 0)
    into v_total, v_cost from jsonb_array_elements(v_items) i;
  insert into public.project_contracts (project_id, title, description, subtotal, discount_amount, total, expected_cost)
  values (v_id, v_title, nullif(btrim(p_line ->> 'description'), ''), v_total, 0, v_total, v_cost);
  insert into public.project_contract_lines (project_id, line_no, description, is_setup_charge, pricing_mode, unit_label,
    quantity, waste_percent, unit_price, expected_cost, billable_quantity, line_total)
  select v_id, n, btrim(i ->> 'description'), false, 'unit', nullif(btrim(i ->> 'unit_label'), ''), q.q, 0, q.price,
    coalesce((i ->> 'expected_cost')::bigint, 0), q.q, round(q.q * q.price)
  from jsonb_array_elements(v_items) with ordinality t(i, n),
    lateral (select (i ->> 'quantity')::numeric as q, (i ->> 'unit_price')::bigint as price) q;
  insert into public.project_deliverables (project_id, deliverable_no, source, contract_line_id, description, unit_label, quantity, net_value, expected_cost)
  select v_id, line_no, 'contract', id, description, unit_label, quantity, line_total, expected_cost
  from public.project_contract_lines where project_id = v_id;
  return v_id;
end $$;

-- Checks the lines, creates what they need and posts the entry. Used by the preview too, which rolls all of it back.
create function private.apply_opening_balances(p_id uuid, p_request_id uuid, p_go_live_date date, p_lines jsonb,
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
      when 'open_project' then 'client_id' end)::uuid;
    if v_kind is null or v_kind not in ('cash', 'client_debt', 'supplier', 'supplier_advance', 'contractor', 'custody', 'partner_current',
        'partner_capital', 'fixed_asset', 'open_project') then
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
        select * into v_p from public.projects where id = private.create_opening_project(
          case v_kind when 'client_debt' then 'client_balance' else v_kind end, v_party, v_l);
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

-- What posting would do, without doing it. Same checks, same errors.
create function public.preview_opening_balances(p_go_live_date date, p_lines jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r record;
  v_out jsonb;
begin
  perform private.require_capability('finance.post');
  begin
    select * into v_r from private.apply_opening_balances(gen_random_uuid(), gen_random_uuid(), p_go_live_date, p_lines);
    select jsonb_build_object('go_live_date', p_go_live_date, 'difference', v_r.o_difference,
      'total_debit', sum(s.debit), 'total_credit', sum(s.credit),
      'accounts', jsonb_agg(jsonb_build_object('account', s.account_code, 'debit', s.debit, 'credit', s.credit) order by s.account_code),
      'lines', (select jsonb_agg((p_lines -> (n - 1)::int) || jsonb_build_object('line_no', n, 'name', coalesce(ca.name, su.name, co.name, em.display_name_ar, pa.name, cl.name, x ->> 'description'),
          'contract_value', (select sum(d.net_value) from public.project_deliverables d where x ->> 'kind' = 'open_project' and d.project_id = (x ->> 'project_id')::uuid)) order by n)
        from jsonb_array_elements(v_r.o_lines) with ordinality t(x, n)
        left join public.cash_accounts ca on ca.id = (x ->> 'cash_account_id')::uuid
        left join public.suppliers su on su.id = (x ->> 'supplier_id')::uuid
        left join public.contractors co on co.id = (x ->> 'contractor_id')::uuid
        left join public.profiles em on em.id = (x ->> 'employee_id')::uuid
        left join public.partners pa on pa.id = (x ->> 'partner_id')::uuid
        left join public.clients cl on cl.id = (x ->> 'client_id')::uuid))
      into v_out
    from (select account_code, sum(debit)::bigint as debit, sum(credit)::bigint as credit from public.journal_lines
      where entry_id = v_r.o_entry_id group by account_code) s;
    raise exception 'preview' using errcode = 'P9001'; -- undoes everything above, the variables keep their values
  exception when sqlstate 'P9001' then null;
  end;
  return v_out;
end $$;

create function public.post_opening_balances(p_request_id uuid, p_go_live_date date, p_lines jsonb, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_r record;
  v_project uuid;
begin
  perform private.require_capability('finance.post');
  v_done := private.claim_request(p_request_id, jsonb_build_array('opening', p_go_live_date, p_lines, p_note), v_id);
  if v_done is not null then return v_done; end if;
  select * into v_r from private.apply_opening_balances(v_id, p_request_id, p_go_live_date, p_lines);
  insert into public.opening_balances (id, doc_number, go_live_date, lines, difference, note, entry_id, request_id)
  values (v_id, private.next_document_number('OB'), p_go_live_date, v_r.o_lines, v_r.o_difference, nullif(btrim(p_note), ''), v_r.o_entry_id, p_request_id);
  -- Changes nothing the first time. After a correction the projects may already have receipts and deliveries.
  for v_project in select distinct (x ->> 'project_id')::uuid from jsonb_array_elements(v_r.o_lines) x where x ->> 'project_id' is not null order by 1 loop
    perform private.reconcile_project(v_project, 'opening_balance', v_id);
  end loop;
  return v_id;
end $$;

-- Until the month of the go-live date is closed.
create function public.reverse_opening_balances(p_opening_id uuid, p_reason text, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_o public.opening_balances;
  v_projects uuid[];
  v_project uuid;
begin
  perform private.require_capability('finance.reverse');
  if private.claim_request(p_request_id, jsonb_build_array('reverse_opening', p_opening_id, p_reason), p_opening_id) is not null then return; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('opening_balances'));
  select * into v_o from public.opening_balances where id = p_opening_id;
  if not found then raise exception 'opening balances not found' using errcode = 'P0002'; end if;
  if v_o.state = 'reversed' then raise exception 'already_reversed: the document is already reversed' using errcode = '55006'; end if;
  select coalesce(array_agg(distinct (x ->> 'project_id')::uuid), '{}') into v_projects
  from jsonb_array_elements(v_o.lines) x where x ->> 'project_id' is not null;
  perform private.lock_projects(v_projects);
  perform pg_advisory_xact_lock_shared(hashtext('period_state')); -- a simultaneous closing waits, or is seen here
  if exists (select 1 from public.accounting_periods where state = 'closed' and period_month >= date_trunc('month', v_o.go_live_date)::date) then
    raise exception 'opening_locked: the first month is closed' using errcode = '55006';
  end if;
  perform private.reverse_journal_entry_internal(v_o.entry_id, p_reason, p_request_id);
  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.opening_balances set state = 'reversed', reversed_at = now(), reversed_by = (select auth.uid()), reversal_reason = btrim(p_reason)
  where id = v_o.id;
  perform set_config('app.audit_reason', '', true);
  foreach v_project in array v_projects loop
    perform private.reconcile_project(v_project, 'reversal', v_o.id);
  end loop;
end $$;

-- ================================================================ reconciliation date, project money, completion
create or replace function private.reconcile_project(p_project_id uuid, p_source_type text, p_source_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.projects;
  v_dims jsonb;
  v_revenue bigint;      -- target
  v_value bigint;
  v_all_delivered boolean;
  v_wip bigint;
  v_cogs bigint;
  v_cogs_target bigint;
  v_revenue_now bigint;
  v_deposit bigint;
  v_receivable bigint;
  v_net bigint;          -- what the client paid beyond the revenue target. Negative = owed by the client.
  v_lines jsonb;
  v_entry_date date;
  v_month date;
begin
  select * into v_p from public.projects where id = p_project_id for update;
  if not found then raise exception 'project not found' using errcode = 'P0002'; end if;
  v_dims := jsonb_build_object('project_id', v_p.id, 'client_id', v_p.client_id);

  select coalesce(sum(case when quantity = 0 then 0 else private.ratio(net_value, delivered_quantity, quantity) end), 0),
    coalesce(sum(net_value), 0), coalesce(bool_and(delivered_quantity = quantity), false)
    into v_revenue, v_value, v_all_delivered
  from public.project_deliverables where project_id = p_project_id;

  v_wip := private.ledger_net('1150', 'project', p_project_id);
  v_cogs := private.ledger_net('5000', 'project', p_project_id);
  v_revenue_now := -private.ledger_net('4000', 'project', p_project_id);
  v_deposit := -private.ledger_net('2100', 'project', p_project_id);
  v_receivable := private.ledger_net('1100', 'project', p_project_id);

  -- A cancelled project keeps no work in progress (SPEC 5). A contract worth nothing expenses its cost once delivered.
  v_cogs_target := case
    when v_p.lifecycle = 'cancelled' then v_wip + v_cogs
    when v_value > 0 then private.ratio(v_wip + v_cogs, v_revenue, v_value)
    when v_all_delivered then v_wip + v_cogs
    else 0 end;
  v_net := v_deposit - v_receivable - (v_revenue - v_revenue_now);

  v_lines := private.jline('2100', v_deposit - greatest(v_net, 0), v_dims)
    || private.jline('1100', greatest(-v_net, 0) - v_receivable, v_dims)
    || private.jline('4000', v_revenue_now - v_revenue, v_dims)
    || private.jline('5000', v_cogs_target - v_cogs, v_dims)
    || private.jline('1150', v_cogs - v_cogs_target, v_dims);
  if v_lines <> '[]' then
    -- The prefix keeps these entries apart from the entries of the document itself: a reversal must not touch them.
    -- Dated like the document that caused it. A reversal, a change order and a cancellation happen today: no date is found for them.
    select * into v_entry_date, v_month from private.posting_date(case when p_source_type not in ('reversal', 'delivery_reversal') then
      coalesce((select document_date from public.money_documents where id = p_source_id),
        (select delivered_on from public.project_deliveries where id = p_source_id),
        (select go_live_date from public.opening_balances where id = p_source_id)) end);
    perform private.post_journal_entry_checked(gen_random_uuid(), 'Reconciliation of ' || v_p.project_number, v_lines, v_entry_date,
      'reconcile_' || p_source_type, p_source_id, null, null, v_month);
  end if;
end $$;

create or replace view public.project_accounting with (security_invoker = true) as
select p.id as project_id, p.project_number, p.title, p.client_id, p.lifecycle, v.current_value as contract_value,
  m.received, m.cheques_pending, m.due - m.received as outstanding, m.deposit, m.receivable, m.revenue,
  m.expected_cost, m.actual_cost, m.cost_suppliers, m.cost_contractors, m.cost_custody, m.cost_direct,
  m.cost_of_sales, m.actual_cost - m.cost_of_sales as work_in_progress,
  m.revenue - m.cost_of_sales as gross_profit, p.lifecycle = 'active' as is_provisional,
  o.supplier_open, o.contractor_open, o.contractor_advances,
  case when m.received >= m.due then
      case when o.supplier_open = 0 and o.contractor_open = 0 and o.contractor_advances = 0 then 'settled' else 'paid' end
    when m.received > 0 then 'partially_paid' else 'unpaid' end as finance_state, m.cost_opening, m.opening_receivable
from public.projects p
join public.project_contract_value v on v.project_id = p.id
join public.project_open_balances o on o.project_id = p.id
cross join lateral (
  select l.*, d.expected_cost, c.cheques_pending, l.paid + l.opening_receivable - c.cheques_pending as received,
    case when p.lifecycle = 'cancelled' then l.revenue + l.kept else v.current_value end + l.opening_receivable as due
  from (
    select coalesce(sum(x.credit - x.debit) filter (where x.account_code in ('2100', '1100', '4000', '4100')), 0)::bigint as paid,
      coalesce(sum(x.credit - x.debit) filter (where x.account_code = '4100'), 0)::bigint as kept,
      coalesce(sum(x.credit - x.debit) filter (where x.account_code = '2100'), 0)::bigint as deposit,
      coalesce(sum(x.debit - x.credit) filter (where x.account_code = '1100'), 0)::bigint as receivable,
      coalesce(sum(x.credit - x.debit) filter (where x.account_code = '4000'), 0)::bigint as revenue,
      coalesce(sum(x.debit - x.credit) filter (where x.account_code = '5000'), 0)::bigint as cost_of_sales,
      coalesce(sum(x.debit - x.credit) filter (where x.account_code in ('1150', '5000')), 0)::bigint as actual_cost,
      -- A reversal counts where the reversed document did.
      coalesce(sum(x.debit - x.credit) filter (where x.account_code = '1150' and t.doc = 'supplier_bill'), 0)::bigint as cost_suppliers,
      coalesce(sum(x.debit - x.credit) filter (where x.account_code = '1150' and t.doc in ('contractor_acceptance', 'retention_release')), 0)::bigint as cost_contractors,
      coalesce(sum(x.debit - x.credit) filter (where x.account_code = '1150' and t.doc = 'custody_settlement'), 0)::bigint as cost_custody,
      coalesce(sum(x.debit - x.credit) filter (where x.account_code = '1150' and t.doc = 'expense'), 0)::bigint as cost_direct,
      coalesce(sum(x.debit - x.credit) filter (where x.account_code = '1150' and t.doc = 'opening_balance'), 0)::bigint as cost_opening,
      -- Owed since before go-live: due on top of the contract, and not money received when it is entered.
      coalesce(sum(x.debit - x.credit) filter (where x.account_code = '1100' and t.doc = 'opening_balance'), 0)::bigint as opening_receivable
    from public.journal_lines x join public.journal_entries e on e.id = x.entry_id
    left join public.journal_entries r on r.id = e.reverses_entry_id
    cross join lateral (select coalesce(r.source_type, e.source_type) as doc) t
    where x.project_id = p.id) l
  cross join lateral (select coalesce(sum(y.expected_cost), 0)::bigint as expected_cost from public.project_deliverables y where y.project_id = p.id) d
  cross join lateral (
    select coalesce(sum(z.amount), 0)::bigint as cheques_pending from public.money_document_lines z join public.money_documents q on q.id = z.document_id
    where z.project_id = p.id and q.doc_type = 'client_receipt' and q.cheque_state = 'pending') c
) m;

create or replace function public.set_project_lifecycle(p_project_id uuid, p_to text, p_reason text default null) returns void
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
  if p_to = 'completed' and v_p.lifecycle = 'active' then
    if v_p.opening_kind is distinct from 'client_balance' -- it has nothing to deliver
      and (select bool_and(delivered_quantity = quantity) from public.project_deliverables where project_id = p_project_id) is not true then
      raise exception 'not_fully_delivered: deliver everything or close with an exception' using errcode = '23514';
    end if;
    if (select finance_state from public.project_finance_state where project_id = p_project_id) is distinct from 'settled' then
      raise exception 'not_settled: the client, a supplier or a contractor still has an open balance' using errcode = '23514';
    end if;
  end if;
  perform set_config('app.audit_reason', coalesce(v_reason, ''), true);
  update public.projects set lifecycle = p_to, lifecycle_reason = v_reason, lifecycle_changed_at = now(), updated_at = now()
  where id = p_project_id;
  perform set_config('app.audit_reason', '', true);
  if p_to = 'cancelled' then
    perform private.reconcile_project(p_project_id, 'cancellation', p_project_id); -- writes the remaining WIP off to 5000
  end if;
end $$;

-- 3900 now: what the opening balances (and later corrections of them) left unexplained. Zero once it is resolved.
create view public.opening_balance_difference with (security_invoker = true) as
select coalesce(sum(credit - debit), 0)::bigint as difference from public.journal_lines
where account_code = '3900' having public.has_capability('finance.view');

-- ================================================================ client import
-- Finds clients that look like the rows of an import file, and rows that repeat an earlier row. Writes nothing.
-- p_rows: [{name, phone?, phone_alt?}]. row_no counts from 1. client_id is null when the match is another row (other_row).
create function public.find_client_duplicates(p_rows jsonb)
returns table (row_no int, matched_on text, client_id uuid, client_number text, client_name text, is_archived boolean, other_row int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_active_user();
  if coalesce(jsonb_typeof(p_rows), '') <> 'array' then
    raise exception 'lines_invalid: an array of rows is expected' using errcode = '22023';
  end if;
  return query
  with r as materialized (
    select n::int as n, nullif(public.normalize_arabic(x ->> 'name'), '') as name,
      array_remove(array[public.normalize_phone(x ->> 'phone'), public.normalize_phone(x ->> 'phone_alt')], null) as phones
    from jsonb_array_elements(p_rows) with ordinality t(x, n)
  )
  select r.n, m.matched, c.id, c.client_number, c.name, c.archived_at is not null, null::int
  from r join public.clients c on c.name_search = r.name or c.phone_normalized = any (r.phones) or c.phone_alt_normalized = any (r.phones)
  cross join lateral (values ('phone', coalesce(c.phone_normalized = any (r.phones) or c.phone_alt_normalized = any (r.phones), false)),
    ('name', coalesce(c.name_search = r.name, false))) m(matched, hit) where m.hit
  union all
  select r.n, m.matched, null, null, null, null, min(e.n)
  from r join r e on e.n < r.n and (e.name = r.name or e.phones && r.phones)
  cross join lateral (values ('phone', e.phones && r.phones), ('name', coalesce(e.name = r.name, false))) m(matched, hit) where m.hit
  group by r.n, m.matched
  order by 1, 2, 4;
end $$;

-- ================================================================ access
alter table public.opening_balances enable row level security;
create policy opening_balances_read on public.opening_balances for select to authenticated
  using (public.has_capability('finance.view') and public.has_capability('partners.view'));
grant select on public.opening_balances, public.opening_balance_difference to authenticated;
revoke execute on function private.guard_opening_agreement(), private.opening_net(text, uuid), private.guard_opening_balance(),
  private.create_opening_project(text, uuid, jsonb), private.apply_opening_balances(uuid, uuid, date, jsonb) from public, anon, authenticated;
revoke execute on function public.preview_opening_balances(date, jsonb), public.post_opening_balances(uuid, date, jsonb, text),
  public.reverse_opening_balances(uuid, text, uuid), public.find_client_duplicates(jsonb) from public, anon;
grant execute on function public.preview_opening_balances(date, jsonb), public.post_opening_balances(uuid, date, jsonb, text),
  public.reverse_opening_balances(uuid, text, uuid), public.find_client_duplicates(jsonb) to authenticated;
