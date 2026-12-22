// LOCAL ONLY: creates throwaway users, clients and money rows in the local Supabase database. Refuses any other host.
// Needs the Edge Function `files`: the local stack, or `npx supabase functions serve`.
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { expect, test, type Page } from '@playwright/test';
import { usernameToEmail } from '../../src/lib/username-email';

const run = `${Date.now()}`;
const status = JSON.parse(
  execSync('npx supabase status -o json', { encoding: 'utf8' }),
);
if (!String(status.API_URL).includes('127.0.0.1'))
  throw new Error('local only');

async function withDb<T>(fn: (db: pg.Client) => Promise<T>) {
  const db = new pg.Client({ connectionString: status.DB_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

async function makeUser(displayName: string) {
  const username = `e2e-${Date.now()}-${randomBytes(2).toString('hex')}`;
  const password = `Pw-${randomBytes(9).toString('hex')}`;
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const { data, error } = await admin.auth.admin.createUser({
    email: usernameToEmail(username),
    password,
    email_confirm: true,
  });
  if (error) throw error;
  await withDb((db) =>
    db.query(
      `insert into public.profiles (id, username, display_name_ar, must_change_password) values ($1, $2, $3, false)`,
      [data.user.id, username, displayName],
    ),
  );
  return { username, password, displayName };
}

async function login(page: Page, u: { username: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('اسم المستخدم').fill(u.username);
  await page.getByLabel('كلمة المرور').fill(u.password);
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(
    page.getByRole('heading', { name: 'شغلي النهارده' }),
  ).toBeVisible();
}

/** A real PNG drawn in the browser. Another `i` gives other pixels, so another hash. */
async function photo(page: Page, i: number) {
  const b64 = await page.evaluate(
    ([n, seed]) => {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 240;
      const g = c.getContext('2d')!;
      g.fillStyle = `hsl(${n! * 60} 80% 50%)`;
      g.fillRect(0, 0, 320, 240);
      g.fillStyle = '#fff';
      g.font = '28px sans-serif';
      g.fillText(`${n} ${seed}`, 10, 120);
      return c.toDataURL('image/png').split(',')[1]!;
    },
    [i, Number(run)] as const,
  );
  return {
    name: `photo-${i}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(b64, 'base64'),
  };
}

test('execution work, 5 photos, review by B, delivery, receipt, settled', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const a = await makeUser(`منفّذ ${run}`);
  const b = await makeUser(`مراجع ${run}`);
  const cash = `خزنة اختبار ${run}`;
  await withDb((db) =>
    db.query('insert into public.cash_accounts (name) values ($1)', [cash]),
  );
  const clientName = `عميل تسليم ${run}`;
  await login(page, a);

  // client, quotation 2 x 500.00, send, accept, convert
  await page.goto('/clients/new');
  await page.getByLabel('اسم العميل / الشركة').fill(clientName);
  await page.getByRole('button', { name: 'حفظ' }).click();
  await page.getByRole('button', { name: 'عرض سعر جديد' }).click();
  await page.getByLabel('القسم').selectOption({ index: 1 });
  await page.getByLabel('عنوان العرض').fill('تركيب لوحة');
  await page.getByRole('button', { name: 'إنشاء العرض' }).click();
  await page.getByRole('button', { name: '+ إضافة بند' }).click();
  await page.getByLabel('الوصف').fill('تركيب يافطة');
  await page.getByLabel('الكمية').fill('2');
  await page.getByLabel('سعر الوحدة').fill('500');
  await page.getByLabel('التكلفة المتوقعة للبند كله').fill('0');
  await page.getByRole('button', { name: 'احفظ' }).click();
  await expect(page.getByText('اتحفظ العرض')).toBeVisible();
  await page.getByRole('button', { name: 'إرسال للعميل' }).click();
  await page.getByLabel('سبب الإرسال رغم التنبيهات').fill('اختبار آلي'); // expected cost 0 always warns
  await page.getByRole('button', { name: 'تأكيد الإرسال' }).click();
  await page.getByRole('button', { name: 'العميل وافق' }).click();
  await page.getByLabel('اسم اللي وافق').fill('أحمد');
  await page.getByRole('button', { name: 'تسجيل القبول' }).click();
  await page.getByRole('button', { name: 'تحويل إلى مشروع' }).click();
  await page.getByRole('button', { name: 'تحويل', exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
  const projectUrl = page.url();

  // execution work item on the deliverable: A does it, B reviews it
  await page.getByRole('tab', { name: 'أوامر الشغل' }).click();
  await page.getByRole('button', { name: 'أمر شغل جديد' }).click();
  await page.getByLabel('النوع').selectOption('execution');
  await page.getByLabel('العنوان').fill('تركيب في الموقع');
  await page.getByLabel('بند العقد').selectOption({ index: 1 });
  await page
    .getByLabel('المسؤول', { exact: true })
    .selectOption({ label: a.displayName });
  await page
    .getByLabel('المراجع', { exact: true })
    .selectOption({ label: b.displayName });
  await page.getByRole('button', { name: 'إنشاء أمر الشغل' }).click();
  await expect(
    page.getByRole('heading', { name: 'تركيب في الموقع' }),
  ).toBeVisible();
  const itemUrl = page.url();
  await expect(page.getByText('الكمية: 2')).toBeVisible();

  // ready, pre-flight without artwork, in progress
  await page.getByRole('button', { name: 'نقل إلى «جاهز»' }).click();
  for (const f of ['المقاسات', 'الخامة', 'التشطيب', 'الوجوه', 'الألوان'])
    await page.getByLabel(f, { exact: true }).fill('لا يوجد');
  await page.getByLabel('التصميم المعتمد').selectOption('none');
  await page.getByLabel('سبب عدم الحاجة لتصميم').fill('تركيب بس');
  await page.getByRole('button', { name: 'حفظ المواصفات' }).click();
  await expect(page.getByText('اتحفظت المواصفات')).toBeVisible();
  await page.getByRole('button', { name: 'تأكيد المواصفات' }).click();
  await expect(page.getByText('لسه متأكدش')).toHaveCount(0);
  await page.getByRole('button', { name: 'نقل إلى «شغال»' }).click();

  // 4 photos are not enough: the screen blocks it, and so does the database
  const qc = page.getByRole('region', { name: 'مراجعة الجودة' });
  const input = qc.locator('input[type=file]');
  await input.setInputFiles(
    await Promise.all([1, 2, 3, 4].map((i) => photo(page, i))),
  );
  await expect(qc.getByText('تم الرفع', { exact: true })).toHaveCount(4, {
    timeout: 30_000,
  });
  await expect(qc.getByText('جاري الرفع')).toHaveCount(0);
  const submit = qc.getByRole('button', { name: 'ابعت للمراجعة' });
  await expect(submit).toBeDisabled();
  await expect(qc.getByText('(4 من 5)')).toBeVisible();
  const asA = createClient(status.API_URL, status.ANON_KEY, {
    auth: { persistSession: false },
  });
  await asA.auth.signInWithPassword({
    email: usernameToEmail(a.username),
    password: a.password,
  });
  const refused = await asA.rpc('submit_for_review', {
    p_work_item_id: itemUrl.split('/').pop(),
  });
  expect(refused.error?.message).toMatch(/not_enough_photos.*4 of 5/);

  // the 5th photo, then submit
  await input.setInputFiles(await photo(page, 5));
  await expect(submit).toBeEnabled({ timeout: 30_000 });
  await submit.click();
  await expect(qc.getByText('مستنية المراجعة')).toBeVisible();
  await expect(page.getByText('منتظر المراجعة')).toBeVisible();

  // B finds it on the home page and approves
  const ctxB = await browser.newContext({ locale: 'ar-EG' });
  const pageB = await ctxB.newPage();
  await login(pageB, b);
  await pageB.getByRole('link', { name: /تركيب في الموقع/ }).click();
  const qcB = pageB.getByRole('region', { name: 'مراجعة الجودة' });
  await expect(qcB.getByRole('img')).toHaveCount(5);
  await qcB.getByRole('button', { name: 'اعتماد', exact: true }).click();
  await expect(pageB.getByText('معتمد', { exact: true })).toBeVisible();
  await ctxB.close();

  // A delivers the full quantity
  await page.goto(projectUrl);
  await expect(page.getByText('الإنتاج: جاهز للتسليم')).toBeVisible();
  await page.getByRole('tab', { name: 'التسليم' }).click();
  await page.getByLabel(/تركيب يافطة/).fill('2');
  await page.getByLabel('المستلم').fill('أحمد');
  await page.getByRole('button', { name: 'تأكيد التسليم' }).click();
  await expect(page.getByText('كل البنود اتسلمت.')).toBeVisible();
  await expect(page.getByText('الإنتاج: اتسلّم', { exact: true })).toBeVisible();
  await expect(page.getByText('المالية: لسه ما اتدفعش')).toBeVisible();

  // receipt for the full contract value
  await page.goto('/collections');
  await page.getByRole('button', { name: 'إيصال جديد' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('العميل').selectOption({ label: clientName });
  await dlg.getByLabel('الخزنة / الحساب').selectOption({ label: cash });
  await dlg.getByLabel('إجمالي المبلغ').fill('1000');
  await expect(dlg.getByText('تركيب لوحة')).toBeVisible();
  await dlg.getByRole('button', { name: 'تسجيل' }).click();
  await expect(page.getByText('تم تسجيل الإيصال')).toBeVisible();
  await expect(page.getByRole('row', { name: clientName })).toContainText(
    /1[,٬]?000/,
  );

  // the project shows received = contract, nothing outstanding, settled
  await page.goto(projectUrl);
  await expect(page.getByText('المالية: متسوّى')).toBeVisible();
  await page.getByRole('tab', { name: 'الحسابات' }).click();
  const figure = (label: string) =>
    page.locator('dt', { hasText: label }).locator('..').locator('dd');
  await expect(figure('قيمة العقد')).toContainText(/1[,٬]?000/);
  await expect(figure('المستلم فعلاً')).toHaveText(
    await figure('قيمة العقد').innerText(),
  );
  await expect(figure('المتبقي على العميل')).toContainText(
    /^\D*0([.٫]00)?\D*$/,
  );
});
