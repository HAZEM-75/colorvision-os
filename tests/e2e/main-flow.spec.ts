// LOCAL ONLY: creates throwaway users and clients in the local Supabase database. Refuses any other host.
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { expect, test, type Page } from '@playwright/test';
import { usernameToEmail } from '../../src/lib/username-email';

async function makeUser(mustChange: boolean) {
  const status = JSON.parse(
    execSync('npx supabase status -o json', { encoding: 'utf8' }),
  );
  if (!String(status.API_URL).includes('127.0.0.1'))
    throw new Error('local only');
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
  const db = new pg.Client({ connectionString: status.DB_URL });
  await db.connect();
  await db.query(
    `insert into public.profiles (id, username, display_name_ar, must_change_password) values ($1, $2, 'مستخدم اختبار', $3)`,
    [data.user.id, username, mustChange],
  );
  await db.end();
  return { username, password };
}

async function login(page: Page, u: { username: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('اسم المستخدم').fill(u.username);
  await page.getByLabel('كلمة المرور').fill(u.password);
  await page.getByRole('button', { name: 'دخول' }).click();
}

test('login, client, quotation, send, accept, convert to project', async ({
  page,
}) => {
  const user = await makeUser(false);
  const clientName = `عميل اختبار ${Date.now()}`;
  await login(page, user);
  await expect(page.getByText('أهلاً')).toBeVisible();

  // client
  await page.goto('/clients/new');
  await page.getByLabel('اسم العميل / الشركة').fill(clientName);
  await page.getByRole('button', { name: 'حفظ' }).click();
  await expect(page.getByRole('heading', { name: clientName })).toBeVisible();

  // quotation header
  await page.getByRole('button', { name: 'عرض سعر جديد' }).click();
  await page.getByLabel('القسم').selectOption({ index: 1 });
  await page.getByLabel('عنوان العرض').fill('لوحة واجهة');
  await page.getByRole('button', { name: 'إنشاء العرض' }).click();
  await expect(page.getByText('إضافة بند')).toBeVisible();

  // one unit line: 2 x 500.00
  await page.getByRole('button', { name: '+ إضافة بند' }).click();
  await page.getByLabel('الوصف').fill('طباعة بنر');
  await page.getByLabel('الكمية').fill('2');
  await page.getByLabel('سعر الوحدة').fill('500');
  await page.getByLabel('التكلفة المتوقعة للبند كله').fill('0');
  await page.getByRole('button', { name: 'احفظ' }).click();
  await expect(page.getByText('اتحفظ العرض')).toBeVisible();

  // send (frozen)
  await page.getByRole('button', { name: 'إرسال للعميل' }).click();
  // a division minimum-charge rule may warn: then a written reason is required
  const reason = page.getByLabel('سبب الإرسال رغم التنبيهات');
  if (await reason.isVisible()) await reason.fill('اختبار آلي');
  await page.getByRole('button', { name: 'تأكيد الإرسال' }).click();
  await expect(page.getByRole('button', { name: 'العميل وافق' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'إرسال للعميل' })).toHaveCount(
    0,
  );
  await expect(page.getByLabel('الوصف')).toHaveCount(0); // no editor on a frozen version

  // accept with approval record
  await page.getByRole('button', { name: 'العميل وافق' }).click();
  await page.getByLabel('اسم اللي وافق').fill('أحمد');
  await page.getByRole('button', { name: 'تسجيل القبول' }).click();
  await expect(page.getByText('موافقة العميل').first()).toBeVisible();

  // convert
  await page.getByRole('button', { name: 'تحويل إلى مشروع' }).click();
  await page.getByRole('button', { name: 'تحويل', exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { name: 'لوحة واجهة' })).toBeVisible();
  await page.getByRole('tab', { name: 'العقد' }).click();
  await expect(page.getByText('عقد مجمّد')).toBeVisible();
  await expect(page.getByText('طباعة بنر').first()).toBeVisible();
  const current = page
    .locator('dt', { hasText: 'القيمة الحالية' })
    .locator('..');
  await expect(current).toContainText(/1[,٬]?000/);
  await expect(
    page.locator('dt', { hasText: 'القيمة الأصلية' }).locator('..'),
  ).toContainText(/1[,٬]?000/);
});

test('user who must change the password cannot reach business pages', async ({
  page,
}) => {
  const user = await makeUser(true);
  await login(page, user);
  await expect(page).toHaveURL(/\/change-password$/);
  await expect(
    page.getByRole('heading', { name: 'تغيير كلمة المرور' }),
  ).toBeVisible();
  await page.goto('/clients');
  await expect(page).toHaveURL(/\/change-password$/);
  await expect(page.getByRole('link', { name: 'المشاريع' })).toHaveCount(0);
});
