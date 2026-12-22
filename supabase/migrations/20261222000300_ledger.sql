-- Phase 1A: chart of accounts, periods, partners, double-entry ledger.
-- Dimension columns for tables that arrive later (client, project, supplier, contractor, employee)
-- are plain nullable uuid columns. The foreign key for each is added in the phase that creates its table:
--   client_id, project_id -> phase 3 | supplier_id, contractor_id -> phase 5 | employee_id -> phase 5

-- ------------------------------------------------------------ accounts
create table public.accounts (
  code text primary key check (code ~ '^[0-9]{4}$'),
  name text not null,
  account_type text not null check (account_type in ('asset', 'liability', 'equity', 'revenue', 'expense')),
  normal_side text not null check (normal_side in ('debit', 'credit')),
  -- Dimension columns of journal_lines that must all be set / at least one must be set.
  requires_all text[] not null default '{}',
  requires_any text[] not null default '{}',
  constraint accounts_dims_known check (
    (requires_all || requires_any) <@ array['project_id', 'client_id', 'supplier_id', 'contractor_id',
      'partner_id', 'employee_id', 'cash_account_id', 'expense_category_id'])
);

insert into public.accounts (code, name, account_type, normal_side, requires_all, requires_any) values
  ('1010', 'Cash and bank',                              'asset',     'debit',  '{cash_account_id}', '{}'),
  ('1020', 'Cheques under collection',                   'asset',     'debit',  '{client_id}', '{}'),
  ('1100', 'Accounts receivable',                        'asset',     'debit',  '{client_id,project_id}', '{}'),
  ('1150', 'Work in progress',                           'asset',     'debit',  '{project_id}', '{}'),
  ('1200', 'Inventory',                                  'asset',     'debit',  '{}', '{}'),
  ('1300', 'Employee custody',                           'asset',     'debit',  '{employee_id}', '{}'),
  ('1310', 'Advances to suppliers and contractors',      'asset',     'debit',  '{}', '{supplier_id,contractor_id}'),
  ('1400', 'Input VAT',                                  'asset',     'debit',  '{}', '{}'),
  ('1450', 'Tax withheld by clients',                    'asset',     'debit',  '{client_id}', '{}'),
  ('1500', 'Fixed assets',                               'asset',     'debit',  '{}', '{}'),
  ('1590', 'Accumulated depreciation',                   'asset',     'credit', '{}', '{}'),
  ('2000', 'Accounts payable',                           'liability', 'credit', '{}', '{supplier_id,contractor_id}'),
  ('2050', 'Cheques issued',                             'liability', 'credit', '{}', '{supplier_id,contractor_id}'),
  ('2100', 'Customer deposits',                          'liability', 'credit', '{client_id,project_id}', '{}'),
  ('2200', 'Output VAT',                                 'liability', 'credit', '{}', '{}'),
  ('2250', 'Tax withheld from suppliers',                'liability', 'credit', '{}', '{}'),
  ('2300', 'Contractor retention',                       'liability', 'credit', '{contractor_id,project_id}', '{}'),
  ('3000', 'Partner capital',                            'equity',    'credit', '{partner_id}', '{}'),
  ('3100', 'Partner current account',                    'equity',    'credit', '{partner_id}', '{}'),
  ('3200', 'Retained earnings',                          'equity',    'credit', '{}', '{}'),
  ('3900', 'Opening balance equity',                     'equity',    'credit', '{}', '{}'),
  ('4000', 'Project revenue',                            'revenue',   'credit', '{client_id,project_id}', '{}'),
  ('4100', 'Other income',                               'revenue',   'credit', '{}', '{}'),
  ('5000', 'Cost of sales',                              'expense',   'debit',  '{project_id}', '{}'),
  ('5100', 'Stock losses',                               'expense',   'debit',  '{}', '{}'),
  ('6000', 'Operating expenses',                         'expense',   'debit',  '{expense_category_id}', '{}'),
  ('6100', 'Depreciation',                               'expense',   'debit',  '{}', '{}'),
  ('7000', 'Other expenses',                             'expense',   'debit',  '{}', '{}');

-- ----------------------------------------------------- reference tables
create table public.cash_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  sort_order int not null unique, -- partner order: ties in profit splits go to the lower value
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now()
);
create table public.partner_share_versions (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners (id) on delete restrict,
  shares int not null check (shares > 0),
  effective_from date not null,
  unique (partner_id, effective_from)
);

create trigger cash_accounts_audit after insert or update or delete on public.cash_accounts
  for each row execute function private.audit_row_change('id');
create trigger expense_categories_audit after insert or update or delete on public.expense_categories
  for each row execute function private.audit_row_change('id');
create trigger partners_audit after insert or update or delete on public.partners
  for each row execute function private.audit_row_change('id');
