// Random valid operations through the public functions. After every one, the ledger of every project must equal what the
// documents and the deliveries say. The expected numbers are worked out here, not read from private.reconcile_project.
// Repeat a failure on a freshly reset database with: SEED=<printed seed> npx vitest run tests/concurrency/random-sequence.test.ts
import { randomUUID } from 'node:crypto';
import { afterAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import {
  call,
  closeAll,
  connect,
  hint,
  newProject,
  newUser,
  waiveQuality,
} from './helpers';

const SEED = Number(process.env.SEED ?? Date.now() % 1_000_000_000);
const STEPS = Number(process.env.STEPS ?? 400);

let s = SEED >>> 0;
/** mulberry32 */
const random = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1));
const pick = <T>(xs: T[]): T | undefined => xs[int(0, xs.length - 1)];

/** Refusals a random but honest user can meet. Anything else fails the test. */
const REFUSALS = new Set([
  'project_not_active',
  'refund_exceeds_received',
  'reversal_has_dependents',
  'document_already_paid',
  'deposit_was_kept',
  'deliverable_below_delivered',
  'deliverable_value_negative',
  'deliverable_zero_quantity_value',
  'contract_value_negative',
  'acceptance_exceeds_agreement',
  'retention_exceeded',
  'deposit_exceeded',
]);

/** a * b / c to the nearest integer, half away from zero. */
const ratio = (a: bigint, b: bigint, c: bigint) => {
  const n = a * b;
  const abs = n < 0n ? -n : n;
  const r = (2n * abs + c) / (2n * c);
  return n < 0n ? -r : r;
};

afterAll(closeAll);

