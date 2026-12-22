// Real parallel connections against the local Supabase database (run after `supabase db reset`).
// These tests commit real rows, so `npm run db:reset` is the cleanup.
import { randomUUID } from 'node:crypto';
import { afterAll, expect, test } from 'vitest';
import { Client } from 'pg';

const URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const clients: Client[] = [];

async function connect(): Promise<Client> {
  const c = new Client({ connectionString: URL });
  await c.connect();
  clients.push(c);
  return c;
}
afterAll(async () => {
  await Promise.all(clients.map((c) => c.end().catch(() => undefined)));
});

const asUser = async (c: Client, userId: string) => {
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [
    JSON.stringify({ sub: userId, role: 'authenticated' }),
  ]);
  await c.query('set local role authenticated');
};

test('10 simultaneous conversions of one quotation create exactly one project', async () => {
  const admin = await connect();
  const user = randomUUID();
  await admin.query(`insert into auth.users (id, email) values ($1, $2)`, [
    user,
    `converter-${user}@users.invalid`,
  ]);
  await admin.query(
    `insert into public.profiles (id, username, display_name_ar, must_change_password) values ($1, $2, 'مستخدم', false)`,
    [user, `converter-${user}`],
  );

  await admin.query('begin');
  await asUser(admin, user);
  const one = async (sql: string, params: unknown[]) =>
    (await admin.query(sql, params)).rows[0].v as string;
  const client = await one(`select public.create_client($1) as v`, [
    'concurrency test',
  ]);
  const quotation = await one(
    `select public.create_quotation($1, 'execution', 'concurrency test') as v`,
    [client],
  );
  await admin.query(
    `select public.save_quotation_draft($1, $2, 'execution', 'concurrency test', current_date, $3::jsonb,
       (select updated_at from public.quotations where id = $1))`,
    [
      quotation,
      client,
      JSON.stringify([
        {
          description: 'x',
          pricing_mode: 'unit',
          quantity: 1,
          unit_price: 100,
          expected_cost: 1,
        },
      ]),
    ],
  );
  await admin.query(`select public.send_quotation($1)`, [quotation]);
  await admin.query(`select public.accept_quotation($1, 'phone', 'test')`, [
    quotation,
  ]);
  await admin.query('commit');

  const conns = await Promise.all(Array.from({ length: 10 }, connect));
  const results = await Promise.all(
    conns.map(async (c) => {
      await c.query('begin');
      try {
        await asUser(c, user);
        await c.query(`select public.convert_quotation_to_project($1)`, [
          quotation,
        ]);
        await c.query('select pg_sleep(0.2)'); // hold the lock so the others really queue
        await c.query('commit');
        return 'ok';
      } catch (e) {
        await c.query('rollback');
        const { code, message } = e as { code?: string; message: string };
        return `${code} ${message.split(':')[0]}`;
      }
    }),
  );
  expect(results.filter((r) => r === 'ok')).toHaveLength(1);
  expect(results.filter((r) => r === '55006 already_converted')).toHaveLength(
    9,
  );

  const { rows } = await admin.query(
    `select (select count(*)::int from public.projects where quotation_id = $1) as projects,
            (select count(*)::int from public.project_contracts where quotation_id = $1) as contracts,
            (select state from public.quotations where id = $1) as state`,
    [quotation],
  );
  expect(rows[0]).toEqual({ projects: 1, contracts: 1, state: 'converted' });
});