create trigger partner_share_versions_audit after insert or update or delete on public.partner_share_versions
  for each row execute function private.audit_row_change('id');

-- -------------------------------------------------------------- periods
create table public.accounting_periods (
  id uuid primary key default gen_random_uuid(),
  period_month date not null unique check (period_month = date_trunc('month', period_month)::date),
  state text not null default 'open' check (state in ('open', 'closed')),
  closed_at timestamptz,
  closed_by uuid,
  distribution_finalised boolean not null default false, -- set by the distribution step in phase 8
  constraint period_closed_has_time check ((state = 'closed') = (closed_at is not null))
);
create trigger accounting_periods_audit after insert or update or delete on public.accounting_periods
  for each row execute function private.audit_row_change('id');
create trigger accounting_periods_no_delete before delete on public.accounting_periods
  for each row execute function private.forbid_mutation();

-- --------------------------------------------------------------- ledger
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  entry_number text not null unique,
  entry_date date not null,
  period_id uuid not null references public.accounting_periods (id) on delete restrict,
  relates_to_month date check (relates_to_month = date_trunc('month', relates_to_month)::date),
  source_type text,
  source_id uuid,
  description text,
  reverses_entry_id uuid unique references public.journal_entries (id) on delete restrict,
  reason text, -- mandatory for reversals (enforced in the RPC)
  request_id uuid not null unique,
  payload_hash text not null,
  created_by uuid,
  created_at timestamptz not null default clock_timestamp(),
  created_txid bigint not null default txid_current()
);

create table public.journal_lines (
  id bigint generated always as identity primary key,
  entry_id uuid not null references public.journal_entries (id) on delete restrict,
  line_no int not null,
  account_code text not null references public.accounts (code) on delete restrict,
  debit bigint not null default 0 check (debit >= 0),   -- piasters
  credit bigint not null default 0 check (credit >= 0), -- piasters
  project_id uuid,
  client_id uuid,
  supplier_id uuid,
  contractor_id uuid,
  employee_id uuid,
  partner_id uuid references public.partners (id) on delete restrict,
  cash_account_id uuid references public.cash_accounts (id) on delete restrict,
  expense_category_id uuid references public.expense_categories (id) on delete restrict,
  memo text,
  unique (entry_id, line_no),
  -- exactly one side, and it is positive
  constraint line_one_positive_side check ((debit > 0 and credit = 0) or (credit > 0 and debit = 0))
);
create index journal_lines_account_idx on public.journal_lines (account_code);
create index journal_lines_project_idx on public.journal_lines (project_id) where project_id is not null;

-- Append-only.
create trigger journal_entries_no_row_change before update or delete on public.journal_entries
  for each row execute function private.forbid_mutation();
create trigger journal_entries_no_truncate before truncate on public.journal_entries
  for each statement execute function private.forbid_mutation();
create trigger journal_lines_no_row_change before update or delete on public.journal_lines
  for each row execute function private.forbid_mutation();
create trigger journal_lines_no_truncate before truncate on public.journal_lines
  for each statement execute function private.forbid_mutation();

-- Entry guard: the period must be open. FOR SHARE blocks close_period until this transaction ends,
-- and a poster arriving after the close re-reads the row and sees "closed".
create function private.journal_entry_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_period public.accounting_periods;
begin
  select * into v_period from public.accounting_periods where id = new.period_id for share;
  if not found then raise exception 'accounting period not found'; end if;
  if v_period.state <> 'open' then
    raise exception 'accounting period % is closed', to_char(v_period.period_month, 'YYYY-MM') using errcode = '55006';
  end if;
  if date_trunc('month', new.entry_date)::date <> v_period.period_month then
    raise exception 'entry date does not belong to the period';
  end if;
  if new.reverses_entry_id is not null and exists (
    select 1 from public.journal_entries where id = new.reverses_entry_id and reverses_entry_id is not null
  ) then
    raise exception 'a reversal cannot be reversed' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function private.journal_entry_guard() from public;
create trigger journal_entries_guard before insert on public.journal_entries
  for each row execute function private.journal_entry_guard();

-- Line guard: lines only join an entry inside the transaction that created it, and control
-- accounts need their dimensions.
create function private.journal_line_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_txid bigint;
  v_acc public.accounts;
  v_row jsonb := to_jsonb(new);
  v_dim text;
