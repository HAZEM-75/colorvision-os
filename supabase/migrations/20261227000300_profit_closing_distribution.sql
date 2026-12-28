-- Overnight part 4: profit lines, closing checklist, distribution per closed month, partner figures,
-- correction of a mistyped share, fixed asset register with straight-line depreciation.
-- Decisions are in docs/QUESTIONS.md. Contract: docs/contracts/profit-closing.md.

-- ================================================================ profit lines (every figure opens its entries)
-- One row per ledger line of a profit and loss account. period_month is the month the entry was POSTED in,
-- the same grouping as profit_summary, so a figure and its entries always add up to each other.
create view public.profit_lines with (security_invoker = true) as
select p.period_month, e.id as entry_id, e.entry_number, e.entry_date, e.relates_to_month, e.description, e.source_type,
  l.account_code, (l.credit - l.debit)::bigint as amount, l.project_id, l.memo
from public.journal_lines l
join public.journal_entries e on e.id = l.entry_id
join public.accounting_periods p on p.id = e.period_id
where l.account_code >= '4000';
grant select on public.profit_lines to authenticated;

-- ================================================================ distributions
create table public.distributions (
  id uuid primary key default gen_random_uuid(),
  distribution_number text not null unique,
  period_month date not null check (period_month = date_trunc('month', period_month)::date),
  state text not null default 'posted' check (state in ('posted', 'reversed')),
  net_profit bigint not null,
  retention_percent numeric(5,2) not null check (retention_percent between 0 and 100),
  retention_amount bigint not null check (retention_amount >= 0),
  distributable bigint not null,
  entry_id uuid references public.journal_entries (id) on delete restrict, -- null when there was nothing to split
  reversal_entry_id uuid references public.journal_entries (id) on delete restrict,
  reversal_reason text,
  request_id uuid not null unique,
  created_by uuid,
  created_at timestamptz not null default clock_timestamp(),
  constraint distributions_sum check (distributable = net_profit - retention_amount),
  constraint distributions_reversed check ((state = 'reversed') = (btrim(coalesce(reversal_reason, '')) <> ''))
);
-- One live distribution per month; a reversed one leaves room for a new one.
create unique index distributions_one_live on public.distributions (period_month) where state = 'posted';

-- The snapshot: who got what, with the share version and the numbers it was based on.
create table public.distribution_shares (
  id uuid primary key default gen_random_uuid(),
  distribution_id uuid not null references public.distributions (id) on delete restrict,
  partner_id uuid not null references public.partners (id) on delete restrict,
  share_version_id uuid not null references public.partner_share_versions (id) on delete restrict,
  shares int not null check (shares > 0),
  total_shares int not null check (total_shares > 0),
  amount bigint not null,
  unique (distribution_id, partner_id)
);

create function private.guard_distribution() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'distributions are never deleted' using errcode = '55006'; end if;
  if old.state = 'posted' and new.state = 'reversed'
     and (new.id, new.distribution_number, new.period_month, new.net_profit, new.retention_percent, new.retention_amount,
          new.distributable, new.entry_id, new.request_id)
       is not distinct from (old.id, old.distribution_number, old.period_month, old.net_profit, old.retention_percent,
          old.retention_amount, old.distributable, old.entry_id, old.request_id) then
    return new;
  end if;
  raise exception 'a distribution can only be reversed, never edited' using errcode = '55006';
end $$;
create trigger distributions_guard before update or delete on public.distributions
  for each row execute function private.guard_distribution();
create trigger distribution_shares_no_change before update or delete on public.distribution_shares
  for each row execute function private.forbid_mutation();
create trigger distributions_audit after insert or update or delete on public.distributions
  for each row execute function private.audit_row_change('id');
create trigger distribution_shares_audit after insert or update or delete on public.distribution_shares
  for each row execute function private.audit_row_change('id');

alter table public.distributions enable row level security;
alter table public.distribution_shares enable row level security;
create policy distributions_read on public.distributions for select to authenticated using (public.has_capability('finance.view'));
create policy distribution_shares_read on public.distribution_shares for select to authenticated using (public.has_capability('partners.view'));
grant select on public.distributions, public.distribution_shares to authenticated;

