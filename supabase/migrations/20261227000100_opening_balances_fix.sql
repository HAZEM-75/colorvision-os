-- Review fix: private.apply_opening_balances called private.create_opening_project inside a WHERE clause.
-- A volatile function there runs once per row of public.projects: with no project it never ran (the line then
-- failed on a missing client dimension), with several it created duplicates and failed on projects_one_client_balance.
-- The function now runs once, into a variable. Nothing else in the body changed.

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
