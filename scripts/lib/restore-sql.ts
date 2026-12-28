import type { Manifest } from './backup-format.ts';

// The SQL around the data of a backup.
// Migrations put rows in these tables of a new project. Every other table must be empty before a restore.
// A new migration that seeds another table must add it here, or the restore refuses.
const SEEDED = [
  'accounts',
  'app_settings',
  'audit_logs',
  'capabilities',
  'company_profile',
  'division_rules',
];

const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

export function restoreSql(manifest: Manifest) {
  const check = `do $check$
declare v_table regclass; v_found boolean; v_version text;
begin
  select max(version) into v_version from supabase_migrations.schema_migrations;
  if v_version is distinct from ${literal(manifest.schema_version)} then
    raise exception 'Refused: the target schema is %, the backup needs %', v_version, ${literal(manifest.schema_version)};
  end if;
  for v_table in
    select c.oid from pg_catalog.pg_class c
    where c.relkind = 'r' and (c.oid = 'auth.users'::regclass or c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
      and not (c.relnamespace = 'public'::regnamespace and c.relname in (${SEEDED.map(literal).join(', ')})))
  loop
    execute format('select exists (select 1 from %s)', v_table) into v_found;
    if v_found then raise exception 'Refused: the target is not empty, % has rows', v_table; end if;
  end loop;
  if exists (select 1 from public.audit_logs where actor_id is not null) then
    raise exception 'Refused: the target is not empty, somebody already worked on it';
  end if;
end $check$;
`;
  // replica: the backup holds finished rows, so triggers, foreign keys and audit must not run again.
  // The check is repeated inside the transaction, then the seeded rows make room for the backed-up ones.
  const before = `begin;
${check}
set local session_replication_role = replica;
do $clear$
begin
  execute (select 'truncate ' || string_agg(c.oid::regclass::text, ', ') from pg_catalog.pg_class c
    where c.relkind = 'r' and c.relnamespace in ('public'::regnamespace, 'private'::regnamespace));
end $clear$;
`;
  const after = `
set local session_replication_role = origin;
do $verify$
declare v record; v_count bigint;
begin
  for v in select key, value::bigint as expected from jsonb_each_text(${literal(JSON.stringify(manifest.row_counts))}::jsonb) loop
    execute format('select count(*) from %s', v.key::regclass) into v_count;
    if v_count <> v.expected then raise exception 'Row count of %: % instead of %', v.key, v_count, v.expected; end if;
  end loop;
  if exists (select 1 from public.journal_lines group by entry_id having sum(debit) <> sum(credit)) then
    raise exception 'A journal entry is not balanced';
  end if;
  if exists (select 1 from public.journal_entries e where not exists (select 1 from public.journal_lines l where l.entry_id = e.id)) then
    raise exception 'A journal entry has no lines';
  end if;
  if (select coalesce(sum(debit - credit), 0) from public.journal_lines where account_code = '1200')
      <> (select coalesce(sum(value), 0) from public.stock_levels) then
    raise exception 'The value of the stock does not match account 1200';
  end if;
  if exists (select 1 from public.profiles p where not exists (select 1 from auth.users u where u.id = p.id)) then
    raise exception 'A user has no login account';
  end if;
end $verify$;
commit;
`;
  return { check, before, after };
}
