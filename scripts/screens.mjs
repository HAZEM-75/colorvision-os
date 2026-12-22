// LOCAL: logs in as the dev test user (scripts/dev-user.mjs), visits the main screens at phone and desktop width,
// reports horizontal page overflow and saves screenshots to docs/handoff/screens/batch-a-*.png.
// Usage: node scripts/screens.mjs <baseUrl>   e.g. http://localhost:5410
import { execSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import pg from 'pg';

const base = process.argv[2] ?? 'http://localhost:5410';
const status = JSON.parse(
  execSync('npx supabase status -o json', { encoding: 'utf8' }),
);
const db = new pg.Client({ connectionString: status.DB_URL });
await db.connect();
const one = async (q) => (await db.query(q)).rows[0]?.id;
const ids = {
  client: await one(
    'select id from public.clients order by created_at desc limit 1',
  ),
  quotation: await one(
    'select id from public.quotations order by created_at desc limit 1',
  ),
  project: await one(
    'select id from public.projects order by created_at desc limit 1',
  ),
  template: await one(
    'select id from public.job_templates order by created_at desc limit 1',
  ),
};
await db.end();

const routes = [
  ['home', '/'],
  ['clients', '/clients'],
  ['client', `/clients/${ids.client}`],
  ['quotations', '/quotations'],
  ['quotation', `/quotations/${ids.quotation}`],
  ['quotation-print', `/quotations/${ids.quotation}/print`],
  ['projects', '/projects'],
  ['project', `/projects/${ids.project}`],
  ['templates', '/settings/job-templates'],
  ['division-rules', '/settings/division-rules'],
  ['users', '/users'],
  ['settings', '/settings'],
  ['search', '/search?q=%D8%A7%D8%AD%D9%85%D8%AF'],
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
  await page.goto(`${base}/login`);
  await page.getByLabel(/اسم المستخدم/).fill('dev');
  await page.getByLabel(/كلمة المرور/).fill('Dev-Password-12345');
  await page.getByRole('button', { name: /دخول/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  for (const [name, path] of routes) {
    if (path.includes('undefined') || path.includes('null')) continue;
    await page.goto(base + path);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(400);
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    const text = (await page.locator('body').innerText())
      .slice(0, 80)
      .replace(/\s+/g, ' ');
    if (over > 0) bad++;
    console.log(
      `${tag.padEnd(7)} ${name.padEnd(16)} overflow=${over}px  "${text}"`,
    );
    await page.screenshot({
      path: `docs/handoff/screens/batch-a-${name}-${tag}.png`,
      fullPage: false,
    });
  }
}
await browser.close();
console.log(
  bad === 0
    ? 'NO horizontal page scroll anywhere'
    : `${bad} page(s) overflow horizontally`,
);