test('random operations keep every project reconciled', async () => {
  console.log(`random-sequence SEED=${SEED} STEPS=${STEPS}`);
  const c: Client = await connect();
  const user = await newUser(c);
  const rpc = (sql: string, params: unknown[] = []) =>
    call(c, user, `select ${sql} as v`, params);
  const rows = async (sql: string, params: unknown[]) =>
    (await c.query(sql, params)).rows as Record<string, string>[];

  const cash = await rpc(`public.upsert_cash_account(null, $1, true)`, [
    `cash ${user}`,
  ]);
  const client = await rpc(`public.create_client('random')`);
  const supplier = await rpc(`public.upsert_supplier(null, 'random')`);
  const contractor = await rpc(`public.upsert_contractor(null, 'random')`);
  const projects = [
    await newProject(c, user, client, [{ quantity: 10, unit_price: 100000 }]),
    await newProject(
      c,
      user,
      client,
      [
        { quantity: 3, unit_price: 33333 },
        { quantity: 7, unit_price: 14287 },
        { quantity: 1, unit_price: 1 },
      ],
      7.77,
    ),
    await newProject(c, user, client, [{ quantity: 2, unit_price: 0 }]),
    await newProject(c, user, client, [
      { quantity: 0.333, unit_price: 99999 },
      { quantity: 5, unit_price: 777 },
    ]),
    await newProject(c, user, client, [{ quantity: 1, unit_price: 5000000 }]),
  ];
  const agreements: string[] = [];
  for (const p of projects)
    agreements.push(
      await rpc(
        `public.create_contractor_agreement($1, $2, $3, 'work', 500000, 10)`,
        [randomUUID(), contractor, p],
      ),
    );

  const documents = (where: string) =>
    rows(
      `select distinct d.id, d.doc_number from public.money_documents d left join public.money_document_lines l on l.document_id = d.id
       where d.state = 'posted' and d.created_by = $1 and ${where} order by d.doc_number`,
      [user],
    );
  const deliverables = (project: string) =>
    rows(
      `select id, quantity, net_value, ((quantity - delivered_quantity) * 1000)::bigint as left_milli
       from public.project_deliverables where project_id = $1 order by deliverable_no`,
      [project],
    );
  const costLines = (project: string) =>
    JSON.stringify([
      { kind: 'project_cost', project_id: project, amount: int(1, 300000) },
    ]);
  const change = async (project: string, line: unknown) => {
    const id = await rpc(
      `public.create_change_order($1, 'random', $2::jsonb)`,
      [project, JSON.stringify([line])],
    );
    try {
      await rpc(`public.approve_change_order($1, 'phone', 'test')`, [id]);
      await waiveQuality(c, user, project);
    } catch (e) {
      await rpc(`public.reject_change_order($1, 'test')`, [id]);
      throw e;
    }
  };

  // Each returns false when there was nothing to do.
  const operations: Record<string, (p: string) => Promise<unknown>> = {
    receipt: (p) => {
      const two = random() < 0.3 && projects.find((x) => x !== p);
      return rpc(
        `public.post_client_receipt($1, $2::jsonb, 'cash', $3, p_warning_reason => 'test')`,
        [
          randomUUID(),
          JSON.stringify(
            (two ? [p, two] : [p]).map((project_id) => ({
              project_id,
              amount: int(1, 400000),
            })),
          ),
          cash,
        ],
      );
    },
    cheque: (p) =>
      rpc(
        `public.post_client_receipt($1, $2::jsonb, 'cheque', p_reference => $3, p_cheque_bank => 'x', p_due_date => current_date, p_warning_reason => 'test')`,
        [
          randomUUID(),
          JSON.stringify([{ project_id: p, amount: int(1, 600000) }]),
          randomUUID(),
        ],
      ),
    clear: async () => {
      const d = pick(await documents(`d.cheque_state = 'pending'`));
      return (
        !!d &&
        rpc(`public.clear_cheque($1, $2, $3)`, [d.id, cash, randomUUID()])
      );
    },
    bounce: async () => {
      const d = pick(await documents(`d.cheque_state = 'pending'`));
      return (
        !!d && rpc(`public.bounce_cheque($1, 'test', $2)`, [d.id, randomUUID()])
      );
    },
    refund: (p) =>
      rpc(
        `public.post_client_refund($1, $2, $3, 'cash', $4, p_warning_reason => 'test')`,
        [randomUUID(), p, int(1, 200000), cash],
      ),
    bill: (p) =>
      rpc(
        `public.post_supplier_bill($1, $2, $3::jsonb, p_warning_reason => 'test')`,
        [randomUUID(), supplier, costLines(p)],
      ),
    expense: (p) =>
      rpc(
        `public.post_expense($1, $2::jsonb, 'cash', $3, p_warning_reason => 'test')`,
        [randomUUID(), costLines(p), cash],
      ),
    custody: (p) =>
      rpc(
        `public.settle_custody($1, $2, $3::jsonb, p_warning_reason => 'test')`,
        [randomUUID(), user, costLines(p)],
      ),
    acceptance: (p) =>
      rpc(`public.accept_contractor_work($1, $2, $3, $4, 'late')`, [
        randomUUID(),
        agreements[projects.indexOf(p)],
        int(1000, 120000),
        int(0, 999),
      ]),
    release: (p) =>
      rpc(`public.release_retention($1, $2, $3, $4, 'damage')`, [
        randomUUID(),
        agreements[projects.indexOf(p)],
        int(100, 5000),
        int(0, 99),
      ]),
    deliver: async (p) => {
      const lines = (await deliverables(p))
        .filter((d) => Number(d.left_milli) > 0 && random() < 0.7)
        .map((d) => {
          const left = Number(d.left_milli);
          return {
            deliverable_id: d.id,
            quantity: (random() < 0.35 ? left : int(1, left)) / 1000,
          };
        });
      return (
        lines.length > 0 &&
        rpc(`public.confirm_delivery($1, $2, $3::jsonb, 'test')`, [
          randomUUID(),
          p,
          JSON.stringify(lines),
        ])
      );
    },
    undeliver: async (p) => {
      const d = pick(
        await rows(
          `select id from public.project_deliveries where project_id = $1 and state = 'posted' order by delivery_number`,
          [p],
        ),
      );
      return (
        !!d &&
        rpc(`public.reverse_delivery($1, 'test', $2)`, [d.id, randomUUID()])
      );
    },
    reverse: async () => {
      const d = pick(await documents('true'));
      return (
        !!d &&
        rpc(`public.reverse_money_document($1, 'test', $2)`, [
          d.id,
          randomUUID(),
        ])
      );
    },
    add: (p) =>
      change(p, {
        kind: 'add',
        description: 'x',
        quantity: int(1, 4000) / 1000,
        unit_price: int(0, 90000),
        expected_cost: 0,
      }),
    adjust: async (p) => {
      const d = pick(await deliverables(p))!;
      const all = random() < 0.1; // take away everything that is left
      const untouched = d.left_milli === String(Number(d.quantity) * 1000);
      const quantity_delta =
        (all ? -Number(d.left_milli) : random() < 0.4 ? 0 : int(-1500, 1500)) /
        1000;
      const amount_delta =
        all && untouched ? -Number(d.net_value) : int(-60000, 60000);
      return (
        (quantity_delta !== 0 || amount_delta !== 0) &&
        change(p, {
          kind: 'adjust',
          deliverable_id: d.id,
          quantity_delta,
          amount_delta,
        })
      );
    },
    cancel: async (p) => {
      const [x] = await rows(
        `select lifecycle, (select count(*) from public.projects where id = any ($2) and lifecycle = 'active') as active
         from public.projects where id = $1`,
        [p, projects],
      );
      return (
        x!.lifecycle === 'active' &&
        Number(x!.active) > 2 &&
        rpc(`public.set_project_lifecycle($1, 'cancelled', 'test')`, [p])
      );
    },
    keep: async () => {
      const x = pick(
        await rows(
          `select id from public.projects where id = any ($1) and lifecycle = 'cancelled' order by project_number`,
          [projects],
        ),
      );
      return (
        !!x &&
        rpc(`public.keep_project_deposit($1, $2, 'test')`, [randomUUID(), x.id])
      );
    },
  };
  // prettier-ignore
  const deck = ['receipt', 'receipt', 'cheque', 'cheque', 'clear', 'bounce', 'refund', 'bill', 'bill', 'expense', 'custody', 'acceptance',
    'release', 'deliver', 'deliver', 'deliver', 'deliver', 'undeliver', 'undeliver', 'reverse', 'reverse', 'reverse', 'add', 'adjust', 'adjust', 'keep'];

  const check = async (after: string) => {
    const facts = await rows(
      `select p.id, p.lifecycle,
         (select sum(l.amount) from public.money_document_lines l join public.money_documents d on d.id = l.document_id
           where l.project_id = p.id and d.state = 'posted' and l.kind = 'receipt') as received,
         (select sum(l.amount) from public.money_document_lines l join public.money_documents d on d.id = l.document_id
           where l.project_id = p.id and d.state = 'posted' and d.cheque_state = 'pending') as pending,
         (select sum(l.amount) from public.money_document_lines l join public.money_documents d on d.id = l.document_id
           where l.project_id = p.id and d.state = 'posted' and d.doc_type = 'client_refund') as refunded,
         (select sum(l.amount) from public.money_document_lines l join public.money_documents d on d.id = l.document_id
           where l.project_id = p.id and d.state = 'posted' and d.doc_type = 'deposit_kept') as kept,
         (select sum(l.amount) from public.money_document_lines l join public.money_documents d on d.id = l.document_id
           where l.project_id = p.id and d.state = 'posted' and l.kind = 'project_cost') as bought,
         (select sum(case d.doc_type when 'contractor_acceptance' then d.amount - d.deduction_amount else -d.deduction_amount end)
           from public.money_documents d join public.contractor_agreements a on a.id = d.agreement_id
           where a.project_id = p.id and d.state = 'posted') as contracted,
         (select jsonb_agg(jsonb_build_array(x.net_value::text, (x.quantity * 1000)::bigint::text, (x.delivered_quantity * 1000)::bigint::text,
             (select (coalesce(sum(l.quantity), 0) * 1000)::bigint::text from public.project_delivery_lines l
              join public.project_deliveries v on v.id = l.delivery_id where l.deliverable_id = x.id and v.state = 'posted')))
           from public.project_deliverables x where x.project_id = p.id) as items,
         (select total from public.project_contracts where project_id = p.id)
           + (select coalesce(sum(amount_delta), 0) from public.change_orders where project_id = p.id and state = 'approved') as value,
         (select jsonb_object_agg(account_code, net::text) from (select account_code, sum(debit - credit) as net
           from public.journal_lines where project_id = p.id group by 1) z) as ledger,
         (select to_jsonb(a) from public.project_accounting a where a.project_id = p.id) as view
       from public.projects p where p.id = any ($1) order by p.project_number`,
      [projects],
    );
    for (const f of facts) {
      const n = (k: string) => BigInt(f[k] ?? 0);
      const ledger = (f.ledger ?? {}) as unknown as Record<string, string>;
      const net = (code: string) => BigInt(ledger[code] ?? 0);
      const view = f.view as unknown as Record<string, number>;
      const items = (f.items as unknown as string[][]).map((i) =>
        i.map(BigInt),
      ) as [bigint, bigint, bigint, bigint][];

      const value = items.reduce((t, [net_value]) => t + net_value, 0n);
      const revenue = items.reduce(
        (t, [v, quantity, delivered]) =>
          t + (quantity === 0n ? 0n : ratio(v, delivered, quantity)),
        0n,
      );
      const full = items.every(
        ([, quantity, delivered]) => quantity === delivered,
      );
      const cost = n('bought') + n('contracted');
      const costOfSales =
        f.lifecycle === 'cancelled'
          ? cost
          : value > 0n
            ? ratio(cost, revenue, value)
            : full
              ? cost
              : 0n;
      const balance = n('received') - n('refunded') - n('kept') - revenue;
      expect(
        {
          value,
          delivered: items.map((i) => i[2]),
          revenue: -net('4000'),
          cost: net('1150') + net('5000'),
          costOfSales: net('5000'),
          wip: net('1150'),
          deposit: -net('2100'),
          receivable: net('1100'),
          kept: -net('4100'),
          viewReceived: BigInt(view.received!),
          viewWip: BigInt(view.work_in_progress!),
          viewSources: BigInt(
            view.cost_suppliers! +
              view.cost_contractors! +
              view.cost_custody! +
              view.cost_direct!,
          ),
        },
        `SEED=${SEED}, project ${projects.indexOf(f.id!)}, after ${after}`,
      ).toEqual({
        value: n('value'),
        delivered: items.map((i) => i[3]),
        revenue,
        cost,
        costOfSales,
        wip: cost - costOfSales,
        deposit: balance > 0n ? balance : 0n,
        receivable: balance < 0n ? -balance : 0n,
        kept: n('kept'),
        viewReceived: n('received') - n('refunded') - n('pending'),
        viewWip: cost - costOfSales,
        viewSources: cost,
      });
      if (full)
        expect(net('1150'), `SEED=${SEED}, WIP at full delivery`).toBe(0n);
    }
  };

  const done: Record<string, number> = {};
  const refused: Record<string, number> = {};
  for (let i = 1; i <= STEPS; i++) {
    const name = random() < 0.01 ? 'cancel' : pick(deck)!;
    const project = pick(projects)!;
    let result = 'nothing to do';
    try {
      if ((await operations[name]!(project)) !== false) {
        result = 'ok';
        done[name] = (done[name] ?? 0) + 1;
      }
    } catch (e) {
      result = hint(e);
      if (!REFUSALS.has(result))
        throw new Error(
          `SEED=${SEED}, step ${i}, ${name}: ${(e as Error).message}`,
          { cause: e },
        );
      refused[result] = (refused[result] ?? 0) + 1;
    }
    await check(`step ${i}, ${name}: ${result}`);
  }

  const [ledger] = await rows(
    `select (select count(*)::int from (select 1 from public.journal_lines group by entry_id having sum(debit) <> sum(credit)) x) as unbalanced,
            (select sum(debit - credit)::int from public.journal_lines) as total, $1::text as u`,
    [user],
  );
  expect(ledger).toEqual({ unbalanced: 0, total: 0, u: user });
  console.log(
    `done ${JSON.stringify(done)} refused ${JSON.stringify(refused)}`,
  );
  const total = Object.values(done).reduce((t, n) => t + n, 0);
  expect(total, `SEED=${SEED}: most steps must really happen`).toBeGreaterThan(
    STEPS / 3,
  );
}, 180_000);
