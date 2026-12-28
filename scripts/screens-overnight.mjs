// LOCAL: opens the screens added overnight at phone and desktop width as the dev test user (scripts/dev-user.mjs),
// reports horizontal page overflow, browser console errors and visible error texts, and saves screenshots.
// Usage: node scripts/screens-overnight.mjs <baseUrl>   (CHROMIUM_PATH picks another browser binary)
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:5410';
const routes = [
  ['opening-balances', '/opening-balances'],
  ['client-import', '/clients/import'],
  [
    'inventory',
    '/inventory',
    [
      'الخامات',
      'صرف ومرتجع وهالك',
      'جرد',
      'الحركات',
      'الأسعار',
      'مطالبات الموردين',
    ],
  ],
  ['profit', '/reports/profit'],
  [
    'profit-entries',
    '/reports/profit/entries?from=2026-01-01&to=2026-12-01&accounts=6000',
  ],
  ['closing', '/closing'],
  ['partners', '/partners'],
  ['assets', '/assets'],
  ['exports', '/exports'],
  ['periods', '/periods'],
];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--no-sandbox'],
});
let bad = 0;
for (const [w, h, tag] of [
  [375, 812, 'phone'],
  [1440, 900, 'desktop'],
]) {
  const page = await (
    await browser.newContext({
      viewport: { width: w, height: h },
      locale: 'ar-EG',
      deviceScaleFactor: 1,
    })
  ).newPage();
  const errors = [];
  page.on(
    'console',
    (m) => m.type() === 'error' && errors.push(m.text().slice(0, 140)),
  );
  page.on('pageerror', (e) =>
    errors.push(`pageerror ${e.message.slice(0, 140)}`),
  );
  await page.goto(`${base}/login`);
  await page.getByLabel(/اسم المستخدم/).fill('dev');
  await page.getByLabel(/كلمة المرور/).fill('Dev-Password-12345');
  await page.getByRole('button', { name: /دخول/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  const report = async (name, extra = '') => {
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    const failed = /حصل خطأ|تعذر|مش قادر|خطأ في/.test(text);
    if (over > 0 || failed) bad++;
    console.log(
      `${tag.padEnd(7)} ${(name + extra).padEnd(30)} overflow=${over}px ${failed ? 'ERROR-TEXT ' : ''}"${text.slice(0, 70)}"`,
    );
    await page.screenshot({
      path: `docs/handoff/screens/overnight-${name}${extra ? '-' + extra.trim().replace(/\W+/g, '_') : ''}-${tag}.png`,
    });
  };
  for (const [name, path, tabs] of routes) {
    await page.goto(base + path);
    await report(name);
    for (const t of tabs ?? []) {
      await page.getByRole('tab', { name: t, exact: true }).click();
      await report(name, ` ${tabs.indexOf(t) + 1}`);
    }
  }
  if (errors.length)
    console.log(`${tag} console errors:`, [...new Set(errors)].join(' | '));
  bad += errors.length ? 1 : 0;
}
await browser.close();
console.log(
  bad === 0
    ? 'NO overflow, no error text, no console errors'
    : `${bad} problem(s)`,
);
