// Shared by the delivery and random-sequence tests. They commit real rows, so `npm run db:reset` is the cleanup.
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';

const URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const clients: Client[] = [];

export async function connect(): Promise<Client> {
  const c = new Client({ connectionString: URL });
  await c.connect();
  clients.push(c);
  return c;
}

export async function closeAll(): Promise<void> {
  await Promise.all(clients.map((c) => c.end().catch(() => undefined)));
}

export async function newUser(admin: Client): Promise<string> {
  const user = randomUUID();
  await admin.query(`insert into auth.users (id, email) values ($1, $2)`, [
    user,
    `u-${user}@users.invalid`,
  ]);
  await admin.query(
    `insert into public.profiles (id, username, display_name_ar, must_change_password) values ($1, $2, 'مستخدم', false)`,
    [user, `u-${user}`],
  );
  return user;
}

/** One statement in its own transaction as a normal user. Returns column v of the first row. */
export async function call(
  c: Client,
  user: string,
  sql: string,
  params: unknown[] = [],
  holdSeconds = 0,
): Promise<string> {
  await c.query('begin');
  try {
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: user, role: 'authenticated' }),
    ]);
    await c.query('set local role authenticated');
    const { rows } = await c.query(sql, params);
    if (holdSeconds) await c.query('select pg_sleep($1)', [holdSeconds]); // keep the locks so the others really queue
    await c.query('commit');
    return rows[0]?.v as string;
  } catch (e) {
    await c.query('rollback');
    throw e;
  }
}

/** The hint: a constraint name, or the prefix of the message. */
export const hint = (e: unknown): string => {
  const { constraint, message } = e as { constraint?: string; message: string };
  return constraint ?? message.split(':')[0]!;
};

export async function newProject(
  c: Client,
  user: string,
  clientId: string,
  lines: { quantity: number; unit_price: number }[],
  discountPercent: number | null = null,
): Promise<string> {
  const q = await call(
    c,
    user,
    `select public.create_quotation($1, 'execution', 'test') as v`,
    [clientId],
  );
  await call(
    c,
    user,
    `select public.save_quotation_draft($1, $2, 'execution', 'test', current_date, $3::jsonb,
       (select updated_at from public.quotations where id = $1), p_discount_percent => $4) as v`,
    [
      q,
      clientId,
      JSON.stringify(
        lines.map((l) => ({
          description: 'x',
          pricing_mode: 'unit',
          expected_cost: 1,
          ...l,
        })),
      ),
      discountPercent,
    ],
  );
  await call(c, user, `select public.send_quotation($1, 'test') as v`, [q]);
  await call(
    c,
    user,
    `select public.accept_quotation($1, 'phone', 'test') as v`,
    [q],
  );
  const project = await call(
    c,
    user,
    `select public.convert_quotation_to_project($1) as v`,
    [q],
  );
  await waiveQuality(c, user, project);
  return project;
}

/** These tests are about money: every deliverable gets the written "no review needed" waiver. */
export const waiveQuality = (c: Client, user: string, project: string) =>
  call(
    c,
    user,
    `select count(public.waive_deliverable_qc(id, 'test')) as v from public.project_deliverables
     where project_id = $1 and qc_waived_at is null`,
    [project],
  );
