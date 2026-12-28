# تشغيل النظام أونلاين

كل خطوة حاجة واحدة صغيرة. امشي بالترتيب، وماتعدّيش خطوة فشلت. **الخطوات دي لسه ما اتجربتش أونلاين** (شوف `VERIFY_LATER.md`).

الأوامر تتكتب في Terminal جوه فولدر المشروع. كلمات السر والمفاتيح عمرها ما تتبعت في شات ولا تتحط في git. الملفات اللي اسمها بيبدأ بـ `.env` متجاهلة من git.

## أ. مشروع Supabase

1. افتح supabase.com واعمل مشروع جديد اسمه `colorvision-os`، والمنطقة أوروبا.
2. اختار كلمة سر قوية لقاعدة البيانات واحفظها في مدير كلمات السر.
3. من **Project Settings > General** انسخ **Reference ID**. هنسميه `REF`.
4. من **Authentication > Sign In / Providers** اقفل **Allow new users to sign up**.
5. شغّل `npx supabase login` ووافق من المتصفح.
6. شغّل `npx supabase link --project-ref REF`.
7. شغّل `npx supabase db push --dry-run` واتأكد إن القائمة هي ملفات `supabase/migrations`.
8. شغّل `npx supabase db push`.

> لو بترجّع نسخة احتياطية على المشروع ده، قف هنا وروح لقسم **و**. ماتعملش حساب قبل الاسترجاع.

## ب. نشر التطبيق على Cloudflare

9. اعمل ملف `.env.production.local` فيه سطرين: `VITE_SUPABASE_URL=https://REF.supabase.co` و `VITE_SUPABASE_ANON_KEY=` وبعدها مفتاح **anon** من **Project Settings > API Keys**. المفتاح ده عام. **مفتاح service_role ممنوع هنا.**
10. افتح `public/_headers` وغيّر `PROJECT_REF` لـ `REF` في سطر `Content-Security-Policy` (3 مرات). من غيرها التطبيق هيفتح ومش هيتصل بالبيانات.
11. شغّل `npm ci`.
12. شغّل `npm run build`.
13. شغّل `npx vitest run tests/unit/bundle.test.ts` (بيدوّر على مفاتيح سرية جوه الملفات).
14. شغّل `npx wrangler login` ووافق من المتصفح.
15. شغّل `npx wrangler deploy` وانسخ العنوان اللي هيطلع، زي `https://colorvision-os.NAME.workers.dev`.

## ج. دوال السيرفر

16. شغّل `npx supabase secrets set APP_ORIGIN=العنوان` بالعنوان من خطوة 15، من غير `/` في الآخر. لو عندك عنوانين افصل بينهم بفاصلة. من غير القيمة دي الدوال بترفض أي متصفح.
17. شغّل `npx supabase functions deploy`. باقي المفاتيح Supabase بيحطها لوحده.

## د. أول حساب

`npm` عنده سكريبت لأول حساب بس للجهاز المحلي، فأونلاين بنعمله بالإيد:

18. اختار اسم مستخدم بحروف إنجليزي صغيرة وأرقام بس، زي `ahmed`.
19. من **Authentication > Users > Add user** اكتب الإيميل `ahmed@users.invalid` وكلمة سر مؤقتة (10 حروف أو أكتر)، وعلّم **Auto Confirm User**.
20. انسخ **User UID** بتاعه.
21. من **SQL Editor** شغّل:
    `insert into public.profiles (id, username, display_name_ar, must_change_password) values ('UID', 'ahmed', 'أحمد', true);`
22. افتح التطبيق، ادخل بالاسم `ahmed`، وغيّر كلمة السر.
23. اعمل باقي الحسابات من صفحة **المستخدمين**.
24. جرّب ترفع لوجو الشركة من **الإعدادات > بيانات الشركة**. لو اترفع، يبقى الملفات شغالة.

## هـ. أول نسخة احتياطية

محتاجة **Docker Desktop** شغال و Node 24. أول مرة هتنزّل حوالي 3 جيجا.

25. اختار جملة سر للنسخ (16 حرف أو أكتر) واحفظها في مكانين برّه الكمبيوتر ده. **لو ضاعت، كل النسخ مالهاش لازمة.**
26. من زرار **Connect** في Supabase انسخ رابط **Session pooler** (بورت 5432). لو كلمة السر فيها رموز زي `@` أو `#` لازم تتكتب مشفّرة (`%40` و `%23`).
27. اعمل ملف `.env.backup`:
    ```
    BACKUP_SUPABASE_URL=https://REF.supabase.co
    BACKUP_EXPECTED_HOST=REF.supabase.co
    BACKUP_DB_URL=postgresql://postgres.REF:PASSWORD@HOST.pooler.supabase.com:5432/postgres
    BACKUP_SERVICE_ROLE_KEY=
    BACKUP_PASSPHRASE=
    ```
