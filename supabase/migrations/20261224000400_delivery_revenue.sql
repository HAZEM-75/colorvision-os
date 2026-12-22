-- Batch B, part 4: deliveries, revenue, project states, completion rules. Contract: docs/contracts/money.md
-- A delivery moves project_deliverables.delivered_quantity. private.reconcile_project then posts revenue and cost of sales.
-- Lock order: request id, project, deliverables (by id), delivery, then the ledger.

-- ================================================================ deliveries
create table public.project_deliveries (
  id uuid primary key,
  delivery_number text not null unique,
  project_id uuid not null references public.projects (id) on delete restrict,
  delivered_on date not null,
  recipient text not null constraint project_deliveries_recipient_required check (btrim(recipient) <> ''),
  note text,
  proof_file_id uuid references public.files (id) on delete restrict,
  state text not null default 'posted' check (state in ('posted', 'reversed')),
  reversed_at timestamptz,
  reversed_by uuid references public.profiles (id) on delete restrict,
  reversal_reason text,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  constraint project_deliveries_reversal check (
    (state = 'reversed') = (reversed_at is not null and btrim(coalesce(reversal_reason, '')) <> ''))
);
create index project_deliveries_project_idx on public.project_deliveries (project_id);

create table public.project_delivery_lines (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.project_deliveries (id) on delete restrict,
  deliverable_id uuid not null references public.project_deliverables (id) on delete restrict,
  quantity numeric(14,3) not null constraint project_delivery_lines_quantity check (quantity > 0),
  unique (delivery_id, deliverable_id)
);
create index project_delivery_lines_deliverable_idx on public.project_delivery_lines (deliverable_id);

create trigger project_deliveries_proof_file before insert on public.project_deliveries
  for each row execute function private.guard_file_ref('proof_file_id', 'proof');

create function private.guard_project_delivery() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_free text[] := array['state', 'reversed_at', 'reversed_by', 'reversal_reason'];
begin
  if old.state = 'reversed' or to_jsonb(new) - v_free <> to_jsonb(old) - v_free then
    raise exception 'document_locked: a delivery is reversed, not edited' using errcode = '55006';
  end if;
  return new;
end $$;
create trigger project_deliveries_guard before update on public.project_deliveries
  for each row execute function private.guard_project_delivery();
create trigger project_deliveries_audit after insert or update on public.project_deliveries
  for each row execute function private.audit_row_change('id');
create trigger project_deliveries_no_delete before delete on public.project_deliveries
  for each row execute function private.forbid_mutation();
create trigger project_deliveries_no_truncate before truncate on public.project_deliveries
  for each statement execute function private.forbid_mutation();
create trigger project_delivery_lines_no_change before update or delete on public.project_delivery_lines
  for each row execute function private.forbid_mutation();
create trigger project_delivery_lines_no_truncate before truncate on public.project_delivery_lines
  for each statement execute function private.forbid_mutation();

