-- Phase 1A: schemas, default privileges, identity, capabilities, audit.
-- Internal functions live in schema "private" (not exposed by the API).

create schema private;
revoke all on schema private from public;

-- New tables and functions in public start closed. Access is granted explicitly.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;

-- Generic guard: append-only tables.
create function private.forbid_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% on % is not allowed (append-only)', tg_op, tg_table_name using errcode = '42501';
end $$;
revoke execute on function private.forbid_mutation() from public;

-- ---------------------------------------------------------------- audit
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  reason text,
  changes jsonb not null,
  created_at timestamptz not null default clock_timestamp()
);
alter table public.audit_logs enable row level security;
create trigger audit_logs_no_row_change before update or delete on public.audit_logs
  for each row execute function private.forbid_mutation();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function private.forbid_mutation();

-- Reusable row trigger. Stores changed fields only. Actor comes from the session.
-- The reason travels in the transaction-local setting app.audit_reason.
create function private.audit_row_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_changes jsonb;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;

  if tg_op = 'INSERT' then
    select jsonb_object_agg(key, jsonb_build_object('new', value)) into v_changes from jsonb_each(v_new);
  elsif tg_op = 'DELETE' then
    select jsonb_object_agg(key, jsonb_build_object('old', value)) into v_changes from jsonb_each(v_old);
  else
    select jsonb_object_agg(n.key, jsonb_build_object('old', o.value, 'new', n.value)) into v_changes
    from jsonb_each(v_old) o join jsonb_each(v_new) n using (key)
    where o.value is distinct from n.value;
    if v_changes is null then return null; end if;
  end if;

  insert into public.audit_logs (actor_id, action, entity, entity_id, reason, changes)
  values (
    (select auth.uid()), lower(tg_op), tg_table_name,
    coalesce(v_new, v_old) ->> coalesce(tg_argv[0], 'id'),
    nullif(current_setting('app.audit_reason', true), ''),
    v_changes
  );
  return null;
end $$;
revoke execute on function private.audit_row_change() from public;

-- Explicit audit row for actions that do not change an audited table.
create function private.write_audit(p_action text, p_entity text, p_entity_id text, p_reason text, p_changes jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, action, entity, entity_id, reason, changes)
  values ((select auth.uid()), p_action, p_entity, p_entity_id, p_reason, p_changes);
$$;
revoke execute on function private.write_audit(text, text, text, text, jsonb) from public;

-- ------------------------------------------------------------- identity
create table public.capabilities (code text primary key);
insert into public.capabilities (code) values
  ('users.manage'), ('settings.manage'), ('finance.view'), ('finance.post'), ('finance.reverse'),
  ('periods.close'), ('partners.view'), ('partners.withdraw'), ('inventory.adjust'), ('qc.review'),
  ('delivery.confirm'), ('project.close_exception'), ('contractor.pay_override');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  username text not null check (username = btrim(username) and username <> ''),
  display_name_ar text not null check (btrim(display_name_ar) <> ''),
  phone text,
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index profiles_username_ci_key on public.profiles (lower(username));

create table public.user_capabilities (
  user_id uuid not null references public.profiles (id) on delete restrict,
  capability text not null references public.capabilities (code) on delete restrict,
  primary key (user_id, capability)
);

-- New users receive every capability.
create function private.grant_all_capabilities() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_capabilities (user_id, capability)
  select new.id, code from public.capabilities;
  return null;
end $$;
revoke execute on function private.grant_all_capabilities() from public;
create trigger profiles_grant_all after insert on public.profiles
  for each row execute function private.grant_all_capabilities();

-- Users are never deleted.
create trigger profiles_no_delete before delete on public.profiles
  for each row execute function private.forbid_mutation();

-- The last active holder of users.manage cannot be deactivated or lose it.
-- An advisory lock serialises concurrent attempts; each statement then sees the other's commit.
create function private.guard_last_users_manage() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  if tg_table_name = 'profiles' then
    v_user := old.id;
  else
    if old.capability <> 'users.manage' then return coalesce(new, old); end if;
    if tg_op = 'UPDATE' and new.user_id = old.user_id and new.capability = old.capability then
      return new;
    end if;
    v_user := old.user_id;
  end if;

  perform pg_advisory_xact_lock(hashtext('users.manage'));

  if not exists (select 1 from public.user_capabilities
                 where user_id = v_user and capability = 'users.manage') then
    return coalesce(new, old);
  end if;
  if not exists (
    select 1 from public.user_capabilities uc join public.profiles p on p.id = uc.user_id
    where uc.capability = 'users.manage' and p.is_active and p.id <> v_user
  ) then
    raise exception 'cannot remove the last active holder of users.manage' using errcode = '23514';
  end if;
  return coalesce(new, old);
end $$;
revoke execute on function private.guard_last_users_manage() from public;
create trigger profiles_guard_last_manager before update of is_active on public.profiles
  for each row when (old.is_active and not new.is_active)
  execute function private.guard_last_users_manage();
create trigger user_capabilities_guard_last_manager before update or delete on public.user_capabilities
  for each row execute function private.guard_last_users_manage();

create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function private.audit_row_change('id');
create trigger user_capabilities_audit after insert or update or delete on public.user_capabilities
  for each row execute function private.audit_row_change('user_id');

-- Helpers. A deactivated user fails both, even with a live token.
create function public.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_active from public.profiles p where p.id = (select auth.uid())), false)
$$;
create function public.has_capability(p_capability text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join public.user_capabilities uc on uc.user_id = p.id
    where p.id = (select auth.uid()) and p.is_active and uc.capability = p_capability
  )
$$;
revoke execute on function public.is_active_user() from public;
revoke execute on function public.has_capability(text) from public;
grant execute on function public.is_active_user() to authenticated;
grant execute on function public.has_capability(text) to authenticated;

-- Access. Reads only; every write goes through RPC functions.
alter table public.capabilities enable row level security;
alter table public.profiles enable row level security;
alter table public.user_capabilities enable row level security;

create policy capabilities_read on public.capabilities for select to authenticated
  using (public.is_active_user());
create policy profiles_read on public.profiles for select to authenticated
  using (public.is_active_user());
create policy user_capabilities_read on public.user_capabilities for select to authenticated
  using (public.is_active_user() and (user_id = (select auth.uid()) or public.has_capability('users.manage')));
create policy audit_logs_read on public.audit_logs for select to authenticated
  using (public.has_capability('users.manage'));

grant select on public.capabilities, public.profiles, public.user_capabilities, public.audit_logs to authenticated;
