-- Batch A owner rules for the ledger:
--   1. a month closes only after it has ended (Cairo) and only when no earlier month is still open
--   2. users reverse only entries with no source document; a document reverses its own entries internally
--   3. users cannot post entries dated in the future

-- ------------------------------------------------------- future dates
-- null means "today", which is what private.post_journal_entry does with it.
create function private.assert_entry_date_allowed(p_date date) returns void
language plpgsql stable set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Africa/Cairo')::date;
begin
  if p_date > v_today then
    raise exception 'future_date_not_allowed: % is after today (%)', p_date, v_today using errcode = '22023';
  end if;
end $$;
revoke execute on function private.assert_entry_date_allowed(date) from public, anon, authenticated;

-- Every public posting RPC calls this one, never private.post_journal_entry directly.
create function private.post_journal_entry_checked(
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
begin
  perform private.assert_entry_date_allowed(p_entry_date);
  return private.post_journal_entry(p_request_id, p_description, p_lines, p_entry_date, p_source_type, p_source_id,
    p_reverses, p_reason, p_relates_to_month);
end $$;
revoke execute on function private.post_journal_entry_checked(uuid, text, jsonb, date, text, uuid, uuid, text, date)
  from public, anon, authenticated;

-- ----------------------------------------------------------- reversal
-- Shared logic. The caller must do its own capability check and decide whether the source document allows it.
create function private.reverse_journal_entry_internal(p_entry_id uuid, p_reason text, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_orig public.journal_entries;
  v_lines jsonb;
  v_id uuid;
begin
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

  v_id := private.post_journal_entry_checked(p_request_id, 'Reversal of ' || v_orig.entry_number, v_lines, null,
    'reversal', p_entry_id, p_entry_id, btrim(p_reason));
  perform private.write_audit('reverse', 'journal_entries', v_id::text, btrim(p_reason),
    jsonb_build_object('reverses', p_entry_id));
  return v_id;
end $$;
revoke execute on function private.reverse_journal_entry_internal(uuid, text, uuid) from public, anon, authenticated;

create or replace function public.reverse_journal_entry(p_entry_id uuid, p_reason text, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_capability('finance.reverse') then
    raise exception 'permission denied: finance.reverse' using errcode = '42501';
  end if;
  -- Reversals carry source_type 'reversal'; the shared logic refuses them with its own message.
  if exists (
    select 1 from public.journal_entries
    where id = p_entry_id and reverses_entry_id is null and (source_type is not null or source_id is not null)
  ) then
    raise exception 'entry_has_source_document: reverse it through its own document' using errcode = '55006';
  end if;
  return private.reverse_journal_entry_internal(p_entry_id, p_reason, p_request_id);
end $$;

-- ------------------------------------------------------------ closing
-- Same locking as before: the advisory lock orders close/reopen decisions, FOR UPDATE waits for postings in progress.
create or replace function public.close_period(p_month date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_earlier date;
  v_period public.accounting_periods;
begin
  if not public.has_capability('periods.close') then
    raise exception 'permission denied: periods.close' using errcode = '42501';
  end if;
  if (now() at time zone 'Africa/Cairo')::date < (v_month + interval '1 month')::date then
    raise exception 'month_not_ended: % can be closed only after it ends', to_char(v_month, 'YYYY-MM') using errcode = '55006';
  end if;
  perform pg_advisory_xact_lock(hashtext('period_state'));
  insert into public.accounting_periods (period_month) values (v_month) on conflict (period_month) do nothing;
  select * into v_period from public.accounting_periods where period_month = v_month for update;
  if v_period.state = 'closed' then raise exception 'period is already closed' using errcode = '55006'; end if;
  -- Checked after the wait above, so months opened by postings that finished meanwhile are seen.
  select min(period_month) into v_earlier from public.accounting_periods where state = 'open' and period_month < v_month;
  if v_earlier is not null then
    raise exception 'earlier_month_open: % is still open', to_char(v_earlier, 'YYYY-MM') using errcode = '55006';
  end if;
  update public.accounting_periods
    set state = 'closed', closed_at = clock_timestamp(), closed_by = (select auth.uid())
    where id = v_period.id;
end $$;
