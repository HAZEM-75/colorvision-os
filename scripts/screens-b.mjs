// LOCAL: logs in as the dev test user (scripts/dev-user.mjs) and visits every batch B screen at phone and desktop width.
// Reports horizontal page overflow, console errors and failed requests, and saves docs/handoff/screens/batch-b-*.png.
// Screens of one record are skipped when the local database has no such record.
// Usage: node scripts/screens-b.mjs <baseUrl>   e.g. http://localhost:5173
import { execSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import pg from 'pg';

const base = process.argv[2] ?? 'http://localhost:5173';
const status = JSON.parse(
  execSync('npx supabase status -o json', { encoding: 'utf8' }),
);
const db = new pg.Client({ connectionString: status.DB_URL });
await db.connect();
const one = async (q) => (await db.query(q)).rows[0]?.id;
const latest = (table) =>
  one(`select id from public.${table} order by created_at desc limit 1`);
const item = (kind) =>
  one(
    `select id from public.work_items where kind = '${kind}' order by created_at desc limit 1`,
  );
const id = {
  // A project with deliveries shows more than the newest one.
  project:
    (await one(
      'select project_id as id from public.project_deliveries order by created_at desc limit 1',
    )) ?? (await latest('projects')),
  client: await one(
    `select client_id as id from public.money_documents where client_id is not null order by created_at desc limit 1`,
  ),
  // The item with the most photos shows the whole QC panel.
  qc: await one(
    'select c.work_item_id as id from public.qc_photos p join public.qc_cycles c on c.id = p.cycle_id group by 1 order by count(*) desc limit 1',
  ),
  design: await item('design'),
  printing: await item('printing'),
  execution: await item('execution'),
  general: await item('general'),
  supplier: await latest('suppliers'),
  contractor: await latest('contractors'),
  partner: await latest('partners'),
  employee: await one(
    `select employee_id as id from public.money_documents where employee_id is not null order by created_at desc limit 1`,
  ),
};
await db.end();

const project = `/projects/${id.project}`;
// [name, path, project tab to open]
const routes = [
  ['home', '/'],
  ['project-work', project, 'أوامر الشغل'],
  ['project-delivery', project, 'التسليم'],
  ['project-accounts', project, 'الحسابات'],
  ['work-new', '/work-items/new'],
  ...['design', 'printing', 'execution', 'general'].flatMap((k) => [
    [`list-${k}`, `/work-items/${k}`],
    [`item-${k}`, `/work-items/${id[k]}`],
  ]),
  ['item-qc', `/work-items/${id.qc}`],
  ['collections', '/collections'],
  ['collections-cheques', '/collections', 'الشيكات'],
  ['client-statement', `/clients/${id.client}/statement`],
  ['documents', '/money/documents'],
  ['cash-accounts', '/cash-accounts'],
  ['suppliers', '/suppliers'],
  ['contractors', '/contractors'],
  ['agreements', '/contractor-agreements'],
  ['cheques-out', '/cheques-out'],
  ['custody', '/custody'],
  ['partners-money', '/partners-money'],
  ...['supplier', 'contractor', 'employee', 'partner'].map((k) => [
    `statement-${k}`,
    `/money/statement/${k}/${id[k]}`,
  ]),
];

const browser = await chromium.launch();
let bad = 0;
for (const [w, h, tag] of [
  [375, 812, 'phone'],
  [1440, 900, 'desktop'],
]) {
  const page = await (
    await browser.newContext({
      viewport: { width: w, height: h },
      locale: 'ar-EG',
    })
  ).newPage();
  let problems = [];
  page.on(
    'console',
    (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`),
  );
  page.on('pageerror', (e) => problems.push(`page: ${e.message}`));
  // 300 is PostgREST's answer to an ambiguous join: supabase-js reports it as an error, the browser does not.
  page.on(
    'response',
    (r) =>
      r.status() >= 300 &&
      r.status() !== 304 &&
      problems.push(`http ${r.status()}: ${r.url()}`),
  );
  await page.goto(`${base}/login`);
  await page.getByLabel(/اسم المستخدم/).fill('dev');
  await page.getByLabel(/كلمة المرور/).fill('Dev-Password-12345');
  await page.getByRole('button', { name: /دخول/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  for (const [name, path, tab] of routes) {
    if (path.includes('undefined')) {
      console.log(`${tag.padEnd(7)} ${name.padEnd(20)} SKIPPED, no record`);
      continue;
    }
    problems = [];
    await page.goto(base + path);
    await page.waitForLoadState('networkidle');
    if (tab) await page.getByRole('tab', { name: tab, exact: true }).click();
    await page.waitForTimeout(700);
    await page.waitForLoadState('networkidle');
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    if (over > 0) problems.push(`overflow ${over}px`);
    // The error screen or a page that never finished loading.
    if (await page.locator('main [role=alert]').count())
      problems.push(
        `alert: ${await page.locator('main [role=alert]').first().innerText()}`,
      );
    if (problems.length) bad++;
    console.log(
      `${tag.padEnd(7)} ${name.padEnd(20)} ${problems.length ? 'BAD' : 'ok'}`,
      ...problems.map((p) => `\n    ${p}`),
    );
    await page.screenshot({
      path: `docs/handoff/screens/batch-b-${name}-${tag}.png`,
      fullPage: false,
    });
  }
}
await browser.close();
console.log(bad === 0 ? 'NO problems' : `${bad} screen(s) with problems`);
process.exitCode = bad ? 1 : 0;
