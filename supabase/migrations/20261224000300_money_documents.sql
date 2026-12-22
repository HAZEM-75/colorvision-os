-- Batch B, part 3: suppliers, contractors, money documents and the project reconciliation. Contract: docs/contracts/money.md
-- Every document is one row in money_documents (plus lines) and one journal entry. A posted document is never edited:
-- it is reversed. Lock order: request id, projects (by id), agreement, party, document, cash accounts, then the ledger.

-- ================================================================ deliverables
-- Revenue is net_value * delivered / quantity, so a value on a zero quantity could never be recognised.
alter table public.project_deliverables
  add constraint deliverable_zero_quantity_value check (quantity > 0 or net_value = 0);

-- ================================================================ setting
-- Equipment below this amount (piasters) is an operating expense. 0 = always a fixed asset.
-- The existing check is wrapped, not rewritten, so keys added by other migrations stay valid.
do $$
declare
  v_check text;
begin
  select substring(pg_get_constraintdef(oid) from '^CHECK (.*)$') into strict v_check from pg_constraint
  where conrelid = 'public.app_settings'::regclass and conname = 'app_settings_value_valid';
  execute format($f$alter table public.app_settings drop constraint app_settings_value_valid,
    add constraint app_settings_value_valid check (case when key = 'equipment.capitalise_from' then
      case when jsonb_typeof(value) = 'number' then value::numeric between 0 and 1000000000000000 and value::numeric %% 1 = 0
        else false end
      else %s end)$f$, v_check);
end $$;
insert into public.app_settings (key, value) values ('equipment.capitalise_from', '0');

-- ================================================================ parties
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  supplier_number text not null unique,
  name text not null constraint suppliers_name_required check (btrim(name) <> ''),
  name_search text generated always as (public.normalize_arabic(name)) stored,
  phone text,
  notes text,
  is_active boolean not null default true, -- hides it from pickers, open balances can still be settled
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid()
);
create table public.contractors (
  id uuid primary key default gen_random_uuid(),
  contractor_number text not null unique,
  name text not null constraint contractors_name_required check (btrim(name) <> ''),
  name_search text generated always as (public.normalize_arabic(name)) stored,
  phone text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid()
);
create table public.contractor_agreements (
  id uuid primary key default gen_random_uuid(),
  agreement_number text not null unique,
  contractor_id uuid not null references public.contractors (id) on delete restrict,
  project_id uuid not null references public.projects (id) on delete restrict,
  scope text not null constraint contractor_agreements_scope_required check (btrim(scope) <> ''),
  agreed_price bigint not null constraint contractor_agreements_price check (agreed_price between 1 and 1000000000000000),
  retention_percent numeric(5,2) not null default 0
    constraint contractor_agreements_retention check (retention_percent between 0 and 100),
  state text not null default 'active' check (state in ('active', 'cancelled')),
  cancel_reason text,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  constraint contractor_agreements_cancel check ((state = 'cancelled') = (btrim(coalesce(cancel_reason, '')) <> ''))
);
create index contractor_agreements_project_idx on public.contractor_agreements (project_id);
create index contractor_agreements_contractor_idx on public.contractor_agreements (contractor_id);

-- The foreign keys announced in the ledger migration. Nothing was ever posted outside local tests.
alter table public.journal_lines
  add constraint journal_lines_supplier_fk foreign key (supplier_id) references public.suppliers (id) on delete restrict,
  add constraint journal_lines_contractor_fk foreign key (contractor_id) references public.contractors (id) on delete restrict,
  add constraint journal_lines_employee_fk foreign key (employee_id) references public.profiles (id) on delete restrict;
alter table public.work_items
  add constraint work_items_contractor_fk foreign key (contractor_id) references public.contractors (id) on delete restrict;
create index journal_lines_client_idx on public.journal_lines (client_id) where client_id is not null;
create index journal_lines_supplier_idx on public.journal_lines (supplier_id) where supplier_id is not null;
create index journal_lines_contractor_idx on public.journal_lines (contractor_id) where contractor_id is not null;
create index journal_lines_employee_idx on public.journal_lines (employee_id) where employee_id is not null;
create index journal_lines_cash_idx on public.journal_lines (cash_account_id) where cash_account_id is not null;
create index journal_entries_source_idx on public.journal_entries (source_id) where source_id is not null;

