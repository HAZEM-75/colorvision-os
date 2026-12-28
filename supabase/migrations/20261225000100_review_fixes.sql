-- Fixes from the owner's review of batch B (docs/overnight-spec.md, part 1, items 1 to 7).
-- Contract: docs/contracts/review-fixes-opening.md. Copies of earlier functions differ only where a rule changed.

-- ================================================================ 1, 2, 4. quality approval per piece
-- Every deliverable needs an approval, or a written waiver ("لا يحتاج مراجعة").
alter table public.project_deliverables
  add column qc_waived_reason text,
  add column qc_waived_at timestamptz,
  add column qc_waived_by uuid references public.profiles (id) on delete restrict,
  add constraint project_deliverables_qc_waiver check (
    num_nulls(qc_waived_reason, qc_waived_at, qc_waived_by) in (0, 3) and btrim(coalesce(qc_waived_reason, 'x')) <> '');

-- How many pieces passed. For each kind of reviewed work (printing, execution) of the deliverable:
--   at most the quantity of its approved items, and
--   at most the quantity of the deliverable less the quantity of its items that are not approved.
-- The deliverable takes the lowest kind. So a second part of the same pieces blocks them all, while an item for extra pieces
-- blocks only those. An item cancelled after it was submitted still counts as not approved, until a later approved item of
-- the same kind and size replaces it. A waiver stands in for the approvals, not for work that is still open.
create view public.deliverable_quality with (security_invoker = true) as
select d.id as deliverable_id, d.project_id, d.quantity, d.delivered_quantity, a.approved_quantity,
  greatest(a.approved_quantity - d.delivered_quantity, 0) as deliverable_now,
  d.qc_waived_reason, d.qc_waived_at, d.qc_waived_by, p.display_name_ar as qc_waived_by_name
from public.project_deliverables d
left join public.profiles p on p.id = d.qc_waived_by
cross join lateral (
  select greatest(coalesce(min(least(case when d.qc_waived_at is null then k.approved else d.quantity end, d.quantity - k.open)),
    case when d.qc_waived_at is null then 0 else d.quantity end), 0) as approved_quantity
  from (
    select coalesce(sum(w.quantity) filter (where w.state in ('approved', 'delivered', 'done')), 0) as approved,
      coalesce(sum(coalesce(w.quantity, d.quantity)) filter (where w.state not in ('approved', 'delivered', 'done')), 0) as open
    from public.work_items w
    where w.deliverable_id = d.id and w.requires_qc and (w.state <> 'cancelled' or (d.qc_waived_at is null
      and exists (select 1 from public.qc_cycles c where c.work_item_id = w.id and c.submitted_at is not null)
      and not exists (select 1 from public.work_items r where r.deliverable_id = w.deliverable_id and r.kind = w.kind
        and r.state in ('approved', 'delivered', 'done') and r.created_at > w.created_at and r.quantity >= w.quantity)))
    group by w.kind) k
) a;
grant select on public.deliverable_quality to authenticated;

-- True when no further piece may leave.
create or replace function private.deliverable_qc_blocked(p_deliverable_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select delivered_quantity < quantity and deliverable_now = 0
    from public.deliverable_quality where deliverable_id = p_deliverable_id), true)
$$;

