-- Phase 1A: document numbering. One locked counter row per prefix and Cairo year.

create table public.document_counters (
  prefix text not null check (prefix ~ '^[A-Z]{1,6}$'),
  doc_year int not null,
  last_value int not null default 0 check (last_value >= 0),
  primary key (prefix, doc_year)
);
alter table public.document_counters enable row level security; -- no policy: nobody reads it directly

-- The upsert locks the row until the creating transaction ends, so numbers are
-- consecutive and never reused (a rollback also rolls the counter back).
create function private.next_document_number(p_prefix text, p_at timestamptz default now())
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_year int := extract(year from (p_at at time zone 'Africa/Cairo'))::int;
  v_n int;
begin
  insert into public.document_counters as c (prefix, doc_year, last_value)
  values (p_prefix, v_year, 1)
  on conflict (prefix, doc_year) do update set last_value = c.last_value + 1
  returning c.last_value into v_n;
  -- lpad would truncate past 999, so only pad below 1000.
  return p_prefix || '-' || v_year || '-' || case when v_n < 1000 then lpad(v_n::text, 3, '0') else v_n::text end;
end $$;
revoke execute on function private.next_document_number(text, timestamptz) from public;