-- ================================================================ documents
-- One row per finished request, so a repeated call returns the first result instead of posting again.
create table public.money_requests (
  request_id uuid primary key,
  payload_hash text not null,
  result_id uuid not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.money_documents (
  id uuid primary key,
  doc_number text not null unique,
  doc_type text not null check (doc_type in ('client_receipt', 'client_refund', 'supplier_bill', 'payment', 'advance',
    'advance_application', 'contractor_acceptance', 'retention_release', 'custody_give', 'custody_settlement', 'expense',
    'other_income', 'partner_capital', 'partner_withdrawal', 'cash_transfer')),
  state text not null default 'posted' check (state in ('posted', 'reversed')),
  document_date date not null,
  amount bigint not null constraint money_documents_amount check (amount between 1 and 1000000000000000),
  method text constraint money_documents_method_code check (method in ('cash', 'bank_transfer', 'instapay', 'wallet', 'cheque')),
  reference text,           -- receipt, transfer or cheque number. On a bill: the supplier's invoice number.
  cash_account_id uuid references public.cash_accounts (id) on delete restrict,
  to_cash_account_id uuid references public.cash_accounts (id) on delete restrict,
  client_id uuid references public.clients (id) on delete restrict,
  supplier_id uuid references public.suppliers (id) on delete restrict,
  contractor_id uuid references public.contractors (id) on delete restrict,
  agreement_id uuid references public.contractor_agreements (id) on delete restrict,
  employee_id uuid references public.profiles (id) on delete restrict,
  partner_id uuid references public.partners (id) on delete restrict,
  due_date date,            -- of the cheque or the bill
  description text,
  deduction_amount bigint not null default 0,
  deduction_reason text,
  retention_amount bigint not null default 0 check (retention_amount >= 0),
  warnings text[] not null default '{}',
  warning_reason text,
  override_reason text,     -- final contractor payment before QC approval
  cheque_state text constraint money_documents_cheque_state check (cheque_state in ('pending', 'issued', 'cleared', 'bounced', 'cancelled')),
  cheque_bank text,
  cheque_cleared_on date,
  cheque_cash_account_id uuid references public.cash_accounts (id) on delete restrict,
  cheque_warning_reason text,
  reversed_at timestamptz,
  reversed_by uuid references public.profiles (id) on delete restrict,
  reversal_reason text,
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  constraint money_documents_method check ((method is not null) = (doc_type not in
    ('supplier_bill', 'advance_application', 'contractor_acceptance', 'retention_release', 'custody_settlement', 'cash_transfer'))),
  constraint money_documents_cheque check ((method is not distinct from 'cheque') = (cheque_state is not null)
    and (cheque_state is null or doc_type in ('client_receipt', 'payment', 'advance'))
    and (cheque_state is distinct from 'cleared' or (cheque_cleared_on is not null and cheque_cash_account_id is not null))),
  constraint money_documents_cheque_number_required check (cheque_state is null or reference is not null),
  constraint money_documents_cash_account_required check (case
    when method = 'cheque' then cash_account_id is null
    when method is not null or doc_type = 'cash_transfer' then cash_account_id is not null
    else cash_account_id is null or doc_type = 'custody_settlement' end),
  constraint transfer_same_account check ((doc_type = 'cash_transfer') = (to_cash_account_id is not null)
    and (to_cash_account_id is null or to_cash_account_id is distinct from cash_account_id)),
  constraint money_documents_party check (
    num_nonnulls(client_id, supplier_id, contractor_id, employee_id, partner_id)
      = case when doc_type in ('expense', 'other_income', 'cash_transfer') then 0 else 1 end
    and (contractor_id is null) = (agreement_id is null)
    and case
      when doc_type in ('client_receipt', 'client_refund') then client_id is not null
      when doc_type = 'supplier_bill' then supplier_id is not null
      when doc_type in ('payment', 'advance', 'advance_application') then num_nonnulls(supplier_id, contractor_id) = 1
      when doc_type in ('contractor_acceptance', 'retention_release') then contractor_id is not null
      when doc_type in ('custody_give', 'custody_settlement') then employee_id is not null
      when doc_type in ('partner_capital', 'partner_withdrawal') then partner_id is not null
      else true end),
  constraint money_documents_deduction check (deduction_amount between 0 and amount
    and (deduction_amount = 0 or btrim(coalesce(deduction_reason, '')) <> '')
    and (deduction_amount = 0 or doc_type in ('contractor_acceptance', 'retention_release'))),
  constraint money_documents_warning check (cardinality(warnings) = 0 or warning_reason is not null or cheque_warning_reason is not null),
  constraint money_documents_reversal check (
    (state = 'reversed') = (reversed_at is not null and btrim(coalesce(reversal_reason, '')) <> '')
    and (cheque_state is null or (state = 'reversed') = (cheque_state in ('bounced', 'cancelled'))))
);
-- Hard block. The name is what the user interface looks for. Digits are compared in Latin form.
create unique index duplicate_reference on public.money_documents (doc_type, method, public.normalize_arabic(reference))
  where state = 'posted' and method is not null and reference is not null;
create index money_documents_client_idx on public.money_documents (client_id, document_date) where client_id is not null;
create index money_documents_supplier_idx on public.money_documents (supplier_id, document_date) where supplier_id is not null;
create index money_documents_agreement_idx on public.money_documents (agreement_id) where agreement_id is not null;
create index money_documents_date_idx on public.money_documents (document_date);

create table public.money_document_lines (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.money_documents (id) on delete restrict,
  line_no int not null check (line_no > 0),
  -- receipt, refund: money of the client, per project. The others say what was bought or that cash came back.
  kind text not null check (kind in ('receipt', 'refund', 'project_cost', 'operating_expense', 'equipment', 'cash_returned')),
  project_id uuid references public.projects (id) on delete restrict,
  expense_category_id uuid references public.expense_categories (id) on delete restrict,
  amount bigint not null constraint money_document_lines_amount check (amount between 1 and 1000000000000000),
  description text,
  unique (document_id, line_no),
  constraint money_document_lines_content check (
    (project_id is not null) = (kind in ('receipt', 'refund', 'project_cost'))
    and case kind when 'operating_expense' then expense_category_id is not null
      when 'equipment' then true else expense_category_id is null end)
);
create index money_document_lines_project_idx on public.money_document_lines (project_id) where project_id is not null;

-- A posted document changes only by reversal or by the life of its cheque. A reversed one is final.
create function private.guard_money_document() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_free text[] := array['state', 'reversed_at', 'reversed_by', 'reversal_reason', 'warnings',
    'cheque_state', 'cheque_cleared_on', 'cheque_cash_account_id', 'cheque_warning_reason'];
begin
  if old.state = 'reversed' or to_jsonb(new) - v_free <> to_jsonb(old) - v_free then
    raise exception 'document_locked: a posted document is reversed, not edited' using errcode = '55006';
  end if;
  return new;
end $$;
create trigger money_documents_guard before update on public.money_documents
  for each row execute function private.guard_money_document();

do $$
declare t text;
begin
  foreach t in array array['suppliers', 'contractors', 'contractor_agreements', 'money_documents'] loop
    execute format('create trigger %I after insert or update on public.%I
      for each row execute function private.audit_row_change(''id'')', t || '_audit', t);
    execute format('create trigger %I before delete on public.%I
      for each row execute function private.forbid_mutation()', t || '_no_delete', t);
  end loop;
  foreach t in array array['money_document_lines', 'money_requests'] loop
    execute format('create trigger %I before update or delete on public.%I
      for each row execute function private.forbid_mutation()', t || '_no_change', t);
  end loop;
  foreach t in array array['suppliers', 'contractors', 'contractor_agreements', 'money_documents', 'money_document_lines', 'money_requests'] loop
    execute format('create trigger %I before truncate on public.%I
      for each statement execute function private.forbid_mutation()', t || '_no_truncate', t);
  end loop;
end $$;

-- ================================================================ small helpers
-- Rounds a * b / c half away from zero. div() is exact, "/" is not.
create function private.ratio(p_a numeric, p_b numeric, p_c numeric) returns bigint
language sql immutable set search_path = '' as $$
  select (sign(p_a * p_b) * div(2 * abs(p_a * p_b) + p_c, 2 * p_c))::bigint
$$;

-- One journal line as an array: a positive amount is a debit, a negative one a credit, zero gives no line.
create function private.jline(p_account text, p_amount bigint, p_dims jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when p_amount = 0 then '[]'::jsonb else jsonb_build_array(jsonb_strip_nulls(p_dims)
    || jsonb_build_object('account', p_account, case when p_amount > 0 then 'debit' else 'credit' end, abs(p_amount))) end
$$;

-- Debit minus credit of one account for one value of one dimension. An unknown dimension or a null id gives 0.
create function private.ledger_net(p_account text, p_dim text, p_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(debit - credit), 0)::bigint from public.journal_lines
  where account_code = p_account and p_id = case p_dim when 'project' then project_id when 'supplier' then supplier_id
    when 'employee' then employee_id when 'cash' then cash_account_id end
$$;

-- Debit minus credit of one account over the live documents of one contractor agreement.
create function private.agreement_net(p_account text, p_agreement_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.debit - l.credit), 0)::bigint
  from public.money_documents d
  join public.journal_entries e on e.source_id = d.id and e.source_type = d.doc_type
  join public.journal_lines l on l.entry_id = e.id
  where d.agreement_id = p_agreement_id and d.state = 'posted' and l.account_code = p_account
$$;

-- Returns the result of an earlier identical request, or null after registering this one.
create function private.claim_request(p_request_id uuid, p_payload jsonb, p_result_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.money_requests;
begin
  if p_request_id is null then raise exception 'request_id is required' using errcode = '22004'; end if;
  -- A simultaneous second call waits here, then finds the row.
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select * into v_r from public.money_requests where request_id = p_request_id;
  if found then
    if v_r.payload_hash = md5(p_payload::text) then return v_r.result_id; end if;
    raise exception 'request_id_reused: % was already used with a different payload', p_request_id using errcode = '23505';
  end if;
  insert into public.money_requests (request_id, payload_hash, result_id) values (p_request_id, md5(p_payload::text), p_result_id);
  return null;
end $$;

create function private.require_warning_reason(p_warnings text[], p_reason text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if cardinality(p_warnings) > 0 and btrim(coalesce(p_reason, '')) = '' then
    raise exception 'warning_reason_required: %', array_to_string(p_warnings, ',')
      using errcode = '23514', detail = array_to_string(p_warnings, ',');
  end if;
end $$;

-- By id, so two documents over the same projects cannot deadlock.
create function private.lock_projects(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.projects where id = any (p_ids) order by id for update;
  if (select count(*) from public.projects where id = any (p_ids)) <> cardinality(p_ids) then
    raise exception 'project not found' using errcode = 'P0002';
  end if;
end $$;

-- True when nothing the contractor did on this project still waits for quality approval, or nothing is linked.
-- Linked = work items that require QC, of the same project and contractor.
-- shortcut: two agreements of one contractor on one project share their work items, add work_items.agreement_id if that matters.
create function private.contractor_qc_ok(p_agreement_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.work_items w join public.contractor_agreements a
      on a.project_id = w.project_id and a.contractor_id = w.contractor_id
    where a.id = p_agreement_id and w.requires_qc and w.state not in ('approved', 'delivered', 'done', 'cancelled'))
$$;

-- ================================================================ reconciliation
-- Brings the ledger of one project to the state its deliverables, costs and receipts call for, and posts only the
-- difference, today. Safe to call at any time: a second call posts nothing.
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
    perform private.post_journal_entry_checked(gen_random_uuid(), 'Reconciliation of ' || v_p.project_number, v_lines, null,
      'reconcile_' || p_source_type, p_source_id);
  end if;
end $$;

-- ================================================================ posting
-- The one path that creates a document. The public RPC checks the capability and fills the header.
create function private.post_money_document(d public.money_documents, p_lines jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_agreement public.contractor_agreements;
  v_projects uuid[];
  v_clients uuid[];
  v_kinds text[] := case d.doc_type
    when 'client_receipt' then '{receipt}' when 'client_refund' then '{refund}'
    when 'supplier_bill' then '{project_cost,operating_expense,equipment}'
    when 'expense' then '{project_cost,operating_expense,equipment}'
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
    insert into public.money_document_lines (document_id, line_no, kind, project_id, expense_category_id, amount, description)
    select v_id, n, l ->> 'kind', (l ->> 'project_id')::uuid, (l ->> 'expense_category_id')::uuid, (l ->> 'amount')::bigint,
      nullif(btrim(l ->> 'description'), '')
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

-- ================================================================ reversal
create function private.reverse_document(p_document_id uuid, p_reason text, p_cheque_state text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.money_documents;
  v_projects uuid[];
  v_id uuid;
begin
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  select * into d from public.money_documents where id = p_document_id;
  if not found then raise exception 'document not found' using errcode = 'P0002'; end if;
  select coalesce(array_agg(distinct l.project_id order by l.project_id), '{}') into v_projects
  from public.journal_entries e join public.journal_lines l on l.entry_id = e.id
  where e.source_id = d.id and e.source_type = d.doc_type and l.project_id is not null;
  perform private.lock_projects(v_projects);
  perform 1 from public.contractor_agreements where id = d.agreement_id for update;
  perform 1 from public.suppliers where id = d.supplier_id for no key update;
  select * into d from public.money_documents where id = p_document_id for update;
  if d.state = 'reversed' then raise exception 'already_reversed: the document is already reversed' using errcode = '55006'; end if;
  if p_cheque_state = 'bounced' and d.cheque_state is distinct from 'pending' then
    raise exception 'illegal_transition: % to bounced', d.cheque_state using errcode = '55006';
  end if;

  -- The document entry and, for a cleared cheque, its clearance. Reconciliation entries stay: they are redone below.
  for v_id in
    select e.id from public.journal_entries e where e.source_id = d.id and e.source_type in (d.doc_type, 'cheque_clearance')
      and not exists (select 1 from public.journal_entries r where r.reverses_entry_id = e.id)
    order by e.created_at desc
  loop
    perform private.reverse_journal_entry_internal(v_id, p_reason, gen_random_uuid());
  end loop;
  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.money_documents set state = 'reversed', reversed_at = now(), reversed_by = (select auth.uid()),
    reversal_reason = btrim(p_reason), cheque_state = case when cheque_state is not null then p_cheque_state end
  where id = d.id;
  perform set_config('app.audit_reason', '', true);

  -- An advance already applied, or retention already released, must be undone first.
  if (case when d.agreement_id is not null
      then private.agreement_net('1310', d.agreement_id) < 0 or private.agreement_net('2300', d.agreement_id) > 0
      else private.ledger_net('1310', 'supplier', d.supplier_id) < 0 end) then
    raise exception 'reversal_has_dependents: reverse the later document that used this one first' using errcode = '55006';
  end if;
  foreach v_id in array v_projects loop
    perform private.reconcile_project(v_id, 'reversal', d.id);
  end loop;
end $$;

-- ================================================================ public: parties
create function public.upsert_supplier(p_id uuid, p_name text, p_phone text default null, p_notes text default null,
  p_is_active boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_capability('finance.post');
  if p_id is null then
    insert into public.suppliers (supplier_number, name, phone, notes, is_active)
    values (private.next_document_number('SUP'), btrim(p_name), nullif(btrim(p_phone), ''), nullif(btrim(p_notes), ''), p_is_active)
    returning id into v_id;
  else
    update public.suppliers set name = btrim(p_name), phone = nullif(btrim(p_phone), ''), notes = nullif(btrim(p_notes), ''),
      is_active = p_is_active where id = p_id returning id into v_id;
    if not found then raise exception 'supplier not found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end $$;

create function public.upsert_contractor(p_id uuid, p_name text, p_phone text default null, p_notes text default null,
  p_is_active boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_capability('finance.post');
  if p_id is null then
    insert into public.contractors (contractor_number, name, phone, notes, is_active)
    values (private.next_document_number('CON'), btrim(p_name), nullif(btrim(p_phone), ''), nullif(btrim(p_notes), ''), p_is_active)
    returning id into v_id;
  else
    update public.contractors set name = btrim(p_name), phone = nullif(btrim(p_phone), ''), notes = nullif(btrim(p_notes), ''),
      is_active = p_is_active where id = p_id returning id into v_id;
    if not found then raise exception 'contractor not found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end $$;

create function public.create_contractor_agreement(p_request_id uuid, p_contractor_id uuid, p_project_id uuid, p_scope text,
  p_agreed_price bigint, p_retention_percent numeric default 0) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
begin
  perform private.require_capability('finance.post');
  v_done := private.claim_request(p_request_id, jsonb_build_array('agreement', p_contractor_id, p_project_id, p_scope,
    p_agreed_price, p_retention_percent), v_id);
  if v_done is not null then return v_done; end if;
  if p_retention_percent <> round(p_retention_percent, 2) then
    raise exception 'retention_percent has at most 2 decimals' using errcode = '22023';
  end if;
  perform private.lock_project(p_project_id, true);
  insert into public.contractor_agreements (id, agreement_number, contractor_id, project_id, scope, agreed_price, retention_percent)
  values (v_id, private.next_document_number('AG'), p_contractor_id, p_project_id, btrim(p_scope), p_agreed_price, p_retention_percent);
  return v_id;
end $$;

create function public.cancel_contractor_agreement(p_agreement_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_state text;
begin
  perform private.require_capability('finance.post');
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  select state into v_state from public.contractor_agreements where id = p_agreement_id for update;
  if not found then raise exception 'agreement not found' using errcode = 'P0002'; end if;
  if v_state <> 'active' then raise exception 'illegal_transition: % to cancelled', v_state using errcode = '55006'; end if;
  if exists (select 1 from public.money_documents where agreement_id = p_agreement_id and state = 'posted') then
    raise exception 'agreement_has_documents: reverse its documents first' using errcode = '55006';
  end if;
  update public.contractor_agreements set state = 'cancelled', cancel_reason = btrim(p_reason) where id = p_agreement_id;
end $$;

-- ================================================================ public: posting
create function public.post_client_receipt(p_request_id uuid, p_lines jsonb, p_method text, p_cash_account_id uuid default null,
  p_document_date date default null, p_reference text default null, p_cheque_bank text default null, p_due_date date default null,
  p_description text default null, p_warning_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'client_receipt'; d.request_id := p_request_id; d.method := p_method; d.cash_account_id := p_cash_account_id;
  d.document_date := p_document_date; d.reference := p_reference; d.cheque_bank := nullif(btrim(p_cheque_bank), '');
  d.due_date := p_due_date; d.description := p_description; d.warning_reason := p_warning_reason;
  return private.post_money_document(d, p_lines);
end $$;

create function public.post_client_refund(p_request_id uuid, p_project_id uuid, p_amount bigint, p_method text, p_cash_account_id uuid,
  p_document_date date default null, p_reference text default null, p_description text default null,
  p_warning_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'client_refund'; d.request_id := p_request_id; d.method := p_method; d.cash_account_id := p_cash_account_id;
  d.document_date := p_document_date; d.reference := p_reference; d.description := p_description; d.warning_reason := p_warning_reason;
  return private.post_money_document(d, jsonb_build_array(jsonb_build_object('project_id', p_project_id, 'amount', p_amount)));
end $$;

create function public.post_supplier_bill(p_request_id uuid, p_supplier_id uuid, p_lines jsonb, p_document_date date default null,
  p_reference text default null, p_due_date date default null, p_description text default null,
  p_warning_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'supplier_bill'; d.request_id := p_request_id; d.supplier_id := p_supplier_id; d.document_date := p_document_date;
  d.reference := p_reference; d.due_date := p_due_date; d.description := p_description; d.warning_reason := p_warning_reason;
  return private.post_money_document(d, p_lines);
end $$;

-- To a supplier (p_supplier_id) or a contractor (p_agreement_id), never both.
create function public.post_payment(p_request_id uuid, p_amount bigint, p_method text, p_supplier_id uuid default null,
  p_agreement_id uuid default null, p_cash_account_id uuid default null, p_document_date date default null,
  p_reference text default null, p_cheque_bank text default null, p_due_date date default null, p_description text default null,
  p_override_reason text default null, p_warning_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'payment'; d.request_id := p_request_id; d.amount := p_amount; d.method := p_method;
  d.supplier_id := p_supplier_id; d.agreement_id := p_agreement_id; d.cash_account_id := p_cash_account_id;
  d.document_date := p_document_date; d.reference := p_reference; d.cheque_bank := nullif(btrim(p_cheque_bank), '');
  d.due_date := p_due_date; d.description := p_description; d.override_reason := p_override_reason; d.warning_reason := p_warning_reason;
  return private.post_money_document(d);
end $$;

create function public.post_advance(p_request_id uuid, p_amount bigint, p_method text, p_supplier_id uuid default null,
  p_agreement_id uuid default null, p_cash_account_id uuid default null, p_document_date date default null,
  p_reference text default null, p_cheque_bank text default null, p_due_date date default null, p_description text default null,
  p_override_reason text default null, p_warning_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'advance'; d.request_id := p_request_id; d.amount := p_amount; d.method := p_method;
  d.supplier_id := p_supplier_id; d.agreement_id := p_agreement_id; d.cash_account_id := p_cash_account_id;
  d.document_date := p_document_date; d.reference := p_reference; d.cheque_bank := nullif(btrim(p_cheque_bank), '');
  d.due_date := p_due_date; d.description := p_description; d.override_reason := p_override_reason; d.warning_reason := p_warning_reason;
  return private.post_money_document(d);
end $$;

create function public.apply_advance(p_request_id uuid, p_amount bigint, p_supplier_id uuid default null, p_agreement_id uuid default null,
  p_document_date date default null, p_description text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'advance_application'; d.request_id := p_request_id; d.amount := p_amount; d.supplier_id := p_supplier_id;
  d.agreement_id := p_agreement_id; d.document_date := p_document_date; d.description := p_description;
  return private.post_money_document(d);
end $$;

-- p_amount is the value of the accepted work before the deduction and the retention.
create function public.accept_contractor_work(p_request_id uuid, p_agreement_id uuid, p_amount bigint, p_deduction bigint default 0,
  p_deduction_reason text default null, p_document_date date default null, p_description text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'contractor_acceptance'; d.request_id := p_request_id; d.agreement_id := p_agreement_id; d.amount := p_amount;
  d.deduction_amount := p_deduction; d.deduction_reason := p_deduction_reason; d.document_date := p_document_date;
  d.description := p_description;
  return private.post_money_document(d);
end $$;

-- p_amount leaves the retention. The deduction stays with the company and lowers the project cost, the rest becomes payable.
create function public.release_retention(p_request_id uuid, p_agreement_id uuid, p_amount bigint, p_deduction bigint default 0,
  p_deduction_reason text default null, p_document_date date default null, p_description text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'retention_release'; d.request_id := p_request_id; d.agreement_id := p_agreement_id; d.amount := p_amount;
  d.deduction_amount := p_deduction; d.deduction_reason := p_deduction_reason; d.document_date := p_document_date;
  d.description := p_description;
  return private.post_money_document(d);
end $$;

create function public.give_custody(p_request_id uuid, p_employee_id uuid, p_amount bigint, p_method text, p_cash_account_id uuid,
  p_document_date date default null, p_reference text default null, p_description text default null,
  p_warning_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'custody_give'; d.request_id := p_request_id; d.employee_id := p_employee_id; d.amount := p_amount;
  d.method := p_method; d.cash_account_id := p_cash_account_id; d.document_date := p_document_date; d.reference := p_reference;
  d.description := p_description; d.warning_reason := p_warning_reason;
  return private.post_money_document(d);
end $$;

-- p_cash_account_id only with a cash_returned line.
create function public.settle_custody(p_request_id uuid, p_employee_id uuid, p_lines jsonb, p_cash_account_id uuid default null,
  p_document_date date default null, p_description text default null, p_warning_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'custody_settlement'; d.request_id := p_request_id; d.employee_id := p_employee_id;
  d.cash_account_id := p_cash_account_id; d.document_date := p_document_date; d.description := p_description;
  d.warning_reason := p_warning_reason;
  return private.post_money_document(d, p_lines);
end $$;

-- Bought and paid on the spot: operating expense, equipment, or a direct project cost.
create function public.post_expense(p_request_id uuid, p_lines jsonb, p_method text, p_cash_account_id uuid,
  p_document_date date default null, p_reference text default null, p_description text default null,
  p_warning_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'expense'; d.request_id := p_request_id; d.method := p_method; d.cash_account_id := p_cash_account_id;
  d.document_date := p_document_date; d.reference := p_reference; d.description := p_description; d.warning_reason := p_warning_reason;
  return private.post_money_document(d, p_lines);
end $$;

create function public.post_other_income(p_request_id uuid, p_amount bigint, p_method text, p_cash_account_id uuid, p_description text,
  p_document_date date default null, p_reference text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  if btrim(coalesce(p_description, '')) = '' then
    raise exception 'description_required: say where the income came from' using errcode = '22023';
  end if;
  d.doc_type := 'other_income'; d.request_id := p_request_id; d.amount := p_amount; d.method := p_method;
  d.cash_account_id := p_cash_account_id; d.description := p_description; d.document_date := p_document_date; d.reference := p_reference;
  return private.post_money_document(d);
end $$;

create function public.post_partner_capital(p_request_id uuid, p_partner_id uuid, p_amount bigint, p_method text, p_cash_account_id uuid,
  p_document_date date default null, p_reference text default null, p_description text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'partner_capital'; d.request_id := p_request_id; d.partner_id := p_partner_id; d.amount := p_amount;
  d.method := p_method; d.cash_account_id := p_cash_account_id; d.document_date := p_document_date; d.reference := p_reference;
  d.description := p_description;
  return private.post_money_document(d);
end $$;

create function public.post_partner_withdrawal(p_request_id uuid, p_partner_id uuid, p_amount bigint, p_method text, p_cash_account_id uuid,
  p_document_date date default null, p_reference text default null, p_description text default null,
  p_warning_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  perform private.require_capability('partners.withdraw');
  d.doc_type := 'partner_withdrawal'; d.request_id := p_request_id; d.partner_id := p_partner_id; d.amount := p_amount;
  d.method := p_method; d.cash_account_id := p_cash_account_id; d.document_date := p_document_date; d.reference := p_reference;
  d.description := p_description; d.warning_reason := p_warning_reason;
  return private.post_money_document(d);
end $$;

create function public.transfer_cash(p_request_id uuid, p_from_cash_account_id uuid, p_to_cash_account_id uuid, p_amount bigint,
  p_document_date date default null, p_reference text default null, p_description text default null,
  p_warning_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.money_documents;
begin
  perform private.require_capability('finance.post');
  d.doc_type := 'cash_transfer'; d.request_id := p_request_id; d.cash_account_id := p_from_cash_account_id;
  d.to_cash_account_id := p_to_cash_account_id; d.amount := p_amount; d.document_date := p_document_date; d.reference := p_reference;
  d.description := p_description; d.warning_reason := p_warning_reason;
  return private.post_money_document(d);
end $$;

-- ================================================================ public: reversal and cheques
create function public.reverse_money_document(p_document_id uuid, p_reason text, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_capability('finance.reverse');
  if private.claim_request(p_request_id, jsonb_build_array('reverse', p_document_id, p_reason), p_document_id) is null then
    perform private.reverse_document(p_document_id, p_reason, 'cancelled');
  end if;
end $$;

-- The bank returned a client cheque: the receipt is reversed and the client owes the money again.
create function public.bounce_cheque(p_document_id uuid, p_reason text, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_capability('finance.reverse');
  if private.claim_request(p_request_id, jsonb_build_array('bounce', p_document_id, p_reason), p_document_id) is null then
    perform private.reverse_document(p_document_id, p_reason, 'bounced');
  end if;
end $$;

-- Client cheque: 1020 becomes cash. Issued cheque: 2050 leaves the bank.
create function public.clear_cheque(p_document_id uuid, p_cash_account_id uuid, p_request_id uuid, p_cleared_on date default null,
  p_warning_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.money_documents;
  v_date date := coalesce(p_cleared_on, (now() at time zone 'Africa/Cairo')::date);
  v_active boolean;
  v_warnings text[] := '{}';
  v_dims jsonb;
  v_entry_date date;
  v_month date;
begin
  perform private.require_capability('finance.post');
  if private.claim_request(p_request_id, jsonb_build_array('clear', p_document_id, p_cash_account_id, p_cleared_on, p_warning_reason),
    p_document_id) is not null then return; end if;
  select * into d from public.money_documents where id = p_document_id for update;
  if not found then raise exception 'document not found' using errcode = 'P0002'; end if;
  if (d.cheque_state in ('pending', 'issued')) is not true then
    raise exception 'illegal_transition: % to cleared', d.cheque_state using errcode = '55006';
  end if;
  perform private.assert_entry_date_allowed(v_date);
  if v_date < d.document_date then
    raise exception 'cleared_before_document: a cheque cannot clear before it was recorded' using errcode = '22023';
  end if;
  select is_active into v_active from public.cash_accounts where id = p_cash_account_id for no key update;
  if not found then raise exception 'cash account not found' using errcode = 'P0002'; end if;
  if not v_active then raise exception 'cash_account_inactive: the cash account is not active' using errcode = '23514'; end if;
  if d.cheque_state = 'issued' and private.ledger_net('1010', 'cash', p_cash_account_id) < d.amount then
    v_warnings := '{cash_below_zero}';
  end if;
  perform private.require_warning_reason(v_warnings, p_warning_reason);

  v_dims := jsonb_build_object('client_id', d.client_id, 'supplier_id', d.supplier_id, 'contractor_id', d.contractor_id,
    'project_id', (select project_id from public.contractor_agreements where id = d.agreement_id));
  select * into v_entry_date, v_month from private.posting_date(v_date);
  perform private.post_journal_entry_checked(p_request_id, 'Cheque cleared - ' || d.doc_number, case d.cheque_state
      when 'pending' then private.jline('1010', d.amount, jsonb_build_object('cash_account_id', p_cash_account_id))
        || private.jline('1020', -d.amount, v_dims)
      else private.jline('2050', d.amount, v_dims)
        || private.jline('1010', -d.amount, jsonb_build_object('cash_account_id', p_cash_account_id)) end,
    v_entry_date, 'cheque_clearance', d.id, null, null, v_month);
  update public.money_documents set cheque_state = 'cleared', cheque_cleared_on = v_date, cheque_cash_account_id = p_cash_account_id,
    warnings = warnings || v_warnings,
    cheque_warning_reason = case when cardinality(v_warnings) > 0 then btrim(p_warning_reason) else cheque_warning_reason end
  where id = d.id;
end $$;

-- Corrects a clearance recorded by mistake. The cheque waits again.
create function public.undo_cheque_clearance(p_document_id uuid, p_reason text, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.money_documents;
  v_entry uuid;
begin
  perform private.require_capability('finance.reverse');
  if private.claim_request(p_request_id, jsonb_build_array('undo_clear', p_document_id, p_reason), p_document_id) is not null then return; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  select * into d from public.money_documents where id = p_document_id for update;
  if not found then raise exception 'document not found' using errcode = 'P0002'; end if;
  if d.cheque_state is distinct from 'cleared' then
    raise exception 'illegal_transition: the cheque is not cleared' using errcode = '55006';
  end if;
  select e.id into strict v_entry from public.journal_entries e where e.source_id = d.id and e.source_type = 'cheque_clearance'
    and not exists (select 1 from public.journal_entries r where r.reverses_entry_id = e.id);
  perform private.reverse_journal_entry_internal(v_entry, p_reason, p_request_id);
  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.money_documents set cheque_state = case when doc_type = 'client_receipt' then 'pending' else 'issued' end,
    cheque_cleared_on = null, cheque_cash_account_id = null where id = d.id;
  perform set_config('app.audit_reason', '', true);
end $$;

-- ================================================================ read views
-- All read the ledger under the caller's own rights (finance.view). Parties are readable without it, so views that start
-- from a party filter on the capability: a hidden ledger must not look like a zero balance.
create view public.cheques with (security_invoker = true) as
select d.id as document_id, d.doc_number, case when d.doc_type = 'client_receipt' then 'in' else 'out' end as direction,
  d.cheque_state, d.reference as cheque_number, d.cheque_bank, d.amount, d.document_date, d.due_date, d.cheque_cleared_on,
  d.cheque_cash_account_id, d.client_id, d.supplier_id, d.contractor_id, d.agreement_id,
  coalesce(c.name, s.name, k.name) as party_name, d.reversal_reason
from public.money_documents d
left join public.clients c on c.id = d.client_id
left join public.suppliers s on s.id = d.supplier_id
left join public.contractors k on k.id = d.contractor_id
where d.cheque_state is not null;

create view public.cash_account_balances with (security_invoker = true) as
select c.id as cash_account_id, c.name, c.is_active, coalesce(sum(l.debit - l.credit), 0)::bigint as balance
from public.cash_accounts c left join public.journal_lines l on l.cash_account_id = c.id and l.account_code = '1010'
group by c.id;

create view public.custody_balances with (security_invoker = true) as
select p.id as employee_id, p.display_name_ar as employee_name, sum(l.debit - l.credit)::bigint as balance
from public.profiles p join public.journal_lines l on l.employee_id = p.id and l.account_code = '1300'
group by p.id;

create view public.supplier_balances with (security_invoker = true) as
select s.id as supplier_id, s.supplier_number, s.name, s.is_active,
  coalesce(sum(l.credit - l.debit) filter (where l.account_code = '2000'), 0)::bigint as payable,
  coalesce(sum(l.debit - l.credit) filter (where l.account_code = '1310'), 0)::bigint as advances,
  coalesce(sum(l.credit - l.debit) filter (where l.account_code = '2050'), 0)::bigint as cheques_issued
from public.suppliers s left join public.journal_lines l on l.supplier_id = s.id
where public.has_capability('finance.view')
group by s.id;

create view public.contractor_balances with (security_invoker = true) as
select c.id as contractor_id, c.contractor_number, c.name, c.is_active,
  coalesce(sum(l.credit - l.debit) filter (where l.account_code = '2000'), 0)::bigint as payable,
  coalesce(sum(l.debit - l.credit) filter (where l.account_code = '1310'), 0)::bigint as advances,
  coalesce(sum(l.credit - l.debit) filter (where l.account_code = '2300'), 0)::bigint as retention,
  coalesce(sum(l.credit - l.debit) filter (where l.account_code = '2050'), 0)::bigint as cheques_issued
from public.contractors c left join public.journal_lines l on l.contractor_id = c.id
where public.has_capability('finance.view')
group by c.id;

-- Same figures as private.agreement_net: live documents only.
create view public.contractor_agreement_balances with (security_invoker = true) as
select a.id as agreement_id, a.agreement_number, a.contractor_id, c.name as contractor_name, a.project_id, p.project_number,
  a.scope, a.agreed_price, a.retention_percent, a.state, d.accepted, d.deductions, d.paid,
  j.payable, j.advances, j.retention
from public.contractor_agreements a
join public.contractors c on c.id = a.contractor_id
join public.projects p on p.id = a.project_id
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
  where m.agreement_id = a.id and m.state = 'posted') j;

-- One statement for every kind of party. Filter on party_type and party_id, order by entry_date, seq.
-- Positive amount: client owes more, employee holds more; supplier, contractor and partner are owed more by the company.
-- Moves between accounts of the same party cancel out and leave no row (deposit to receivable, advance applied, retention).
create view public.party_statement with (security_invoker = true) as
select x.*, sum(x.amount) over (partition by x.party_type, x.party_id order by x.entry_date, x.seq)::bigint as balance
from (
  select p.party_type, p.party_id, e.entry_date, min(l.id) as seq, e.id as entry_id, e.entry_number, e.relates_to_month,
    e.source_type, e.source_id, e.description, e.reverses_entry_id, l.project_id,
    (sum(l.debit - l.credit) * p.sign)::bigint as amount
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  cross join lateral (values
    ('client', l.client_id, array['1100', '2100'], 1), ('employee', l.employee_id, array['1300'], 1),
    ('supplier', l.supplier_id, array['2000', '1310'], -1), ('contractor', l.contractor_id, array['2000', '1310', '2300'], -1),
    ('partner', l.partner_id, array['3100'], -1), ('partner_capital', l.partner_id, array['3000'], -1)
  ) p(party_type, party_id, accounts, sign)
  where p.party_id is not null and l.account_code = any (p.accounts)
    and (p.party_type not in ('partner', 'partner_capital') or public.has_capability('partners.view'))
  group by p.party_type, p.party_id, p.sign, e.id, l.project_id
  having sum(l.debit - l.credit) <> 0
) x;

-- One row per month that has postings. The company result of a range is the sum of its rows.
create view public.profit_summary with (security_invoker = true) as
select p.period_month, p.state <> 'closed' as is_provisional,
  coalesce(sum(l.credit - l.debit) filter (where l.account_code = '4000'), 0)::bigint as project_revenue,
  coalesce(sum(l.credit - l.debit) filter (where l.account_code = '4100'), 0)::bigint as other_income,
  coalesce(sum(l.debit - l.credit) filter (where l.account_code = '5000'), 0)::bigint as cost_of_sales,
  coalesce(sum(l.debit - l.credit) filter (where l.account_code = '5100'), 0)::bigint as stock_losses,
  coalesce(sum(l.debit - l.credit) filter (where l.account_code = '6000'), 0)::bigint as operating_expenses,
  coalesce(sum(l.debit - l.credit) filter (where l.account_code = '6100'), 0)::bigint as depreciation,
  coalesce(sum(l.debit - l.credit) filter (where l.account_code = '7000'), 0)::bigint as other_expenses,
  coalesce(sum(l.credit - l.debit) filter (where l.account_code >= '4000'), 0)::bigint as net_profit
from public.accounting_periods p
join public.journal_entries e on e.period_id = p.id
join public.journal_lines l on l.entry_id = e.id
group by p.id;

-- ================================================================ access
do $$
declare t text;
begin
  foreach t in array array['suppliers', 'contractors', 'contractor_agreements', 'money_documents', 'money_document_lines', 'money_requests'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
-- money_requests has no policy: nobody reads it.
create policy suppliers_read on public.suppliers for select to authenticated using (public.is_active_user());
create policy contractors_read on public.contractors for select to authenticated using (public.is_active_user());
create policy contractor_agreements_read on public.contractor_agreements for select to authenticated using (public.has_capability('finance.view'));
create policy money_documents_read on public.money_documents for select to authenticated
  using (public.has_capability('finance.view') and (partner_id is null or public.has_capability('partners.view')));
create policy money_document_lines_read on public.money_document_lines for select to authenticated using (public.has_capability('finance.view'));
grant select on public.suppliers, public.contractors, public.contractor_agreements, public.money_documents, public.money_document_lines,
  public.cheques, public.cash_account_balances, public.custody_balances, public.supplier_balances, public.contractor_balances,
  public.contractor_agreement_balances, public.party_statement, public.profit_summary to authenticated;

revoke execute on function private.guard_money_document(), private.ratio(numeric, numeric, numeric), private.jline(text, bigint, jsonb),
  private.ledger_net(text, text, uuid), private.agreement_net(text, uuid), private.claim_request(uuid, jsonb, uuid),
  private.require_warning_reason(text[], text), private.lock_projects(uuid[]), private.contractor_qc_ok(uuid),
  private.post_money_document(public.money_documents, jsonb), private.reverse_document(uuid, text, text)
from public, anon, authenticated;

do $$
declare f regprocedure;
begin
  foreach f in array array(select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (
    'upsert_supplier', 'upsert_contractor', 'create_contractor_agreement', 'cancel_contractor_agreement', 'post_client_receipt',
    'post_client_refund', 'post_supplier_bill', 'post_payment', 'post_advance', 'apply_advance', 'accept_contractor_work',
    'release_retention', 'give_custody', 'settle_custody', 'post_expense', 'post_other_income', 'post_partner_capital',
    'post_partner_withdrawal', 'transfer_cash', 'reverse_money_document', 'bounce_cheque', 'clear_cheque', 'undo_cheque_clearance'))
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