create function private.set_qc_waiver(p_deliverable_id uuid, p_reason text, p_waived boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.project_deliverables;
begin
  if not (public.has_capability('qc.review') or public.has_capability('delivery.confirm')) then
    raise exception 'permission denied: qc.review or delivery.confirm' using errcode = '42501';
  end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  select * into v_d from public.project_deliverables where id = p_deliverable_id;
  if not found then raise exception 'deliverable not found' using errcode = 'P0002'; end if;
  perform private.lock_project(v_d.project_id, true);
  select * into v_d from public.project_deliverables where id = p_deliverable_id for update;
  if (v_d.qc_waived_at is not null) = p_waived then
    raise exception 'illegal_transition: the waiver is already in this state' using errcode = '55006';
  end if;
  if p_waived and exists (select 1 from public.work_items where deliverable_id = p_deliverable_id and requires_qc
      and state not in ('approved', 'delivered', 'done', 'cancelled')) then
    raise exception 'qc_in_progress: this item has work that waits for quality approval' using errcode = '55006';
  end if;
  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.project_deliverables set qc_waived_reason = case when p_waived then btrim(p_reason) end,
    qc_waived_at = case when p_waived then now() end, qc_waived_by = case when p_waived then (select auth.uid()) end
  where id = p_deliverable_id;
  perform set_config('app.audit_reason', '', true);
end $$;

create function public.waive_deliverable_qc(p_deliverable_id uuid, p_reason text) returns void
language sql security definer set search_path = '' as $$ select private.set_qc_waiver(p_deliverable_id, p_reason, true) $$;
create function public.unwaive_deliverable_qc(p_deliverable_id uuid, p_reason text) returns void
language sql security definer set search_path = '' as $$ select private.set_qc_waiver(p_deliverable_id, p_reason, false) $$;

create or replace function public.confirm_delivery(p_request_id uuid, p_project_id uuid, p_lines jsonb, p_recipient text,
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
    select d.id, d.deliverable_no, d.quantity - d.delivered_quantity as remaining, q.deliverable_now, (l ->> 'quantity')::numeric as quantity
    from jsonb_array_elements(p_lines) l join public.project_deliverables d on d.id = (l ->> 'deliverable_id')::uuid
      join public.deliverable_quality q on q.deliverable_id = d.id
    order by d.deliverable_no
  loop
    if v_l.quantity > v_l.remaining then
      raise exception 'delivery_exceeds_quantity: item % has % left', v_l.deliverable_no, v_l.remaining using errcode = '23514';
    end if;
    if v_l.quantity > v_l.deliverable_now then
      raise exception 'qc_not_approved: item % has % approved pieces left to deliver', v_l.deliverable_no, trim_scale(v_l.deliverable_now) using errcode = '23514';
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

-- ================================================================ 3. reviewers
-- Everyone who was assignee or supervisor since the current cycle began. Restarts when a cycle ends in rework.
alter table public.work_items add column cycle_participants uuid[] not null default '{}';

-- Named to run after work_items_guard, which can itself move the state to rework.
create function private.track_cycle_participants() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.state in ('delivered', 'done', 'cancelled') then return new; end if;
    -- Leaving the deliverable after a review would lift its block, whatever state the item went back to.
    if new.deliverable_id is distinct from old.deliverable_id and old.deliverable_id is not null
      and exists (select 1 from public.qc_cycles where work_item_id = new.id and submitted_at is not null) then
      raise exception 'work_item_locked: reviewed work stays on its deliverable' using errcode = '55006';
    end if;
    if new.state = 'rework' and old.state in ('pending_review', 'approved') then
      new.cycle_participants := '{}';
    else
      new.cycle_participants := new.cycle_participants || array[old.assignee_id, old.supervisor_id];
    end if;
  end if;
  new.cycle_participants := array(select distinct x from unnest(new.cycle_participants || array[new.assignee_id, new.supervisor_id]) x
    where x is not null order by x);
  return new;
end $$;
create trigger work_items_participants before insert or update on public.work_items
  for each row execute function private.track_cycle_participants();

create or replace function private.assert_reviewer(p_item public.work_items, p_reviewer_id uuid, p_submitted_by uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_reviewer_id is null then raise exception 'reviewer_required: assign a reviewer first' using errcode = '23514'; end if;
  if p_reviewer_id in (p_item.assignee_id, p_item.supervisor_id, p_submitted_by) or p_reviewer_id = any (p_item.cycle_participants)
    or exists (
      select 1 from public.qc_photos q join public.qc_cycles c on c.id = q.cycle_id join public.files f on f.id = q.file_id
      where c.work_item_id = p_item.id and c.state = 'open' and p_reviewer_id in (q.added_by, f.uploaded_by)) then
    raise exception 'reviewer_conflict: the reviewer took part in the work' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.profiles p join public.user_capabilities c on c.user_id = p.id
    where p.id = p_reviewer_id and p.is_active and c.capability = 'qc.review') then
    raise exception 'reviewer_not_allowed: the reviewer must be active and hold qc.review' using errcode = '23514';
  end if;
end $$;

-- Assignment and submission are checked by the existing guards. This adds the decision.
create function private.check_deciding_reviewer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_item public.work_items;
begin
  select * into strict v_item from public.work_items where id = new.work_item_id;
  perform private.assert_reviewer(v_item, new.decided_by, new.submitted_by);
  return new;
end $$;
create trigger qc_cycles_deciding_reviewer before update on public.qc_cycles
  for each row when (old.state = 'open' and new.state in ('approved', 'rejected'))
  execute function private.check_deciding_reviewer();

-- ================================================================ 5. date of the reconciliation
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
        (select delivered_on from public.project_deliveries where id = p_source_id)) end);
    perform private.post_journal_entry_checked(gen_random_uuid(), 'Reconciliation of ' || v_p.project_number, v_lines, v_entry_date,
      'reconcile_' || p_source_type, p_source_id, null, null, v_month);
  end if;
