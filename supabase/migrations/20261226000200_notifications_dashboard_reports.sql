-- Overnight, part 6: dashboard figures, aging, profitability, in-app notifications. Contract: docs/contracts/dashboard-notifications.md
-- Every money figure is read from the ledger. Nothing here posts.

-- ================================================================ dashboard
-- earned = 4000. collected = cash moved by client receipts, refunds and cleared client cheques, dated by the entry, so a reversal
-- counts on the day it was posted. available = 1010 at the end of p_to: an uncleared cheque never reached 1010.
create function public.dashboard_money(p_from date, p_to date)
returns table (earned bigint, collected bigint, available bigint, cheques_pending bigint, cheques_issued bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_capability('finance.view');
  if (p_from <= p_to) is not true then raise exception 'range_invalid: from must not be after to' using errcode = '22023'; end if;
  return query
  select coalesce(sum(l.credit - l.debit) filter (where l.account_code = '4000' and e.entry_date >= p_from), 0)::bigint,
    coalesce(sum(l.debit - l.credit) filter (where l.account_code = '1010' and e.entry_date >= p_from
      and d.doc_type in ('client_receipt', 'client_refund')), 0)::bigint,
    coalesce(sum(l.debit - l.credit) filter (where l.account_code = '1010'), 0)::bigint,
    coalesce(sum(l.debit - l.credit) filter (where l.account_code = '1020'), 0)::bigint,
    coalesce(sum(l.credit - l.debit) filter (where l.account_code = '2050'), 0)::bigint
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  left join public.journal_entries o on o.id = e.reverses_entry_id
  left join public.money_documents d on d.id = coalesce(o.source_id, e.source_id)
  where e.entry_date <= p_to and l.account_code in ('1010', '1020', '2050', '4000');
end $$;

-- Counts as of now. Only projects_created and deliveries use the dates.
create function public.dashboard_operations(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_active_user();
  if (p_from <= p_to) is not true then raise exception 'range_invalid: from must not be after to' using errcode = '22023'; end if;
  return jsonb_build_object(
    'projects', (select coalesce(jsonb_object_agg(s.production_state, s.n), '{}') from (
      select x.production_state, count(*) as n from public.project_production_state x
      join public.projects p on p.id = x.project_id where p.lifecycle = 'active' group by 1) s),
    'work', (select coalesce(jsonb_object_agg(s.state, s.n), '{}') from (
      select w.state, count(*) as n from public.work_items w left join public.projects p on p.id = w.project_id
      where coalesce(p.lifecycle, 'active') = 'active' and w.state not in ('delivered', 'done', 'cancelled') group by 1) s),
    'overdue_work', (select count(*) from public.work_items_list where is_overdue and coalesce(project_lifecycle, 'active') = 'active'),
    'overdue_projects', (select count(*) from public.projects_list where is_overdue),
    'my_reviews', (select count(*) from public.my_work_today where my_task = 'review'),
    'projects_created', (select count(*) from public.projects
      where (created_at at time zone 'Africa/Cairo')::date between p_from and p_to),
    'deliveries', (select count(*) from public.project_deliveries where state = 'posted' and delivered_on between p_from and p_to));
end $$;

-- ================================================================ reports
create view public.project_profitability with (security_invoker = true) as
select a.project_id, a.project_number, a.title, a.client_id, c.name as client_name, p.division, a.lifecycle,
  a.contract_value, a.expected_cost, m.expected_cost_missing,
  case when not m.expected_cost_missing then a.contract_value - a.expected_cost end as expected_profit,
  a.revenue, a.actual_cost, a.cost_of_sales, a.work_in_progress, a.gross_profit, a.is_provisional, p.created_at,
  p.title_search, c.name_search as client_name_search
from public.project_accounting a
join public.projects p on p.id = a.project_id
join public.clients c on c.id = a.client_id
cross join lateral (select coalesce(bool_or(d.expected_cost = 0), true) as expected_cost_missing
  from public.project_deliverables d where d.project_id = a.project_id and d.quantity > 0) m;

-- What is still open on 1100 (clients) and 2000 (suppliers, contractors), one row per document that caused it.
-- Payments settle the oldest first: per project for clients and contractors, over everything for a supplier (its payments name no project).
-- Entries of one document are netted, so a reversed delivery leaves no trace. A reversed entry and its reversal are left out,
-- so a bounced cheque gives the debt its old age back.
-- Age runs from the delivery date for a client, from the document date for the others, otherwise from the entry date.
create view public.open_items with (security_invoker = true) as
with items as (
  select case when l.account_code = '1100' then 'client' when l.supplier_id is not null then 'supplier' else 'contractor' end as party_type,
    case when l.account_code = '1100' then l.client_id else coalesce(l.supplier_id, l.contractor_id) end as party_id,
    case when l.account_code = '1100' or l.supplier_id is null then l.project_id end as project_id,
    coalesce(e.source_id, e.id) as source_id,
    min(coalesce(v.delivered_on, case when l.account_code = '2000' then d.document_date end, e.entry_date)) as item_date,
    min(l.id) as seq,
    sum(case when l.account_code = '1100' then l.debit - l.credit else l.credit - l.debit end) as amount
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  left join public.project_deliveries v on v.id = e.source_id
  left join public.money_documents d on d.id = e.source_id
  where l.account_code in ('1100', '2000') and e.reverses_entry_id is null
    and not exists (select 1 from public.journal_entries r where r.reverses_entry_id = e.id)
  group by 1, 2, 3, 4
), s as (
  select i.*, sum(greatest(amount, 0)) over (partition by party_type, party_id, project_id order by item_date, seq) as running,
    sum(greatest(-amount, 0)) over (partition by party_type, party_id, project_id) as settled
  from items i
)
select party_type, party_id, project_id, source_id, item_date, amount::bigint as amount,
  least(amount, running - settled)::bigint as open_amount,
  (now() at time zone 'Africa/Cairo')::date - item_date as age_days
from s where amount > 0 and running > settled;

-- on_account = what the party already paid us (deposits), or we paid it (advances), plus anything paid beyond the debt.
-- So total - on_account is the ledger balance. cheques = received or issued, not cleared yet, already taken off the total.
create view public.party_aging with (security_invoker = true) as
with a as (
  select party_type, party_id, sum(open_amount) as total,
    sum(open_amount) filter (where age_days <= 30) as d0_30,
    sum(open_amount) filter (where age_days between 31 and 60) as d31_60,
    sum(open_amount) filter (where age_days between 61 and 90) as d61_90,
    sum(open_amount) filter (where age_days > 90) as d90_plus, max(age_days) as oldest_days
  from public.open_items group by 1, 2
), b as (
  select x.party_type, x.party_id, sum(x.debt) as debt, sum(x.prepaid) as prepaid, sum(x.cheques) as cheques, sum(x.retention) as retention
  from public.journal_lines l cross join lateral (
    select 'client' as party_type, l.client_id as party_id,
      case when l.account_code = '1100' then l.debit - l.credit else 0 end as debt,
      case when l.account_code = '2100' then l.credit - l.debit else 0 end as prepaid,
      case when l.account_code = '1020' then l.debit - l.credit else 0 end as cheques, 0::bigint as retention
    where l.client_id is not null and l.account_code in ('1100', '2100', '1020')
    union all
    select case when l.supplier_id is not null then 'supplier' else 'contractor' end, coalesce(l.supplier_id, l.contractor_id),
      case when l.account_code = '2000' then l.credit - l.debit else 0 end,
      case when l.account_code = '1310' then l.debit - l.credit else 0 end,
      case when l.account_code = '2050' then l.credit - l.debit else 0 end,
      case when l.account_code = '2300' then l.credit - l.debit else 0 end
    where l.account_code in ('2000', '1310', '2050', '2300')) x
  group by 1, 2
)
select b.party_type, b.party_id, coalesce(c.client_number, s.supplier_number, k.contractor_number) as party_number,
  coalesce(c.name, s.name, k.name) as party_name,
  coalesce(a.d0_30, 0)::bigint as d0_30, coalesce(a.d31_60, 0)::bigint as d31_60, coalesce(a.d61_90, 0)::bigint as d61_90,
  coalesce(a.d90_plus, 0)::bigint as d90_plus, coalesce(a.total, 0)::bigint as total,
  (b.prepaid + coalesce(a.total, 0) - b.debt)::bigint as on_account, b.cheques::bigint as cheques, b.retention::bigint as retention,
  a.oldest_days
from b
left join a on a.party_type = b.party_type and a.party_id = b.party_id
left join public.clients c on b.party_type = 'client' and c.id = b.party_id
left join public.suppliers s on b.party_type = 'supplier' and s.id = b.party_id
left join public.contractors k on b.party_type = 'contractor' and k.id = b.party_id
where a.total is not null or b.debt <> 0 or b.prepaid <> 0 or b.cheques <> 0 or b.retention <> 0;

-- ================================================================ notifications
-- entity_type cheque_in / cheque_out: entity_id is the money document. day = the Cairo day it was generated.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  kind text not null check (kind in ('work_overdue', 'qc_review', 'cheque_due', 'delivery_ready')),
  entity_type text not null check (entity_type in ('work_item', 'project', 'cheque_in', 'cheque_out')),
  entity_id uuid not null,
  title text not null,
  body text,
  day date not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_once_a_day unique (user_id, day, kind, entity_type, entity_id)
);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
alter table public.notifications enable row level security;
create policy notifications_read_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and public.is_active_user());
grant select on public.notifications to authenticated;

