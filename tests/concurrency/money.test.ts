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

test('simultaneous calls post one document and reverse it once', async () => {
  const admin = await connect();
  const user = randomUUID();
  await admin.query(`insert into auth.users (id, email) values ($1, $2)`, [
    user,
    `money-${user}@users.invalid`,
  ]);
  await admin.query(
    `insert into public.profiles (id, username, display_name_ar, must_change_password) values ($1, $2, 'مستخدم', false)`,
    [user, `money-${user}`],
  );
  const cash = (
    await admin.query(
      `insert into public.cash_accounts (name) values ($1) returning id`,
      [`concurrency ${user}`],
    )
  ).rows[0].id as string;

  const conns = await Promise.all(Array.from({ length: 8 }, connect));
  const all = (sql: string, params: () => unknown[]) =>
    Promise.all(
      conns.map(async (c) => {
        await c.query('begin');
        try {
          await c.query(`select set_config('request.jwt.claims', $1, true)`, [
            JSON.stringify({ sub: user, role: 'authenticated' }),
          ]);
          await c.query('set local role authenticated');
          const { rows } = await c.query(sql, params());
          await c.query('select pg_sleep(0.1)'); // hold the locks so the others really queue
          await c.query('commit');
          return rows[0].v as string;
        } catch (e) {
          await c.query('rollback');
          return (e as Error).message.split(':')[0]!;
        }
      }),
    );

  const request = randomUUID();
  const ids = await all(
    `select public.post_other_income($1, 500, 'cash', $2, 'test') as v`,
    () => [request, cash],
  );
  expect(new Set(ids).size).toBe(1);

  const reversals = await all(
    `select 'ok' as v from public.reverse_money_document($1, 'test', $2)`,
    () => [ids[0], randomUUID()],
  );
  expect(reversals.filter((r) => r === 'ok')).toHaveLength(1);
  expect(reversals.filter((r) => r === 'already_reversed')).toHaveLength(7);

  const { rows } = await admin.query(
    `select count(distinct entry_id)::int as entries, sum(debit - credit)::int as net
     from public.journal_lines where cash_account_id = $1`,
    [cash],
  );
  expect(rows[0]).toEqual({ entries: 2, net: 0 });
});