-- Net profit of a closed month = what the ledger posted in that period to accounts 4000 and up.
create function private.period_net_profit(p_month date) returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.credit - l.debit), 0)::bigint
  from public.accounting_periods p
  join public.journal_entries e on e.period_id = p.id
  join public.journal_lines l on l.entry_id = e.id
  where p.period_month = p_month and l.account_code >= '4000'
$$;

create function public.finalise_distribution(p_request_id uuid, p_month date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_month date := date_trunc('month', p_month)::date;
  v_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_period public.accounting_periods;
  v_earlier date;
  v_net bigint;
  v_pct numeric(5,2);
  v_ret bigint;
  v_dist bigint;
  v_partners uuid[];
  v_versions uuid[];
  v_shares int[];
  v_parts bigint[];
  v_total int;
  v_lines jsonb;
  v_entry uuid;
  v_date date;
  v_tag date;
  i int;
begin
  perform private.require_capability('periods.close');
  v_done := private.claim_request(p_request_id, jsonb_build_array('distribute', v_month), v_id);
  if v_done is not null then return v_done; end if;
  perform pg_advisory_xact_lock(hashtext('period_state'));
  select * into v_period from public.accounting_periods where period_month = v_month for update;
  if not found or v_period.state <> 'closed' then
    raise exception 'period_not_closed: only a closed month is distributed' using errcode = '55006';
  end if;
  if exists (select 1 from public.distributions where period_month = v_month and state = 'posted') then
    raise exception 'distribution_exists: % is already distributed', to_char(v_month, 'YYYY-MM') using errcode = '55006';
  end if;
  -- In order: an earlier closed month that was never distributed comes first.
  select min(p.period_month) into v_earlier from public.accounting_periods p
  where p.state = 'closed' and p.period_month < v_month
    and not exists (select 1 from public.distributions d where d.period_month = p.period_month and d.state = 'posted');
  if v_earlier is not null then
    raise exception 'earlier_not_distributed: % must be distributed first', to_char(v_earlier, 'YYYY-MM') using errcode = '55006';
  end if;

  -- The share version valid at the end of the month, one per partner, partner order for ties.
  select array_agg(x.partner_id order by x.sort_order), array_agg(x.id order by x.sort_order), array_agg(x.shares order by x.sort_order)
    into v_partners, v_versions, v_shares
  from (
    select distinct on (v.partner_id) v.partner_id, v.id, v.shares, p.sort_order
    from public.partner_share_versions v join public.partners p on p.id = v.partner_id
    where v.effective_from <= v_end
    order by v.partner_id, v.effective_from desc
  ) x;
  if v_partners is null then raise exception 'no_partners: no partner has shares at the end of the month' using errcode = '55006'; end if;
  select sum(s) into v_total from unnest(v_shares) s;

  v_net := private.period_net_profit(v_month);
  v_pct := coalesce((select value::numeric from public.app_settings where key = 'company.retention_percent'), 0);
  v_ret := case when v_net > 0 then private.ratio(v_net, v_pct, 100) else 0 end;
  v_dist := v_net - v_ret;

  insert into public.distributions (id, distribution_number, period_month, net_profit, retention_percent, retention_amount,
    distributable, request_id, created_by)
  values (v_id, private.next_document_number('DST'), v_month, v_net, v_pct, v_ret, v_dist, p_request_id, (select auth.uid()));

  v_parts := public.split_by_shares(v_dist, v_shares);
  for i in 1 .. cardinality(v_partners) loop
    insert into public.distribution_shares (distribution_id, partner_id, share_version_id, shares, total_shares, amount)
    values (v_id, v_partners[i], v_versions[i], v_shares[i], v_total, v_parts[i]);
  end loop;

  if v_dist <> 0 then
    v_lines := private.jline('3200', v_dist, '{}');
    for i in 1 .. cardinality(v_partners) loop
      v_lines := v_lines || private.jline('3100', -v_parts[i], jsonb_build_object('partner_id', v_partners[i]));
    end loop;
    select entry_date, relates_to_month into v_date, v_tag from private.posting_date(v_end);
    v_entry := private.post_journal_entry_checked(p_request_id, 'Distribution of ' || to_char(v_month, 'YYYY-MM'), v_lines,
      v_date, 'distribution', v_id, null, null, v_tag);
    update public.accounting_periods set distribution_finalised = true where id = v_period.id;
    -- entry_id is set by a trigger-free update of a row we just inserted: allowed only through the guard's own exception below.
    perform set_config('app.distribution_link', v_id::text, true);
    update public.distributions set entry_id = v_entry where id = v_id and entry_id is null;
  else
    update public.accounting_periods set distribution_finalised = true where id = v_period.id;
  end if;
  return v_id;
end $$;

-- The guard lets the entry link be filled once, right after posting.
create or replace function private.guard_distribution() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'distributions are never deleted' using errcode = '55006'; end if;
  if old.entry_id is null and new.entry_id is not null and old.state = new.state
     and current_setting('app.distribution_link', true) = old.id::text
     and (new.id, new.state, new.net_profit, new.distributable, new.request_id)
       is not distinct from (old.id, old.state, old.net_profit, old.distributable, old.request_id) then
    return new;
  end if;
  if old.state = 'posted' and new.state = 'reversed'
     and (new.id, new.distribution_number, new.period_month, new.net_profit, new.retention_percent, new.retention_amount,
          new.distributable, new.entry_id, new.request_id)
       is not distinct from (old.id, old.distribution_number, old.period_month, old.net_profit, old.retention_percent,
          old.retention_amount, old.distributable, old.entry_id, old.request_id) then
    return new;
  end if;
  raise exception 'a distribution can only be reversed, never edited' using errcode = '55006';
end $$;

-- Only the latest live distribution can be reversed, with a reason. The month is reopenable again afterwards.
create function public.reverse_distribution(p_request_id uuid, p_distribution_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_done uuid;
  v_d public.distributions;
  v_rev uuid;
begin
  perform private.require_capability('periods.close');
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  v_done := private.claim_request(p_request_id, jsonb_build_array('undistribute', p_distribution_id, p_reason), p_distribution_id);
  if v_done is not null then return v_done; end if;
  perform pg_advisory_xact_lock(hashtext('period_state'));
  select * into v_d from public.distributions where id = p_distribution_id for update;
  if not found then raise exception 'distribution not found' using errcode = 'P0002'; end if;
  if v_d.state <> 'posted' then raise exception 'already_reversed: this distribution is already reversed' using errcode = '55006'; end if;
  if exists (select 1 from public.distributions where state = 'posted' and period_month > v_d.period_month) then
    raise exception 'not_latest_distribution: only the latest distribution can be reversed' using errcode = '55006';
  end if;
  if v_d.entry_id is not null then
    v_rev := private.reverse_journal_entry_internal(v_d.entry_id, p_reason, p_request_id);
  end if;
  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.distributions set state = 'reversed', reversal_entry_id = v_rev, reversal_reason = btrim(p_reason) where id = v_d.id;
  update public.accounting_periods set distribution_finalised = false where period_month = v_d.period_month;
  perform set_config('app.audit_reason', '', true);
  return v_d.id;
end $$;

-- ================================================================ partner figures: four separate numbers
-- entitlement: what the company has credited to the partner from distributions.
-- withdrawals: what the partner took out (documents still standing).
-- balance: what the company owes the partner on 3100 (negative = drawn more than earned).
-- available_cash: what could be paid now: never more than the balance, never more than the company's real cash (1010, cheques excluded).
create view public.partner_figures with (security_invoker = true) as
select p.id as partner_id, p.name, p.sort_order, p.is_active,
  coalesce((select sum(s.amount) from public.distribution_shares s join public.distributions d on d.id = s.distribution_id
    where s.partner_id = p.id and d.state = 'posted'), 0)::bigint as entitlement,
  coalesce((select sum(m.amount) from public.money_documents m
    where m.partner_id = p.id and m.doc_type = 'partner_withdrawal' and m.state = 'posted'), 0)::bigint as withdrawals,
  coalesce((select sum(l.credit - l.debit) from public.journal_lines l where l.partner_id = p.id and l.account_code = '3100'), 0)::bigint as balance,
  greatest(0, least(
    coalesce((select sum(l.credit - l.debit) from public.journal_lines l where l.partner_id = p.id and l.account_code = '3100'), 0),
    coalesce((select sum(l.debit - l.credit) from public.journal_lines l where l.account_code = '1010'), 0)))::bigint as available_cash,
  coalesce((select sum(l.debit - l.credit) from public.journal_lines l where l.account_code = '1010'), 0)::bigint as company_cash
from public.partners p
where public.has_capability('partners.view');
grant select on public.partner_figures to authenticated;

-- ================================================================ correcting a mistyped share
-- A share version is history, so it is never rewritten, with one exception: the same partner and the same date,
-- with a reason, as long as no live distribution was based on it.
drop trigger partner_share_versions_no_row_change on public.partner_share_versions;
create function private.guard_share_version() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('app.share_correction', true) = old.id::text
     and (new.id, new.partner_id, new.effective_from) is not distinct from (old.id, old.partner_id, old.effective_from) then
    return new;
  end if;
  raise exception 'a share version is history: add a new one, or correct it with a reason' using errcode = '42501';
end $$;
create trigger partner_share_versions_guard before update or delete on public.partner_share_versions
  for each row execute function private.guard_share_version();

create function public.correct_partner_share(p_partner_id uuid, p_effective_from date, p_shares int, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_v public.partner_share_versions;
begin
  perform private.require_capability('settings.manage');
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  if p_shares is null or p_shares <= 0 then raise exception 'lines_invalid: shares must be above zero' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('period_state'));
  select * into v_v from public.partner_share_versions where partner_id = p_partner_id and effective_from = p_effective_from for update;
  if not found then raise exception 'share version not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.distribution_shares s join public.distributions d on d.id = s.distribution_id
      where s.share_version_id = v_v.id and d.state = 'posted') then
    raise exception 'share_in_use: a finalised distribution used this share' using errcode = '55006';
  end if;
  perform set_config('app.share_correction', v_v.id::text, true);
  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.partner_share_versions set shares = p_shares where id = v_v.id;
  perform set_config('app.share_correction', '', true);
  perform set_config('app.audit_reason', '', true);
  return v_v.id;
end $$;

-- ================================================================ closing checklist
-- Warnings only: nothing here blocks closing. As of now, not as of the month end.
create function public.closing_checklist(p_month date) returns table (code text, items bigint, amount bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month', p_month)::date;
begin
  if not (public.has_capability('finance.view') or public.has_capability('periods.close')) then
    raise exception 'permission denied: finance.view' using errcode = '42501';
  end if;
  return query select 'open_custody'::text, count(*)::bigint, coalesce(sum(b.balance), 0)::bigint
    from (select sum(l.debit - l.credit) as balance from public.journal_lines l where l.account_code = '1300' and l.employee_id is not null
      group by l.employee_id having sum(l.debit - l.credit) <> 0) b;
  return query select 'delivered_no_cost'::text, count(*)::bigint, coalesce(sum(r.revenue), 0)::bigint
    from (select l.project_id, sum(l.credit - l.debit) filter (where l.account_code = '4000') as revenue,
        coalesce(sum(l.debit - l.credit) filter (where l.account_code in ('5000', '1150')), 0) as cost
      from public.journal_lines l where l.project_id is not null and l.account_code in ('4000', '5000', '1150')
      group by l.project_id) r
    where r.revenue > 0 and r.cost = 0;
  return query select 'pending_cheques'::text, count(*)::bigint, coalesce(sum(d.amount), 0)::bigint
    from public.money_documents d where d.cheque_state in ('pending', 'issued');
  return query select 'stock_difference'::text,
    (select count(*) from (select 1 where coalesce((select sum(l.debit - l.credit) from public.journal_lines l where l.account_code = '1200'), 0)
      <> coalesce((select sum(value) from public.stock_levels), 0)) z)::bigint,
    (coalesce((select sum(l.debit - l.credit) from public.journal_lines l where l.account_code = '1200'), 0)
      - coalesce((select sum(value) from public.stock_levels), 0))::bigint;
  return query select 'negative_cash'::text, count(*)::bigint, coalesce(sum(b.balance), 0)::bigint
    from (select sum(l.debit - l.credit) as balance from public.journal_lines l where l.account_code = '1010' and l.cash_account_id is not null
      group by l.cash_account_id having sum(l.debit - l.credit) < 0) b;
  return query select 'depreciation_not_run'::text, count(*)::bigint, 0::bigint
    from public.fixed_assets a
    where a.state = 'active' and a.useful_life_months is not null and a.first_depreciation_month <= v_month
      and not exists (select 1 from public.asset_depreciation x where x.asset_id = a.id and x.period_month = v_month and not x.reversed)
      and (select count(*) from public.asset_depreciation x where x.asset_id = a.id and not x.reversed) < a.useful_life_months;
  return query select 'asset_register_difference'::text,
    (case when f.difference <> 0 then 1 else 0 end)::bigint, f.difference
    from (select (coalesce((select sum(l.debit - l.credit) from public.journal_lines l where l.account_code = '1500'), 0)
      - coalesce((select sum(cost) from public.fixed_assets where state = 'active'), 0))::bigint as difference) f;
end $$;

-- ================================================================ fixed assets
create table public.fixed_assets (
  id uuid primary key default gen_random_uuid(),
  asset_number text not null unique,
  name text not null check (btrim(name) <> ''),
  cost bigint not null check (cost > 0),
  salvage_value bigint not null default 0 check (salvage_value >= 0),
  acquired_on date not null,
  useful_life_months int check (useful_life_months > 0),
  first_depreciation_month date check (first_depreciation_month = date_trunc('month', first_depreciation_month)::date),
  state text not null default 'active' check (state in ('active', 'disposed')),
  notes text,
  created_at timestamptz not null default now(),
  constraint fixed_assets_salvage check (salvage_value < cost),
  -- Depreciation is inactive until a useful life and its first month are entered.
  constraint fixed_assets_life check ((useful_life_months is null) = (first_depreciation_month is null))
);
create table public.depreciation_runs (
  id uuid primary key default gen_random_uuid(),
  period_month date not null check (period_month = date_trunc('month', period_month)::date),
  total bigint not null check (total > 0),
  entry_id uuid not null references public.journal_entries (id) on delete restrict,
  reversed boolean not null default false,
  request_id uuid not null unique,
  created_at timestamptz not null default now()
);
create unique index depreciation_runs_one_live on public.depreciation_runs (period_month) where not reversed;
create table public.asset_depreciation (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.depreciation_runs (id) on delete restrict,
  asset_id uuid not null references public.fixed_assets (id) on delete restrict,
  period_month date not null,
  amount bigint not null check (amount > 0),
  reversed boolean not null default false
);
create unique index asset_depreciation_one_live on public.asset_depreciation (asset_id, period_month) where not reversed;

create function private.guard_depreciation() returns trigger language plpgsql set search_path = '' as $$
begin
  -- Only the reversed flag changes, and only through reverse_depreciation.
  if tg_op = 'UPDATE' and current_setting('app.depreciation_reversal', true) = 'on' and old.reversed = false and new.reversed = true then
    return new;
  end if;
  raise exception 'depreciation is append-only: reverse it with a reason' using errcode = '55006';
end $$;
create trigger depreciation_runs_guard before update or delete on public.depreciation_runs
  for each row execute function private.guard_depreciation();
create trigger asset_depreciation_guard before update or delete on public.asset_depreciation
  for each row execute function private.guard_depreciation();
create trigger fixed_assets_audit after insert or update or delete on public.fixed_assets
  for each row execute function private.audit_row_change('id');
create trigger depreciation_runs_audit after insert or update or delete on public.depreciation_runs
  for each row execute function private.audit_row_change('id');
create trigger fixed_assets_no_delete before delete on public.fixed_assets
  for each row execute function private.forbid_mutation();

alter table public.fixed_assets enable row level security;
alter table public.depreciation_runs enable row level security;
alter table public.asset_depreciation enable row level security;
create policy fixed_assets_read on public.fixed_assets for select to authenticated using (public.has_capability('finance.view'));
create policy depreciation_runs_read on public.depreciation_runs for select to authenticated using (public.has_capability('finance.view'));
create policy asset_depreciation_read on public.asset_depreciation for select to authenticated using (public.has_capability('finance.view'));
grant select on public.fixed_assets, public.depreciation_runs, public.asset_depreciation to authenticated;

-- The register is a list of what 1500 holds. Adding a row posts nothing: the cost reached 1500 through an equipment
-- line or the opening balances. The difference is shown, never hidden.
create view public.fixed_asset_register with (security_invoker = true) as
select a.*, coalesce(d.accumulated, 0)::bigint as accumulated_depreciation, (a.cost - coalesce(d.accumulated, 0))::bigint as book_value,
  case when a.useful_life_months is null then null
    else round((a.cost - a.salvage_value)::numeric / a.useful_life_months)::bigint end as monthly_depreciation -- no private function: the view runs as the caller
from public.fixed_assets a
left join lateral (select sum(x.amount) as accumulated from public.asset_depreciation x where x.asset_id = a.id and not x.reversed) d on true;
grant select on public.fixed_asset_register to authenticated;

create function public.create_fixed_asset(p_name text, p_cost bigint, p_acquired_on date, p_notes text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_capability('finance.post');
  insert into public.fixed_assets (asset_number, name, cost, acquired_on, notes)
  values (private.next_document_number('FA'), btrim(p_name), p_cost, p_acquired_on, nullif(btrim(p_notes), '')) returning id into v_id;
  return v_id;
end $$;

-- Straight line: (cost - salvage) over the useful life, the last month takes the rounding.
-- Allowed until the first depreciation is posted, so a mistake in the life is fixed before it spreads.
create function public.set_asset_useful_life(p_asset_id uuid, p_months int, p_first_month date, p_salvage_value bigint default 0) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.fixed_assets;
  v_first date := date_trunc('month', p_first_month)::date;
begin
  perform private.require_capability('finance.post');
  select * into v_a from public.fixed_assets where id = p_asset_id for update;
  if not found then raise exception 'asset not found' using errcode = 'P0002'; end if;
  if p_months is null or p_months <= 0 then raise exception 'lines_invalid: the useful life is above zero' using errcode = '22023'; end if;
  if exists (select 1 from public.asset_depreciation where asset_id = p_asset_id and not reversed) then
    raise exception 'depreciation_started: the life cannot change once depreciation was posted' using errcode = '55006';
  end if;
  if v_first <= coalesce((select max(period_month) from public.accounting_periods where state = 'closed'), '-infinity') then
    raise exception 'period_closed: the first month must be after the last closed month' using errcode = '55006';
  end if;
  update public.fixed_assets set useful_life_months = p_months, first_depreciation_month = v_first, salvage_value = p_salvage_value
  where id = p_asset_id;
end $$;

-- One entry for the month, Dr 6100 / Cr 1590, dated the last day of the month. Months run in order.
create function public.run_depreciation(p_request_id uuid, p_month date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_done uuid;
  v_month date := date_trunc('month', p_month)::date;
  v_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_total bigint := 0;
  v_entry uuid;
  v_a record;
  v_k int;
  v_amount bigint;
begin
  perform private.require_capability('finance.post');
  v_done := private.claim_request(p_request_id, jsonb_build_array('depreciate', v_month), v_id);
  if v_done is not null then return v_done; end if;
  if (now() at time zone 'Africa/Cairo')::date < v_end then
    raise exception 'month_not_ended: depreciation runs after the month ends' using errcode = '55006';
  end if;
  perform pg_advisory_xact_lock(hashtext('period_state'));
  if v_month <= coalesce((select max(period_month) from public.accounting_periods where state = 'closed'), '-infinity') then
    raise exception 'period_closed: % is closed', to_char(v_month, 'YYYY-MM') using errcode = '55006';
  end if;
  if exists (select 1 from public.depreciation_runs where period_month = v_month and not reversed) then
    raise exception 'depreciation_exists: % already ran', to_char(v_month, 'YYYY-MM') using errcode = '55006';
  end if;
  if exists (select 1 from public.depreciation_runs where period_month > v_month and not reversed) then
    raise exception 'depreciation_order: a later month already ran' using errcode = '55006';
  end if;
  -- Which assets owe this month, and how much: cumulative rounding, so the total over the life is exact.
  create temp table if not exists pg_temp.dep_rows (asset_id uuid, amount bigint) on commit drop;
  delete from pg_temp.dep_rows;
  for v_a in select * from public.fixed_assets
    where state = 'active' and useful_life_months is not null and first_depreciation_month <= v_month order by asset_number for update
  loop
    v_k := (extract(year from v_month)::int - extract(year from v_a.first_depreciation_month)::int) * 12
      + extract(month from v_month)::int - extract(month from v_a.first_depreciation_month)::int + 1;
    if v_k > v_a.useful_life_months then continue; end if;
    if v_k > 1 and not exists (select 1 from public.asset_depreciation x where x.asset_id = v_a.id
        and x.period_month = (v_month - interval '1 month')::date and not x.reversed) then
      raise exception 'depreciation_gap: % missed the month before', v_a.asset_number using errcode = '55006';
    end if;
    v_amount := private.ratio(v_a.cost - v_a.salvage_value, v_k, v_a.useful_life_months)
      - private.ratio(v_a.cost - v_a.salvage_value, v_k - 1, v_a.useful_life_months);
    if v_amount > 0 then insert into pg_temp.dep_rows values (v_a.id, v_amount); v_total := v_total + v_amount; end if;
  end loop;
  if v_total = 0 then return null; end if;
  v_entry := private.post_journal_entry_checked(p_request_id, 'Depreciation ' || to_char(v_month, 'YYYY-MM'),
    private.jline('6100', v_total, '{}') || private.jline('1590', -v_total, '{}'), v_end, 'depreciation', v_id, null, null, null);
  insert into public.depreciation_runs (id, period_month, total, entry_id, request_id) values (v_id, v_month, v_total, v_entry, p_request_id);
  insert into public.asset_depreciation (run_id, asset_id, period_month, amount)
  select v_id, asset_id, v_month, amount from pg_temp.dep_rows;
  return v_id;
end $$;

-- Only the latest run, with a reason, while its month is still open.
create function public.reverse_depreciation(p_request_id uuid, p_run_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_done uuid;
  v_r public.depreciation_runs;
begin
  perform private.require_capability('finance.post');
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'reason_required: a reason is required' using errcode = '22023'; end if;
  v_done := private.claim_request(p_request_id, jsonb_build_array('undepreciate', p_run_id, p_reason), p_run_id);
  if v_done is not null then return v_done; end if;
  select * into v_r from public.depreciation_runs where id = p_run_id for update;
  if not found then raise exception 'run not found' using errcode = 'P0002'; end if;
  if v_r.reversed then raise exception 'already_reversed: this run is already reversed' using errcode = '55006'; end if;
  if exists (select 1 from public.depreciation_runs where period_month > v_r.period_month and not reversed) then
    raise exception 'not_latest_run: only the latest run can be reversed' using errcode = '55006';
  end if;
  perform private.reverse_journal_entry_internal(v_r.entry_id, p_reason, p_request_id);
  perform set_config('app.depreciation_reversal', 'on', true);
  update public.asset_depreciation set reversed = true where run_id = p_run_id;
  update public.depreciation_runs set reversed = true where id = p_run_id;
  perform set_config('app.depreciation_reversal', '', true);
  return p_run_id;
end $$;

-- ================================================================ grants
revoke execute on function private.guard_distribution(), private.guard_share_version(), private.guard_depreciation(),
  private.period_net_profit(date) from public, anon, authenticated;
revoke execute on function public.finalise_distribution(uuid, date), public.reverse_distribution(uuid, uuid, text),
  public.correct_partner_share(uuid, date, int, text), public.closing_checklist(date),
  public.create_fixed_asset(text, bigint, date, text), public.set_asset_useful_life(uuid, int, date, bigint),
  public.run_depreciation(uuid, date), public.reverse_depreciation(uuid, uuid, text) from public, anon;
grant execute on function public.finalise_distribution(uuid, date), public.reverse_distribution(uuid, uuid, text),
  public.correct_partner_share(uuid, date, int, text), public.closing_checklist(date),
  public.create_fixed_asset(text, bigint, date, text), public.set_asset_useful_life(uuid, int, date, bigint),
  public.run_depreciation(uuid, date), public.reverse_depreciation(uuid, uuid, text) to authenticated;