-- p_user_id null = every active user. Safe to run any number of times a day.
create function private.generate_notifications(p_user_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_count int;
begin
  insert into public.notifications (user_id, kind, entity_type, entity_id, title, body, day)
  select u.id, n.kind, n.entity_type, n.entity_id, n.title, n.body, v_today
  from (
    -- Work under quality review waits for the reviewer, not for the person who did it. A contractor's work: its supervisor.
    select case when w.contractor_id is null then w.assignee_id else coalesce(w.supervisor_id, w.assignee_id) end as user_id,
      null::text as capability, 'work_overdue' as kind, 'work_item' as entity_type, w.id as entity_id, 'شغل متأخر: ' || w.title as title,
      concat_ws(' - ', w.project_number, 'كان ميعاده ' || to_char(w.due_date, 'DD/MM/YYYY')) as body
    from public.work_items_list w
    where w.is_overdue and coalesce(w.project_lifecycle, 'active') = 'active' and not (w.state = 'pending_review' and w.requires_qc)
    union all
    select w.reviewer_id, 'qc.review', 'qc_review', 'work_item', w.id, 'مستني مراجعتك: ' || w.title, w.project_number
    from public.work_items_list w
    where w.state = 'pending_review' and w.requires_qc and w.project_lifecycle = 'active'
    union all
    -- No one owns a cheque: everybody who can record its clearance is told.
    select null, 'finance.post', 'cheque_due', 'cheque_' || q.direction, q.document_id,
      case q.direction when 'in' then 'شيك ميعاد تحصيله جه: ' else 'شيك علينا ميعاده جه: ' end || coalesce(q.party_name, ''),
      concat_ws(' - ', 'رقم ' || q.cheque_number, to_char(q.amount / 100.0, 'FM999,999,999,999,990.00') || ' ج.م',
        to_char(q.due_date, 'DD/MM/YYYY'))
    from public.cheques q where q.cheque_state in ('pending', 'issued') and q.due_date <= v_today
    union all
    select p.coordinator_id, 'delivery.confirm', 'delivery_ready', 'project', p.id, 'جاهز للتسليم: ' || p.title, p.project_number
    from public.projects p join public.project_production_state x on x.project_id = p.id
    where p.lifecycle = 'active' and x.production_state = 'ready_for_delivery'
  ) n
  join public.profiles u on u.is_active and (n.user_id is null or u.id = n.user_id)
  where (p_user_id is null or u.id = p_user_id) and (n.user_id is not null or n.capability is not null)
    and (n.capability is null or exists (
      select 1 from public.user_capabilities c where c.user_id = u.id and c.capability = n.capability))
    and (n.kind <> 'cheque_due' or exists (
      select 1 from public.user_capabilities c where c.user_id = u.id and c.capability = 'finance.view'))
  on conflict on constraint notifications_once_a_day do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- For a later scheduler, with the service role only.
create function public.generate_notifications() returns int
language sql security definer set search_path = '' as $$ select private.generate_notifications(null) $$;

-- Called when the app opens. Returns the number of new ones.
create function public.refresh_my_notifications() returns int
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_active_user();
  return private.generate_notifications((select auth.uid()));
end $$;

create function public.mark_notification_read(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_active_user();
  update public.notifications set read_at = coalesce(read_at, now()) where id = p_id and user_id = (select auth.uid());
  if not found then raise exception 'notification not found' using errcode = 'P0002'; end if;
end $$;

create function public.mark_all_read() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_active_user();
  update public.notifications set read_at = now() where user_id = (select auth.uid()) and read_at is null;
end $$;

-- ================================================================ access
grant select on public.project_profitability, public.open_items, public.party_aging to authenticated;
revoke execute on function private.generate_notifications(uuid), public.generate_notifications() from public, anon, authenticated;
grant execute on function public.generate_notifications() to service_role;
revoke execute on function public.dashboard_money(date, date), public.dashboard_operations(date, date), public.refresh_my_notifications(),
  public.mark_notification_read(uuid), public.mark_all_read() from public, anon;
grant execute on function public.dashboard_money(date, date), public.dashboard_operations(date, date), public.refresh_my_notifications(),
  public.mark_notification_read(uuid), public.mark_all_read() to authenticated;
