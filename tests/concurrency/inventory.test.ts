// Real parallel connections against the local Supabase database (run after `supabase db reset`).
// Parallel issues of the same material must never take more than is in stock, and ledger and stock must still agree.
import { randomUUID } from 'node:crypto';
import { afterAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import { call, closeAll, connect, hint, newProject, newUser } from './helpers';

afterAll(closeAll);
const closeSome = (cs: Client[]) =>
  Promise.all(cs.map((c) => c.end().catch(() => undefined)));

test('parallel issues of one material never take more than is in stock', async () => {
  const admin = await connect();
  const setup = await connect(); // sequential setup shares one connection: the local server allows about 100 in all
  const user = await newUser(admin);
  const client = await call(
    setup,
    user,
    `select public.create_client('inventory concurrency') as v`,
  );
  const projects: string[] = [];
  for (let i = 0; i < 3; i++) {
    projects.push(
      await newProject(setup, user, client, [
        { quantity: 10, unit_price: 1000 },
      ]),
    );
  }
  const before = (
    await admin.query(
      `select coalesce(sum(debit - credit), 0)::bigint as v from public.journal_lines where account_code = '1200'`,
    )
  ).rows[0].v as string;
  const material = await call(
    setup,
    user,
    `select public.upsert_material(null, $1, 'pc', 0) as v`,
    [`concurrency ${user}`],
  );
  const supplier = await call(
    setup,
    user,
    `select public.upsert_supplier(null, $1) as v`,
    [`s ${user}`],
  );
  await call(
    setup,
    user,
    `select public.post_supplier_bill($1, $2,
       jsonb_build_array(jsonb_build_object('kind', 'stock', 'material_id', $3::uuid, 'quantity', 100, 'amount', 10000))) as v`,
    [randomUUID(), supplier, material],
  );

  // 12 issues of 10 against 100 in stock, from 12 connections, spread over three projects.
  const conns = await Promise.all(Array.from({ length: 12 }, connect));
  const results = await Promise.all(
    conns.map(async (c, i) => {
      try {
        await call(
          c,
          user,
          `select public.issue_stock($1, $2, $3, 10) as v`,
          [randomUUID(), material, projects[i % 3]],
          0.05,
        );
        return 'ok';
      } catch (e) {
        return hint(e);
      }
    }),
  );
  await closeSome(conns);
  expect(results.filter((r) => r === 'ok')).toHaveLength(10);
  expect(results.filter((r) => r === 'negative_stock')).toHaveLength(2);

  const level = (
    await admin.query(
      `select quantity::int as q, value::int as v from public.stock_levels where material_id = $1`,
      [material],
    )
  ).rows[0];
  expect(level).toEqual({ q: 0, v: 0 });
  const moved = (
    await admin.query(
      `select coalesce(sum(value), 0)::int as v from public.stock_movements where material_id = $1`,
      [material],
    )
  ).rows[0].v;
  expect(moved).toBe(0);
  const after = (
    await admin.query(
      `select coalesce(sum(debit - credit), 0)::bigint as v from public.journal_lines where account_code = '1200'`,
    )
  ).rows[0].v as string;
  expect(after).toBe(before); // this material's 10,000 came in and went out; 1200 is where it started
  const wip = (
    await admin.query(
      `select coalesce(sum(debit - credit), 0)::int as v from public.journal_lines where account_code = '1150' and project_id = any($1)`,
      [projects],
    )
  ).rows[0].v;
  expect(wip).toBe(10000);
});

test('the same request id issues once', async () => {
  const admin = await connect();
  const setup = await connect();
  const user = await newUser(admin);
  const client = await call(
    setup,
    user,
    `select public.create_client('inventory idempotency') as v`,
  );
  const project = await newProject(setup, user, client, [
    { quantity: 10, unit_price: 1000 },
  ]);
  const material = await call(
    setup,
    user,
    `select public.upsert_material(null, $1, 'pc', 0) as v`,
    [`idem ${user}`],
  );
  await call(
    setup,
    user,
    `select public.adjust_stock($1, $2, 50, 'opening count', p_total_value => 5000) as v`,
    [randomUUID(), material],
  );
  const request = randomUUID();
  const conns = await Promise.all(Array.from({ length: 6 }, connect));
  const ids = await Promise.all(
    conns.map((c) =>
      call(
        c,
        user,
        `select public.issue_stock($1, $2, $3, 5) as v`,
        [request, material, project],
        0.05,
      ),
    ),
  );
  await closeSome(conns);
  expect(new Set(ids).size).toBe(1);
  const level = (
    await admin.query(
      `select quantity::int as q from public.stock_levels where material_id = $1`,
      [material],
    )
  ).rows[0].q;
  expect(level).toBe(45);
});