begin
  select created_txid into v_txid from public.journal_entries where id = new.entry_id;
  if v_txid is distinct from txid_current() then
    raise exception 'lines cannot be added to a posted entry' using errcode = '55006';
  end if;
  select * into v_acc from public.accounts where code = new.account_code;
  if not found then raise exception 'unknown account %', new.account_code using errcode = '23503'; end if;
  foreach v_dim in array v_acc.requires_all loop
    if v_row ->> v_dim is null then
      raise exception 'account % requires dimension %', new.account_code, v_dim using errcode = '23502';
    end if;
  end loop;
  if cardinality(v_acc.requires_any) > 0 and not exists (
    select 1 from unnest(v_acc.requires_any) d where v_row ->> d is not null
  ) then
    raise exception 'account % requires one of: %', new.account_code, array_to_string(v_acc.requires_any, ', ')
      using errcode = '23502';
  end if;
  return new;
end $$;
revoke execute on function private.journal_line_guard() from public;
create trigger journal_lines_guard before insert on public.journal_lines
  for each row execute function private.journal_line_guard();

-- Balance is enforced at commit, whatever code path wrote the rows.
create function private.check_entry_balanced() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_entry uuid;
  v_n bigint;
  v_debit numeric;
  v_credit numeric;
begin
  if tg_table_name = 'journal_entries' then v_entry := new.id; else v_entry := new.entry_id; end if;
  select count(*), coalesce(sum(debit), 0), coalesce(sum(credit), 0)
    into v_n, v_debit, v_credit from public.journal_lines where entry_id = v_entry;
  if v_n < 2 then
    raise exception 'journal entry needs at least 2 lines (has %)', v_n using errcode = '23514';
  end if;
  if v_debit <> v_credit then
    raise exception 'journal entry is not balanced (debit %, credit %)', v_debit, v_credit using errcode = '23514';
  end if;
  return null;
end $$;
revoke execute on function private.check_entry_balanced() from public;
create constraint trigger journal_entries_balanced after insert on public.journal_entries
  deferrable initially deferred for each row execute function private.check_entry_balanced();
create constraint trigger journal_lines_balanced after insert on public.journal_lines
  deferrable initially deferred for each row execute function private.check_entry_balanced();

