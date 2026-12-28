// Real parallel connections against the local Supabase database (run after `supabase db reset`).
// These tests commit real rows. The ledger is append-only, so `npm run db:reset` is the cleanup.
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { Client } from 'pg';

const URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clients: Client[] = [];

async function connect(): Promise<Client> {
  const c = new Client({ connectionString: URL });
  await c.connect();
  clients.push(c);
  return c;
}

async function createUser(db: Client, name: string): Promise<string> {
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email) values ($1, $2)`, [
    id,
    `${name}-${id}@users.invalid`,
  ]);
  await db.query(
    `insert into public.profiles (id, username, display_name_ar, must_change_password) values ($1, $2, 'مستخدم', false)`,
    [id, `${name}-${id}`],
  );
  return id;
}

const lines = JSON.stringify([
  { account: '1200', debit: 100 },
  { account: '3900', credit: 100 },
]);
const post = (c: Client, date: string) =>
  c.query(
    `select private.post_journal_entry($1, 'concurrency test', $2::jsonb, $3::date) as id`,
    [randomUUID(), lines, date],
  );
const asUser = async (c: Client, userId: string) => {
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [
    JSON.stringify({ sub: userId, role: 'authenticated' }),
  ]);
  await c.query('set local role authenticated');
};

// Same, for a connection that runs several transactions.
const asUserSession = async (c: Client, userId: string) => {
  await c.query(`select set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ sub: userId, role: 'authenticated' }),
  ]);
  await c.query('set role authenticated');
};

let admin: Client;
beforeAll(async () => {
  admin = await connect();
});
// Free the connection slots after every test: the local database allows only a limited number.
afterEach(async () => {
  const done = clients.splice(0).filter((c) => c !== admin);
  await Promise.all(done.map((c) => c.end().catch(() => undefined)));
  clients.push(admin);
});
afterAll(async () => {
  await Promise.all(clients.map((c) => c.end().catch(() => undefined)));
});

describe('numbering', () => {
  test('14. 20 simultaneous requests get 20 distinct consecutive numbers', async () => {
    const prefix = Array.from({ length: 4 }, () =>
      String.fromCharCode(65 + Math.floor(Math.random() * 26)),
    ).join('');
    const conns = await Promise.all(Array.from({ length: 20 }, connect));
    const numbers = await Promise.all(
      conns.map(async (c) => {
        await c.query('begin');
        const { rows } = await c.query(
          `select private.next_document_number($1) as n`,
          [prefix],
        );
        await c.query('select pg_sleep(0.05)'); // hold the counter row so the others really queue
        await c.query('commit');
        return rows[0].n as string;
      }),
    );
    const seq = numbers
      .map((n) => Number(n.split('-')[2]))
      .sort((a, b) => a - b);
    expect(new Set(numbers).size).toBe(20);
    expect(seq).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });
});