28. حط قيمة `BACKUP_SERVICE_ROLE_KEY` من **Project Settings > API Keys**. المفتاح ده بيفتح كل حاجة، فالملف يفضل على جهازك بس.
29. شغّل `npm run backup`. الملف بيتحط في فولدر `backups`.
30. شغّل `npm run restore -- backups/اسم-الملف.cvbackup --check` بعد ما تحط `BACKUP_PASSPHRASE` في ملف `.env.restore`. ده بيفتح النسخة ويتأكد منها بس، ومش بيلمس أي مشروع.
31. افتح **الإعدادات > النسخ الاحتياطي** واتأكد إن الوقت ظهر.

النسخة فيها: كل البيانات، الحسابات بكلمات سرها المشفّرة، وكل الملفات المؤكدة. **مش فيها:** إعدادات مشروع Supabase، وقيمة `APP_ORIGIN`، والصور اللي رفعها ماكملش.

## و. تجربة الاسترجاع

اعملها مرة قبل ما تعتمد على النظام، وبعدها كل كام شهر. **على مشروع جديد فاضي، مش على المشروع الأساسي.**

32. اعمل مشروع Supabase تاني اسمه `colorvision-restore-test`، ونفّذ عليه الخطوات من 3 لـ 8. ماتعملش فيه حسابات.
33. كمّل ملف `.env.restore` ببيانات المشروع **التجريبي**: `RESTORE_SUPABASE_URL` و `RESTORE_EXPECTED_HOST` و `RESTORE_DB_URL` و `RESTORE_SERVICE_ROLE_KEY` و `BACKUP_PASSPHRASE`.
34. شغّل `npm run restore -- backups/اسم-الملف.cvbackup`. لو المشروع مش فاضي أو نسخة الـ migrations مختلفة، هيرفض. لو فشل في النص، صلّح السبب وشغّله تاني.
35. قارن المشروعين: عدد العملاء، رصيد كل خزنة، وافتح صورة أو اتنين.
36. ارجع للمشروع الأساسي بـ `npx supabase link --project-ref REF`.
37. امسح المشروع التجريبي من موقع Supabase، وامسح ملف `.env.restore`.

## ز. نسخة كل يوم

38. اتأكد إن المشروع على GitHub **Private**.
39. من **Settings > Secrets and variables > Actions** ضيف 5 أسرار بنفس أسماء ملف `.env.backup`: `BACKUP_SUPABASE_URL`، `BACKUP_EXPECTED_HOST`، `BACKUP_DB_URL`، `BACKUP_SERVICE_ROLE_KEY`، `BACKUP_PASSPHRASE`.
40. في `.github/workflows/backup.yml` امسح سطر `if: false` اللي تحت `backup:`.
41. ارفع التعديل، ومن تبويب **Actions** شغّل **Daily backup** بإيدك مرة واستنى العلامة الخضرا.
42. شيل علامة `#` من قدام `schedule` و `cron` في نفس الملف وارفعه.
43. تاني يوم اتأكد إن الوقت اتغيّر في **الإعدادات > النسخ الاحتياطي**.

النسخ على GitHub بتتمسح بعد 30 يوم، فانقلها للمكتب:

44. وصّل هارد المكتب واعمل عليه فولدر، زي `E:\ColorvisionBackups`.
45. نزّل النسخة من صفحة **Actions** وفكّها في فولدر `backups`.
46. شغّل `powershell -ExecutionPolicy Bypass -File scripts\copy-backups-to-office.ps1 -Destination E:\ColorvisionBackups`. بينقل الجديد بس، ويتأكد من كل ملف، ومش بيمسح حاجة. النتيجة في `copy-log.txt` على الهارد.

## ح. كل فترة

- **رفع نسخة جديدة من التطبيق:** نسخة احتياطية، بعدها خطوة 8، بعدها 17، بعدها 12 و 15.
- **تنضيف الصور اللي رفعها ماكملش:** `npm run cleanup:uploads` يوريك القائمة بس، و `npm run cleanup:uploads -- --apply` ينضّف. الصور المؤكدة مش بتتلمس.