-- ------------------------------------------------------------- posting
-- Internal. Later phases call it from their own RPCs, after their own capability check.
create function private.post_journal_entry(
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
revoke execute on function private.post_journal_entry(uuid, text, jsonb, date, text, uuid, uuid, text, date) from public;

-- Public RPC. One reversal per entry; a reversal cannot be reversed; posts to the current open period.
create function public.reverse_journal_entry(p_entry_id uuid, p_reason text, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_orig public.journal_entries;
  v_lines jsonb;
  v_id uuid;
begin
  if not public.has_capability('finance.reverse') then
    raise exception 'permission denied: finance.reverse' using errcode = '42501';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  select * into v_orig from public.journal_entries where id = p_entry_id;
  if not found then raise exception 'journal entry not found' using errcode = 'P0002'; end if;
  if v_orig.reverses_entry_id is not null then
    raise exception 'a reversal cannot be reversed' using errcode = '23514';
  end if;
  if exists (select 1 from public.journal_entries where reverses_entry_id = p_entry_id and request_id <> p_request_id) then
    raise exception 'journal entry is already reversed' using errcode = '23505';
  end if;

  select jsonb_agg(jsonb_build_object(
      'account', account_code, 'debit', credit, 'credit', debit, 'project_id', project_id, 'client_id', client_id,
      'supplier_id', supplier_id, 'contractor_id', contractor_id, 'employee_id', employee_id, 'partner_id', partner_id,
      'cash_account_id', cash_account_id, 'expense_category_id', expense_category_id, 'memo', memo) order by line_no)
    into v_lines from public.journal_lines where entry_id = p_entry_id;

  v_id := private.post_journal_entry(p_request_id, 'Reversal of ' || v_orig.entry_number, v_lines, null,
    'reversal', p_entry_id, p_entry_id, btrim(p_reason));
  perform private.write_audit('reverse', 'journal_entries', v_id::text, btrim(p_reason),
    jsonb_build_object('reverses', p_entry_id));
  return v_id;
end $$;
revoke execute on function public.reverse_journal_entry(uuid, text, uuid) from public;
grant execute on function public.reverse_journal_entry(uuid, text, uuid) to authenticated;

-- ------------------------------------------------------------- periods
-- FOR UPDATE waits for every posting transaction that holds the period row FOR SHARE.
-- Later postings then see "closed". The advisory lock keeps close/reopen decisions in order.
create function public.close_period(p_month date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_period public.accounting_periods;
begin
  if not public.has_capability('periods.close') then
    raise exception 'permission denied: periods.close' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('period_state'));
  insert into public.accounting_periods (period_month) values (v_month) on conflict (period_month) do nothing;
  select * into v_period from public.accounting_periods where period_month = v_month for update;
  if v_period.state = 'closed' then raise exception 'period is already closed' using errcode = '55006'; end if;
  update public.accounting_periods
    set state = 'closed', closed_at = clock_timestamp(), closed_by = (select auth.uid())
    where id = v_period.id;
end $$;

create function public.reopen_period(p_month date, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_period public.accounting_periods;
begin
  if not public.has_capability('periods.close') then
    raise exception 'permission denied: periods.close' using errcode = '42501';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('period_state'));
  select * into v_period from public.accounting_periods where period_month = v_month for update;
  if not found or v_period.state <> 'closed' then
    raise exception 'period is not closed' using errcode = '55006';
  end if;
  if exists (select 1 from public.accounting_periods where state = 'closed' and period_month > v_month) then
    raise exception 'only the latest closed period can be reopened' using errcode = '55006';
  end if;
  if v_period.distribution_finalised then
    raise exception 'distribution is finalised for this period' using errcode = '55006';
  end if;
  perform set_config('app.audit_reason', btrim(p_reason), true);
  update public.accounting_periods set state = 'open', closed_at = null, closed_by = null where id = v_period.id;
  perform set_config('app.audit_reason', '', true);
end $$;
revoke execute on function public.close_period(date) from public;
revoke execute on function public.reopen_period(date, text) from public;
grant execute on function public.close_period(date), public.reopen_period(date, text) to authenticated;

-- --------------------------------------------------------- profit split
-- Largest remainder. Ties go to the earlier partner. Works for negative totals (same split, sign applied after).
create function public.split_by_shares(p_total bigint, p_shares int[]) returns bigint[]
language plpgsql immutable set search_path = '' as $$
declare
  v_abs numeric := abs(p_total::numeric);
  v_sum numeric;
  v_left numeric;
begin
  if coalesce(cardinality(p_shares), 0) = 0 then raise exception 'shares are required' using errcode = '22023'; end if;
  if exists (select 1 from unnest(p_shares) x where x is null or x <= 0) then
    raise exception 'every share must be a positive integer' using errcode = '22023';
  end if;
  select sum(x) into v_sum from unnest(p_shares) x;
  select v_abs - sum(floor(v_abs * sh / v_sum)) into v_left from unnest(p_shares) sh;
  return (
    select array_agg(((b + case when rk <= v_left then 1 else 0 end) * sign(p_total::numeric))::bigint order by i)
    from (
      select i, b, row_number() over (order by r desc, i) rk
      from (
        select i, floor(v_abs * sh / v_sum) b, (v_abs * sh) % v_sum r
        from unnest(p_shares) with ordinality t(sh, i)
      ) q
    ) w
  );
end $$;
revoke execute on function public.split_by_shares(bigint, int[]) from public;
grant execute on function public.split_by_shares(bigint, int[]) to authenticated;

-- -------------------------------------------------------- trial balance
create view public.trial_balance with (security_invoker = true) as
select a.code, a.name, a.account_type, a.normal_side,
  coalesce(sum(l.debit), 0)::bigint as total_debit,
  coalesce(sum(l.credit), 0)::bigint as total_credit,
  (case a.normal_side
     when 'debit' then coalesce(sum(l.debit), 0) - coalesce(sum(l.credit), 0)
     else coalesce(sum(l.credit), 0) - coalesce(sum(l.debit), 0) end)::bigint as balance
from public.accounts a left join public.journal_lines l on l.account_code = a.code
group by a.code, a.name, a.account_type, a.normal_side;

-- --------------------------------------------------------------- access
alter table public.accounts enable row level security;
alter table public.cash_accounts enable row level security;
alter table public.expense_categories enable row level security;
alter table public.partners enable row level security;
alter table public.partner_share_versions enable row level security;
alter table public.accounting_periods enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;

-- Read policies only. Ledger tables have no write policy and no write grant.
create policy accounts_read on public.accounts for select to authenticated using (public.has_capability('finance.view'));
create policy cash_accounts_read on public.cash_accounts for select to authenticated using (public.has_capability('finance.view'));
create policy accounting_periods_read on public.accounting_periods for select to authenticated using (public.has_capability('finance.view'));
create policy journal_entries_read on public.journal_entries for select to authenticated using (public.has_capability('finance.view'));
create policy journal_lines_read on public.journal_lines for select to authenticated using (public.has_capability('finance.view'));
create policy expense_categories_read on public.expense_categories for select to authenticated using (public.is_active_user());
create policy partners_read on public.partners for select to authenticated using (public.has_capability('partners.view'));
create policy partner_share_versions_read on public.partner_share_versions for select to authenticated using (public.has_capability('partners.view'));

grant select on public.accounts, public.cash_accounts, public.expense_categories, public.partners,
  public.partner_share_versions, public.accounting_periods, public.journal_entries, public.journal_lines,
  public.trial_balance to authenticated;