describe('closing a period while posting', () => {
  test('closing a month waits for a posting into an earlier month that has no row yet', async () => {
    const user = await createUser(admin, 'early');
    const [poster, closer] = await Promise.all([connect(), connect()]);
    await poster.query('begin');
    await post(poster, '2024-10-10'); // its period row is not visible to the closer
    await asUserSession(closer, user);
    const closing = closer
      .query(`select public.close_period('2024-12-01')`)
      .then(
        () => 'closed',
        (e: Error) => e.message.split(':')[0],
      );
    await sleep(300);
    await poster.query('commit');
    expect(await closing).toBe('earlier_month_open');
    // Leave no open month behind for the next tests.
    await closer.query(`select public.close_period('2024-10-01')`);
  });

  test('15a. close waits for an in-progress posting, and later postings are refused', async () => {
    const user = await createUser(admin, 'closer');
    const [poster, closer, late] = await Promise.all([
      connect(),
      connect(),
      connect(),
    ]);

    await poster.query('begin');
    const { rows } = await post(poster, '2025-01-10'); // holds the period row, not yet committed
    const entryId = rows[0].id as string;

    await closer.query('begin');
    await asUser(closer, user);
    let closed = false;
    const closing = closer
      .query(`select public.close_period('2025-01-01')`)
      .then(() => (closed = true));
    await sleep(500);
    expect(closed).toBe(false); // still waiting for the posting transaction

    await poster.query('commit');
    await closing;
    await closer.query('commit');
    expect(closed).toBe(true);

    await expect(post(late, '2025-01-20')).rejects.toMatchObject({
      code: '55006',
    });

    const { rows: check } = await admin.query(
      `select count(*)::int as late from public.journal_entries e join public.accounting_periods p on p.id = e.period_id
       where p.period_month = '2025-01-01' and e.created_at > p.closed_at`,
    );
    expect(check[0].late).toBe(0);

    // 17. lines cannot be added to an entry once its transaction is over.
    await expect(
      admin.query(
        `insert into public.journal_lines (entry_id, line_no, account_code, debit) values ($1, 3, '1200', 1)`,
        [entryId],
      ),
    ).rejects.toMatchObject({ code: '55006' });
  });

  test('15b. 25 racing postings and a close: nothing is added after the close', async () => {
    const user = await createUser(admin, 'racer');
    for (const month of ['2025-02', '2025-03', '2025-04']) {
      const posters = await Promise.all(Array.from({ length: 25 }, connect));
      const closer = await connect();
      let accepted = 0;
      let refused = 0;
      const runPoster = async (c: Client) => {
        await sleep(Math.random() * 30);
        await c.query('begin');
        try {
          await post(c, `${month}-15`);
          await sleep(Math.random() * 20);
          await c.query('commit');
          accepted++;
        } catch (e) {
          await c.query('rollback');
          if ((e as { code?: string }).code !== '55006') throw e;
          refused++;
        }
      };
      const runCloser = async () => {
        await sleep(25);
        await closer.query('begin');
        await asUser(closer, user);
        await closer.query(`select public.close_period($1)`, [`${month}-01`]);
        await closer.query('commit');
      };
      await Promise.all([...posters.map(runPoster), runCloser()]);
      // Release the 26 connections of this round: the local server allows about 100 for all services and tests together.
      await Promise.all(
        [...posters, closer].map((c) => c.end().catch(() => undefined)),
      );

      const { rows } = await admin.query(
        `select count(*)::int as total,
                count(*) filter (where e.created_at > p.closed_at)::int as after_close
         from public.journal_entries e join public.accounting_periods p on p.id = e.period_id
         where p.period_month = $1 and p.state = 'closed'`,
        [`${month}-01`],
      );
      expect(rows[0].after_close).toBe(0);
      expect(rows[0].total).toBe(accepted);
      expect(accepted + refused).toBe(25);
      console.info(
        `${month}: ${accepted} accepted before the close, ${refused} refused after it`,
      );
    }
  }, 60_000);
});

describe('last users.manage holder', () => {
  test('16. two simultaneous deactivations cannot remove both holders', async () => {
    // Other tests leave holders behind, so first make these two the only active holders.
    await admin.query(
      `update public.user_capabilities set capability = capability where false`,
    );
    const a = await createUser(admin, 'holder-a');
    const b = await createUser(admin, 'holder-b');
    await admin.query(
      `delete from public.user_capabilities where capability = 'users.manage' and user_id not in ($1, $2)`,
      [a, b],
    );
    const [c1, c2] = await Promise.all([connect(), connect()]);
    const deactivate = async (c: Client, id: string) => {
      await c.query('begin');
      try {
        await c.query(
          `update public.profiles set is_active = false where id = $1`,
          [id],
        );
        await sleep(300); // keep the first transaction open while the second one tries
        await c.query('commit');
        return 'ok';
      } catch (e) {
        await c.query('rollback');
        return (e as { code?: string }).code ?? 'error';
      }
    };
    const results = await Promise.all([deactivate(c1, a), deactivate(c2, b)]);
    expect(results.sort()).toEqual(['23514', 'ok']);
    const { rows } = await admin.query(
      `select count(*)::int as n from public.user_capabilities uc join public.profiles p on p.id = uc.user_id
       where uc.capability = 'users.manage' and p.is_active`,
    );
    expect(rows[0].n).toBe(1);
  });
});