end $$;

-- ================================================================ 6, 7. what has to be reversed first
create function private.guard_document_reversal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_first text;
begin
  if old.doc_type = 'client_receipt' then
    -- A pending cheque is never part of a kept deposit, so it can always bounce.
    select k.doc_number into v_first from public.money_documents k join public.money_document_lines kl on kl.document_id = k.id
    where old.cheque_state is distinct from 'pending' and k.doc_type = 'deposit_kept' and k.state = 'posted' and k.created_at >= old.created_at
      and kl.project_id in (select project_id from public.money_document_lines where document_id = old.id)
    order by k.created_at desc, k.doc_number desc limit 1;
    if found then
      raise exception 'deposit_was_kept: reverse % first', v_first using errcode = '55006', detail = v_first;
    end if;
    return new;
  end if;
  -- Payments settle the oldest payable first, as in project_open_balances. Per supplier, or per contractor agreement.
  with live as (
    select e.id, e.source_id, e.entry_date, e.created_at, sum(l.credit) as owed, sum(l.debit) as settled
    from public.journal_entries e join public.journal_lines l on l.entry_id = e.id and l.account_code = '2000'
    where e.reverses_entry_id is null and case when old.agreement_id is null then l.supplier_id = old.supplier_id
        else e.source_id in (select id from public.money_documents where agreement_id = old.agreement_id) end
      and (e.source_id = old.id or not exists (select 1 from public.journal_entries r where r.reverses_entry_id = e.id))
    group by e.id
  )
  select (select d.doc_number from live p join public.money_documents d on d.id = p.source_id
      where p.settled > 0 order by p.created_at desc limit 1) into v_first
  from live b where b.source_id = old.id and b.owed > 0
    and (select sum(settled) from live) > (select coalesce(sum(x.owed), 0) from live x
      where (x.entry_date, x.created_at, x.id) < (b.entry_date, b.created_at, b.id));
  if v_first is not null then
    raise exception 'document_already_paid: reverse % first', v_first using errcode = '55006', detail = v_first;
  end if;
  return new;
end $$;
create trigger money_documents_reversal_first before update on public.money_documents
  for each row when (
    (old.state = 'posted' and new.state = 'reversed' and old.doc_type in ('client_receipt', 'supplier_bill', 'contractor_acceptance', 'retention_release'))
    or (old.doc_type = 'client_receipt' and old.cheque_state = 'cleared' and new.cheque_state = 'pending'))
  execute function private.guard_document_reversal();

-- ================================================================ access
revoke execute on function private.set_qc_waiver(uuid, text, boolean), private.track_cycle_participants(),
  private.check_deciding_reviewer(), private.guard_document_reversal() from public, anon, authenticated;
revoke execute on function public.waive_deliverable_qc(uuid, text), public.unwaive_deliverable_qc(uuid, text) from public, anon;
grant execute on function public.waive_deliverable_qc(uuid, text), public.unwaive_deliverable_qc(uuid, text) to authenticated;