-- p_lines: [{deliverable_id, quantity}], each deliverable once.
create function public.confirm_delivery(p_request_id uuid, p_project_id uuid, p_lines jsonb, p_recipient text,
  p_delivered_on date default null, p_proof_file_id uuid default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_ids uuid[];
  v_l record;
begin
  perform private.require_capability('delivery.confirm');
  v_done := private.claim_request(p_request_id, jsonb_build_array('delivery', p_project_id, p_lines, p_recipient, p_delivered_on,
    p_proof_file_id, p_note), v_id);
  if v_done is not null then return v_done; end if;
  perform private.assert_entry_date_allowed(p_delivered_on);
  if coalesce(jsonb_typeof(p_lines), '') <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'lines_invalid: at least one line is required' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l
    where ((l ->> 'quantity')::numeric > 0 and (l ->> 'quantity')::numeric = round((l ->> 'quantity')::numeric, 3)) is not true)
    or (select count(*) <> count(distinct (l ->> 'deliverable_id')::uuid) from jsonb_array_elements(p_lines) l) then
    raise exception 'lines_invalid: a quantity above zero with at most 3 decimals, each deliverable once' using errcode = '22023';
  end if;

  perform private.lock_project(p_project_id, true);
  select array_agg((l ->> 'deliverable_id')::uuid) into v_ids from jsonb_array_elements(p_lines) l;
  perform 1 from public.project_deliverables where id = any (v_ids) order by id for update;
  if (select count(*) from public.project_deliverables where id = any (v_ids) and project_id = p_project_id) <> cardinality(v_ids) then
    raise exception 'deliverable not found in this project' using errcode = 'P0002';
  end if;
  for v_l in
    select d.id, d.deliverable_no, d.quantity - d.delivered_quantity as remaining, (l ->> 'quantity')::numeric as quantity
    from jsonb_array_elements(p_lines) l join public.project_deliverables d on d.id = (l ->> 'deliverable_id')::uuid
    order by d.deliverable_no
  loop
    if v_l.quantity > v_l.remaining then
      raise exception 'delivery_exceeds_quantity: item % has % left', v_l.deliverable_no, v_l.remaining using errcode = '23514';
    end if;
    if private.deliverable_qc_blocked(v_l.id) then
      raise exception 'qc_not_approved: item % still waits for quality approval', v_l.deliverable_no using errcode = '23514';
    end if;
  end loop;

  insert into public.project_deliveries (id, delivery_number, project_id, delivered_on, recipient, note, proof_file_id)
  values (v_id, private.next_document_number('DL'), p_project_id, coalesce(p_delivered_on, (now() at time zone 'Africa/Cairo')::date),
    btrim(p_recipient), nullif(btrim(p_note), ''), p_proof_file_id);
  insert into public.project_delivery_lines (delivery_id, deliverable_id, quantity)
  select v_id, (l ->> 'deliverable_id')::uuid, (l ->> 'quantity')::numeric from jsonb_array_elements(p_lines) l;
  update public.project_deliverables d set delivered_quantity = d.delivered_quantity + l.quantity
  from public.project_delivery_lines l where l.delivery_id = v_id and d.id = l.deliverable_id;
  perform private.reconcile_project(p_project_id, 'delivery', v_id);
  return v_id;
end $$;

