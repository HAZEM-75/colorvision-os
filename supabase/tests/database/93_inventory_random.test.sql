begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Random sequences of every stock operation. After each step the books must agree:
-- 1200 equals the value of the stock, no level is negative, zero stock has zero value, and the movements add up to the levels.
-- Refusals are fine when they are the documented ones. Any other error, or any broken invariant, is a defect.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d1', 'rand_stock@users.invalid');
insert into public.profiles (id, username, display_name_ar, must_change_password)
values ('00000000-0000-0000-0000-0000000000d1', 'rand_stock', 'مستخدم', false);

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
create temp table docs (n serial primary key, id uuid);
grant all on docs to authenticated;
grant usage on sequence docs_n_seq to authenticated;
create temp table viol (step int, op text, message text);
grant all on viol to authenticated;
create temp table stats (op text, outcome text, n int default 0, primary key (op, outcome));
grant all on stats to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
insert into ids select 'c1', public.create_client('Client');
insert into ids select 's1', public.upsert_supplier(null, 'Supplier');
insert into ids select 'cash', public.upsert_cash_account(null, 'Safe', true);
select public.post_other_income(gen_random_uuid(), 100000000, 'cash', (select id from ids where k = 'cash'), 'cash to buy with');
insert into ids select 'm1', public.upsert_material(null, 'Mat one', 'kg');
insert into ids select 'm2', public.upsert_material(null, 'Mat two', 'pc');
insert into ids select 'm3', public.upsert_material(null, 'Mat three', 'm');
insert into ids select 'u3', public.set_material_unit((select id from ids where k = 'm3'), 'roll', 25);
do $$
declare
  v_q uuid := public.create_quotation((select id from ids where k = 'c1'), 'execution', 'rand');
begin
  perform public.save_quotation_draft(q.id, q.client_id, q.division, 'rand', q.request_date, jsonb_build_array(jsonb_build_object(
    'description', 'x', 'pricing_mode', 'unit', 'expected_cost', 1, 'quantity', 10, 'unit_price', 1000)), q.updated_at)
  from public.quotations q where q.id = v_q;
  perform public.send_quotation(v_q);
  perform public.accept_quotation(v_q, 'phone', 'Ali');
  insert into ids values ('p1', public.convert_quotation_to_project(v_q));
end $$;

select setseed(0.4242);
do $$
declare
  v_i int;
  v_op int;
  v_name text;
  v_m uuid;
  v_p uuid := (select id from ids where k = 'p1');
  v_s uuid := (select id from ids where k = 's1');
  v_target uuid;
  v_ok boolean;
  v_state text;
  v_msg text;
  v_bad text;
  v_unit uuid;
  v_pick int;
begin
  for v_i in 1..400 loop
    v_pick := 1 + floor(random() * 3)::int; -- chosen once: random() in a WHERE clause runs per row
    v_m := (select id from ids where k = 'm' || v_pick);
    v_op := floor(random() * 100)::int;
    v_ok := true; v_msg := null;
    begin
      if v_op < 30 then
        v_name := 'buy';
        v_unit := case when v_m = (select id from ids where k = 'm3') and random() < 0.5 then (select id from ids where k = 'u3') end;
        insert into docs (id) values (public.post_supplier_bill(gen_random_uuid(), v_s, jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
          'kind', 'stock', 'material_id', v_m, 'unit_id', v_unit, 'quantity', (1 + floor(random() * 40))::numeric,
          'amount', (100 + floor(random() * 9000))::bigint))), p_warning_reason => 'test'));
      elsif v_op < 55 then
        v_name := 'issue';
        perform public.issue_stock(gen_random_uuid(), v_m, v_p, (1 + floor(random() * 30))::numeric);
      elsif v_op < 65 then
        v_name := 'return';
        v_target := (select id from public.stock_movements where kind = 'issue' and reverses is null order by random() limit 1);
        if v_target is null then v_ok := null; else
          perform public.return_stock(gen_random_uuid(), v_target, (1 + floor(random() * 10))::numeric);
        end if;
      elsif v_op < 75 then
        v_name := 'waste';
        perform public.waste_stock(gen_random_uuid(), v_m, (1 + floor(random() * 12))::numeric, case when random() < 0.5 then 'spoiled' end,
          case when random() < 0.5 then v_p end);
      elsif v_op < 87 then
        v_name := 'adjust';
        perform public.adjust_stock(gen_random_uuid(), v_m, floor(random() * 60)::numeric, 'count', p_total_value => (100 + floor(random() * 3000))::bigint);
      else
        v_name := 'reverse';
        v_target := (select id from docs order by random() limit 1);
        if v_target is null then v_ok := null; else
          perform public.reverse_money_document(v_target, 'random reversal', gen_random_uuid());
        end if;
      end if;
    exception when others then
      v_ok := false; v_msg := sqlerrm;
      get stacked diagnostics v_state = returned_sqlstate;
      -- The refusals the rules call for.
      if v_msg ~ '^(negative_stock|return_exceeds_issue|stock_already_used|already_reversed|reason_required)' then
        null;
      else
        insert into viol values (v_i, v_name, v_state || ' ' || left(v_msg, 120));
      end if;
    end;
    if v_ok is not null then
      insert into stats (op, outcome, n) values (v_name, case when v_ok then 'done' else 'refused' end, 1)
      on conflict (op, outcome) do update set n = stats.n + 1;
    end if;
    v_bad := (select string_agg(x, '; ') from (
      select 'ledger ' || difference from public.stock_ledger_check where difference <> 0
      union all select 'level ' || material_id from public.stock_levels where quantity < 0 or value < 0 or (quantity = 0 and value <> 0)
      union all select 'movements ' || l.material_id from public.stock_levels l
        where (select coalesce(sum(quantity), 0) from public.stock_movements where material_id = l.material_id) <> l.quantity
          or (select coalesce(sum(value), 0) from public.stock_movements where material_id = l.material_id) <> l.value
      union all select 'after ' || material_id from (
        select distinct on (material_id) material_id, quantity_after, value_after from public.stock_movements order by material_id, seq desc) z
        join public.stock_levels l using (material_id) where z.quantity_after <> l.quantity or z.value_after <> l.value) t(x));
    if v_bad is not null then insert into viol values (v_i, coalesce(v_name, '?'), 'invariant: ' || v_bad); end if;
  end loop;
end $$;

select is((select count(*) from viol), 0::bigint, 'no step broke an invariant or failed for an undocumented reason');
select is((select coalesce(string_agg(step || ' ' || op || ' ' || message, ' | '), '') from (select * from viol order by step limit 3) v), '', 'and nothing to report');
select cmp_ok((select coalesce(sum(n), 0) from stats where outcome = 'done'), '>=', 150::bigint, 'most of the 400 steps did something');
select cmp_ok((select coalesce(n, 0) from stats where op = 'issue' and outcome = 'done'), '>=', 30, 'issues were exercised');
select cmp_ok((select coalesce(n, 0) from stats where op = 'return' and outcome = 'done'), '>=', 5, 'returns were exercised');
select cmp_ok((select coalesce(n, 0) from stats where op = 'adjust' and outcome = 'done'), '>=', 5, 'counts were exercised');
select cmp_ok((select coalesce(sum(n), 0) from stats where outcome = 'refused'), '>=', 5::bigint, 'refusals were exercised');
select is((select difference from public.stock_ledger_check), 0::bigint, 'at the end 1200 equals the stock');

select * from finish();
rollback;
