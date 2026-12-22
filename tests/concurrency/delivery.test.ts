// Real parallel connections against the local Supabase database (run after `supabase db reset`).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import { call, closeAll, connect, hint, newProject, newUser } from './helpers';

let admin: Client;
let conns: Client[];
let user: string;
let client: string;

beforeAll(async () => {
  admin = await connect();
  user = await newUser(admin);
  client = await call(
    admin,
    user,
    `select public.create_client('delivery test') as v`,
  );
  conns = await Promise.all(Array.from({ length: 8 }, connect));
});
afterAll(closeAll);

const deliver = (
  c: Client,
  request: string,
  project: string,
  quantity: number,
) =>
  call(
    c,
    user,
    `select public.confirm_delivery($1, $2, (select jsonb_agg(jsonb_build_object('deliverable_id', id, 'quantity', $3::numeric))
       from public.project_deliverables where project_id = $2), 'test') as v`,
    [request, project, quantity],
    0.1,
  ).catch(hint);

const state = async (project: string) =>
  (
    await admin.query(
      `select (select delivered_quantity::float from public.project_deliverables where project_id = $1) as delivered,
         (select count(*)::int from public.project_deliveries where project_id = $1) as deliveries,
         (select sum(credit - debit)::int from public.journal_lines where project_id = $1 and account_code = '4000') as revenue`,
      [project],
    )
  ).rows[0];

test('a double click delivers once', async () => {
  const project = await newProject(admin, user, client, [
    { quantity: 10, unit_price: 1000 },
  ]);
  const request = randomUUID();
  const ids = await Promise.all(
    conns.map((c) => deliver(c, request, project, 1)),
  );
  expect(new Set(ids).size).toBe(1);
  expect(await state(project)).toEqual({
    delivered: 1,
    deliveries: 1,
    revenue: 1000,
  });
});

test('parallel deliveries never exceed the quantity', async () => {
  const project = await newProject(admin, user, client, [
    { quantity: 10, unit_price: 1000 },
  ]);
  const results = await Promise.all(
    conns.map((c) => deliver(c, randomUUID(), project, 3)),
  );
  expect(results.filter((r) => r === 'delivery_exceeds_quantity')).toHaveLength(
    5,
  );
  expect(await state(project)).toEqual({
    delivered: 9,
    deliveries: 3,
    revenue: 9000,
  });
});

test('receipts over the same projects in opposite order do not deadlock', async () => {
  const projects = [
    await newProject(admin, user, client, [{ quantity: 1, unit_price: 1000 }]),
    await newProject(admin, user, client, [{ quantity: 1, unit_price: 1000 }]),
  ];
  const cash = await call(
    admin,
    user,
    `select public.upsert_cash_account(null, $1, true) as v`,
    [`cash ${user}`],
  );
  const results = await Promise.all(
    conns.map((c, i) =>
      call(
        c,
        user,
        `select public.post_client_receipt($1, $2::jsonb, 'cash', $3, p_warning_reason => 'test') as v`,
        [
          randomUUID(),
          JSON.stringify(
            (i % 2 ? projects : [...projects].reverse()).map((project_id) => ({
              project_id,
              amount: 100 + i,
            })),
          ),
          cash,
        ],
        0.05,
      ).then(
        () => 'ok',
        (e) => (e as Error).message,
      ),
    ),
  );
  expect(results).toEqual(Array(8).fill('ok'));
});
