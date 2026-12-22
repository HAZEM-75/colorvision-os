-- Batch A, part 1: password-change gate, session and login RPCs, settings, activity log.
-- Contract: docs/contracts/1b-access.md

-- ---------------------------------------------------------------- gate
-- A user who must change the password is treated as inactive by every policy and RPC.
-- Only the change-password Edge Function (service role) clears the flag: the browser role has
-- no write grant, no write policy and no RPC on public.profiles.
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_active and not p.must_change_password
                   from public.profiles p where p.id = (select auth.uid())), false)
$$;
create or replace function public.has_capability(p_capability text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join public.user_capabilities uc on uc.user_id = p.id
    where p.id = (select auth.uid()) and p.is_active and not p.must_change_password
      and uc.capability = p_capability
  )
$$;

-- Own row stays readable while the password must be changed. A deactivated user still reads nothing.
create policy profiles_read_own on public.profiles for select to authenticated
  using (id = (select auth.uid()) and is_active);

-- Open to any signed-in user. Returns null when the token has no profile.
create function public.get_my_session() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'username', p.username, 'display_name_ar', p.display_name_ar,
    'is_active', p.is_active, 'must_change_password', p.must_change_password,
    'capabilities', case when p.is_active and not p.must_change_password then
      coalesce((select jsonb_agg(uc.capability order by uc.capability)
                from public.user_capabilities uc where uc.user_id = p.id), '[]'::jsonb)
      else '[]'::jsonb end)
  from public.profiles p where p.id = (select auth.uid())
$$;

-- -------------------------------------------------------------- logins
create table public.login_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete restrict,
  logged_in_at timestamptz not null default clock_timestamp()
);
create index login_events_user_idx on public.login_events (user_id, logged_in_at desc);
create trigger login_events_no_row_change before update or delete on public.login_events
  for each row execute function private.forbid_mutation();
create trigger login_events_no_truncate before truncate on public.login_events
  for each statement execute function private.forbid_mutation();

create function public.record_login() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.login_events (user_id)
    select p.id from public.profiles p where p.id = (select auth.uid());
  if not found then raise exception 'permission denied: no profile' using errcode = '42501'; end if;
end $$;

-- ------------------------------------------------------------ settings
-- Known keys and their types live in this constraint, so no code path can store a bad value.
-- A new setting needs a migration that extends it. CASE keeps the numeric cast behind the type check.
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint app_settings_value_valid check (
    case
      when key in ('qc.photos.execution', 'qc.photos.printing') then
        case when jsonb_typeof(value) = 'number'
          then value::numeric between 1 and 100 and value::numeric % 1 = 0 else false end
      when key = 'company.retention_percent' then
        case when jsonb_typeof(value) = 'number' then value::numeric between 0 and 100 else false end
      when key in ('tax.vat_enabled', 'tax.withholding_enabled') then jsonb_typeof(value) = 'boolean'
      else false
    end)
);
insert into public.app_settings (key, value) values
  ('qc.photos.execution', '5'), ('qc.photos.printing', '2'), ('company.retention_percent', '0'),
  ('tax.vat_enabled', 'false'), ('tax.withholding_enabled', 'false');
create trigger app_settings_audit after insert or update or delete on public.app_settings
  for each row execute function private.audit_row_change('key');

create function private.require_capability(p_capability text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_capability(p_capability) then
    raise exception 'permission denied: %', p_capability using errcode = '42501';
  end if;
end $$;

create function public.set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_capability('settings.manage');
  update public.app_settings
    set value = p_value, updated_at = clock_timestamp(), updated_by = (select auth.uid())
    where key = p_key;
  if not found then raise exception 'unknown setting' using errcode = '22023'; end if;
exception when check_violation or not_null_violation then
  raise exception 'invalid value for setting %', p_key using errcode = '22023';
end $$;

-- p_id null creates, otherwise updates. Blank, missing and duplicate values are rejected by the table constraints.
create function public.upsert_cash_account(p_id uuid, p_name text, p_is_active boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_capability('settings.manage');
  if p_id is null then
    insert into public.cash_accounts (name, is_active) values (btrim(p_name), p_is_active) returning id into v_id;
  else
    update public.cash_accounts set name = btrim(p_name), is_active = p_is_active where id = p_id returning id into v_id;
    if not found then raise exception 'cash account not found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end $$;

create function public.upsert_expense_category(p_id uuid, p_name text, p_is_active boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_capability('settings.manage');
  if p_id is null then
    insert into public.expense_categories (name, is_active) values (btrim(p_name), p_is_active) returning id into v_id;
  else
    update public.expense_categories set name = btrim(p_name), is_active = p_is_active where id = p_id returning id into v_id;
    if not found then raise exception 'expense category not found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end $$;

create function public.upsert_partner(p_id uuid, p_name text, p_sort_order int, p_is_active boolean, p_notes text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_capability('settings.manage');
  if p_id is null then
    insert into public.partners (name, sort_order, is_active, notes)
      values (btrim(p_name), p_sort_order, p_is_active, nullif(btrim(p_notes), '')) returning id into v_id;
  else
    update public.partners
      set name = btrim(p_name), sort_order = p_sort_order, is_active = p_is_active, notes = nullif(btrim(p_notes), '')
      where id = p_id returning id into v_id;
    if not found then raise exception 'partner not found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end $$;

create function public.add_partner_share_version(p_partner_id uuid, p_shares int, p_effective_from date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_capability('settings.manage');
  insert into public.partner_share_versions (partner_id, shares, effective_from)
    values (p_partner_id, p_shares, p_effective_from) returning id into v_id;
  return v_id;
end $$;

-- Partners are never deleted. Share history is never rewritten: a change is a new version.
create trigger partners_no_delete before delete on public.partners
  for each row execute function private.forbid_mutation();
create trigger partner_share_versions_no_row_change before update or delete on public.partner_share_versions
  for each row execute function private.forbid_mutation();

-- -------------------------------------------------------- activity log
-- security_invoker: the audit_logs policy (users.manage) decides who sees rows.
create view public.activity_log with (security_invoker = true) as
select a.id, a.created_at, a.actor_id, p.display_name_ar as actor_name,
  a.action, a.entity, a.entity_id, a.reason, a.changes
from public.audit_logs a left join public.profiles p on p.id = a.actor_id;

-- -------------------------------------------------------------- access
alter table public.login_events enable row level security;
alter table public.app_settings enable row level security;
create policy login_events_read on public.login_events for select to authenticated
  using (public.has_capability('users.manage'));
create policy app_settings_read on public.app_settings for select to authenticated
  using (public.is_active_user());
grant select on public.login_events, public.app_settings, public.activity_log to authenticated;

revoke execute on function private.require_capability(text) from public;
revoke execute on function public.get_my_session(), public.record_login(), public.set_setting(text, jsonb),
  public.upsert_cash_account(uuid, text, boolean), public.upsert_expense_category(uuid, text, boolean),
  public.upsert_partner(uuid, text, int, boolean, text), public.add_partner_share_version(uuid, int, date)
  from public;
grant execute on function public.get_my_session(), public.record_login(), public.set_setting(text, jsonb),
  public.upsert_cash_account(uuid, text, boolean), public.upsert_expense_category(uuid, text, boolean),
  public.upsert_partner(uuid, text, int, boolean, text), public.add_partner_share_version(uuid, int, date)
  to authenticated;