-- Also possible on a cancelled project, which cannot be reopened. A completed or closed one is reopened first.
create function public.reverse_delivery(p_delivery_id uuid, p_reason text, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.project_deliveries;
  v_p public.projects;
begin
  perform private.require_capability('delivery.confirm');
  if private.claim_request(p_request_id, jsonb_build_array('reverse_delivery', p_delivery_id, p_reason), p_delivery_id) is not null then return; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  select * into v_d from public.project_deliveries where id = p_delivery_id;
  if not found then raise exception 'delivery not found' using errcode = 'P0002'; end if;
  v_p := private.lock_project(v_d.project_id, false);
  if v_p.lifecycle not in ('active', 'cancelled') then
    raise exception 'project_not_active: the project is %', v_p.lifecycle using errcode = '55006';
  end if;
  perform 1 from public.project_deliverables where id in (
    select deliverable_id from public.project_delivery_lines where delivery_id = p_delivery_id) order by id for update;
  select * into v_d from public.project_deliveries where id = p_delivery_id for update;
  if v_d.state = 'reversed' then raise exception 'already_reversed: the delivery is already reversed' using errcode = '55006'; end if;

  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.project_deliveries set state = 'reversed', reversed_at = now(), reversed_by = (select auth.uid()),
    reversal_reason = btrim(p_reason) where id = p_delivery_id;
  update public.project_deliverables d set delivered_quantity = d.delivered_quantity - l.quantity
  from public.project_delivery_lines l where l.delivery_id = p_delivery_id and d.id = l.deliverable_id;
  perform set_config('app.audit_reason', '', true);
  perform private.reconcile_project(v_d.project_id, 'delivery_reversal', p_delivery_id);
end $$;

-- ================================================================ deposit of a cancelled project kept as income
alter table public.money_documents
  drop constraint money_documents_doc_type_check,
  add constraint money_documents_doc_type_check check (doc_type in ('client_receipt', 'client_refund', 'supplier_bill', 'payment', 'advance',
    'advance_application', 'contractor_acceptance', 'retention_release', 'custody_give', 'custody_settlement', 'expense',
    'other_income', 'partner_capital', 'partner_withdrawal', 'cash_transfer', 'deposit_kept')),
  drop constraint money_documents_method,
  add constraint money_documents_method check ((method is not null) = (doc_type not in ('supplier_bill', 'advance_application',
    'contractor_acceptance', 'retention_release', 'custody_settlement', 'cash_transfer', 'deposit_kept'))),
  add constraint money_documents_deposit_kept check (doc_type <> 'deposit_kept' or (client_id is not null and description is not null));

-- 4100 carries the project here, so the money the client paid for the project can still be told. p_amount null = the whole deposit.
-- Reversed with reverse_money_document like any other document.
create function public.keep_project_deposit(p_request_id uuid, p_project_id uuid, p_reason text, p_amount bigint default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_p public.projects;
  v_available bigint;
  v_amount bigint;
  v_dims jsonb;
  v_number text;
begin
  perform private.require_capability('finance.post');
  v_done := private.claim_request(p_request_id, jsonb_build_array('keep_deposit', p_project_id, p_reason, p_amount), v_id);
  if v_done is not null then return v_done; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  v_p := private.lock_project(p_project_id, false);
  if v_p.lifecycle <> 'cancelled' then
    raise exception 'project_not_cancelled: only the deposit of a cancelled project can be kept' using errcode = '55006';
  end if;
  -- An uncleared cheque is not money yet.
  v_available := -private.ledger_net('2100', 'project', p_project_id)
    - (select coalesce(sum(l.amount), 0) from public.money_document_lines l join public.money_documents d on d.id = l.document_id
       where l.project_id = p_project_id and d.doc_type = 'client_receipt' and d.cheque_state = 'pending');
  v_amount := coalesce(p_amount, v_available);
  if v_amount <= 0 or v_amount > v_available then
    raise exception 'deposit_exceeded: the cleared deposit is %', greatest(v_available, 0) using errcode = '23514';
  end if;

  v_dims := jsonb_build_object('project_id', v_p.id, 'client_id', v_p.client_id);
  v_number := private.next_document_number('DK');
  insert into public.money_documents (id, doc_number, doc_type, document_date, amount, client_id, description, request_id)
  values (v_id, v_number, 'deposit_kept', (now() at time zone 'Africa/Cairo')::date, v_amount, v_p.client_id, btrim(p_reason), p_request_id);
  insert into public.money_document_lines (document_id, line_no, kind, project_id, amount) values (v_id, 1, 'refund', p_project_id, v_amount);
  perform private.post_journal_entry_checked(p_request_id, v_number || ' - ' || btrim(p_reason),
    private.jline('2100', v_amount, v_dims) || private.jline('4100', -v_amount, v_dims), null, 'deposit_kept', v_id);
  perform private.reconcile_project(p_project_id, 'deposit_kept', v_id);
  return v_id;
end $$;

-- ================================================================ views
-- Work items without the general ones, plus what was delivered.
create view public.project_production_state with (security_invoker = true) as
select p.id as project_id, case
    when d.any_quantity and d.all_delivered then 'delivered'
    when d.any_delivered then 'partially_delivered'
    when w.total = 0 then 'not_started'
    when w.finished = w.total then 'ready_for_delivery'
    when w.finished + w.in_review = w.total then 'in_review'
    when w.waiting = w.total then 'not_started'
    else 'in_progress' end as production_state
from public.projects p
cross join lateral (
  select coalesce(bool_or(x.quantity > 0), false) as any_quantity, coalesce(bool_and(x.delivered_quantity = x.quantity), false) as all_delivered,
    coalesce(bool_or(x.delivered_quantity > 0), false) as any_delivered
  from public.project_deliverables x where x.project_id = p.id) d
cross join lateral (
  select count(*) as total, count(*) filter (where x.state in ('approved', 'delivered', 'done')) as finished,
    count(*) filter (where x.state = 'pending_review') as in_review, count(*) filter (where x.state in ('draft', 'ready')) as waiting
  from public.work_items x where x.project_id = p.id and x.kind <> 'general' and x.state <> 'cancelled') w;

-- What each project still owes. A payment to a contractor names the project. A payment to a supplier does not, so it settles
-- the oldest bills first. Reversed entries and their reversals are left out.
-- The filter: without finance.view the ledger is hidden and every project would look settled. Code that runs as the owner sees it all.
create view public.project_open_balances with (security_invoker = true) as
with live as (
  select l.* , e.entry_date, e.created_at from public.journal_lines l join public.journal_entries e on e.id = l.entry_id
  where l.account_code = '2000' and l.supplier_id is not null and e.reverses_entry_id is null
    and not exists (select 1 from public.journal_entries r where r.reverses_entry_id = e.id)
), bills as (
  select l.project_id, l.credit, sum(l.credit) over (partition by l.supplier_id order by l.entry_date, l.created_at, l.id) as running,
    (select coalesce(sum(x.debit), 0) from live x where x.supplier_id = l.supplier_id) as settled
  from live l where l.credit > 0
), s as (
  select project_id, sum(least(credit, greatest(running - settled, 0)))::bigint as supplier_open from bills where project_id is not null group by 1
), k as (
  select project_id, sum(greatest(payable, 0) + greatest(retention, 0))::bigint as contractor_open, sum(advance)::bigint as contractor_advances
  from (
    select project_id, contractor_id, sum(credit - debit) filter (where account_code = '2000') as payable,
      sum(credit - debit) filter (where account_code = '2300') as retention,
      sum(debit - credit) filter (where account_code = '1310') as advance
    from public.journal_lines where contractor_id is not null and project_id is not null group by 1, 2) c
  group by 1
)
select p.id as project_id, coalesce(s.supplier_open, 0) as supplier_open, coalesce(k.contractor_open, 0) as contractor_open,
  coalesce(k.contractor_advances, 0) as contractor_advances
from public.projects p left join s on s.project_id = p.id left join k on k.project_id = p.id
where public.has_capability('finance.view') or not row_security_active('public.journal_lines');

-- received = cleared money of the client. Every movement with the client passes 2100, 1100, 4000 or (kept deposit) 4100.
-- due = the contract value, or for a cancelled project only what was delivered or kept.
create view public.project_accounting with (security_invoker = true) as
select p.id as project_id, p.project_number, p.title, p.client_id, p.lifecycle, v.current_value as contract_value,
  m.received, m.cheques_pending, m.due - m.received as outstanding, m.deposit, m.receivable, m.revenue,
  m.expected_cost, m.actual_cost, m.cost_suppliers, m.cost_contractors, m.cost_custody, m.cost_direct,
  m.cost_of_sales, m.actual_cost - m.cost_of_sales as work_in_progress,
  m.revenue - m.cost_of_sales as gross_profit, p.lifecycle = 'active' as is_provisional,
  o.supplier_open, o.contractor_open, o.contractor_advances,
  case when m.received >= m.due then
      case when o.supplier_open = 0 and o.contractor_open = 0 and o.contractor_advances = 0 then 'settled' else 'paid' end
    when m.received > 0 then 'partially_paid' else 'unpaid' end as finance_state
from public.projects p
join public.project_contract_value v on v.project_id = p.id
join public.project_open_balances o on o.project_id = p.id
cross join lateral (
  select l.*, d.expected_cost, c.cheques_pending, l.paid - c.cheques_pending as received,
    case when p.lifecycle = 'cancelled' then l.revenue + l.kept else v.current_value end as due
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
      coalesce(sum(x.debit - x.credit) filter (where x.account_code = '1150' and t.doc = 'expense'), 0)::bigint as cost_direct
    from public.journal_lines x join public.journal_entries e on e.id = x.entry_id
    left join public.journal_entries r on r.id = e.reverses_entry_id
    cross join lateral (select coalesce(r.source_type, e.source_type) as doc) t
    where x.project_id = p.id) l
  cross join lateral (select coalesce(sum(y.expected_cost), 0)::bigint as expected_cost from public.project_deliverables y where y.project_id = p.id) d
  cross join lateral (
    select coalesce(sum(z.amount), 0)::bigint as cheques_pending from public.money_document_lines z join public.money_documents q on q.id = z.document_id
    where z.project_id = p.id and q.doc_type = 'client_receipt' and q.cheque_state = 'pending') c
) m;

create view public.project_finance_state with (security_invoker = true) as
select project_id, finance_state from public.project_accounting;

-- ================================================================ lifecycle
-- Every move needs a reason except completing. Completing needs everything delivered and settled.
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
    if (select bool_and(delivered_quantity = quantity) from public.project_deliverables where project_id = p_project_id) is not true then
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

-- ================================================================ access
alter table public.project_deliveries enable row level security;
alter table public.project_delivery_lines enable row level security;
create policy project_deliveries_read on public.project_deliveries for select to authenticated using (public.is_active_user());
create policy project_delivery_lines_read on public.project_delivery_lines for select to authenticated using (public.is_active_user());
grant select on public.project_deliveries, public.project_delivery_lines, public.project_production_state, public.project_open_balances,
  public.project_accounting, public.project_finance_state to authenticated;

revoke execute on function private.guard_project_delivery() from public, anon, authenticated;
revoke execute on function public.confirm_delivery(uuid, uuid, jsonb, text, date, uuid, text), public.reverse_delivery(uuid, text, uuid),
  public.keep_project_deposit(uuid, uuid, text, bigint) from public, anon;
grant execute on function public.confirm_delivery(uuid, uuid, jsonb, text, date, uuid, text), public.reverse_delivery(uuid, text, uuid),
  public.keep_project_deposit(uuid, uuid, text, bigint) to authenticated;
