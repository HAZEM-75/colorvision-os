# QUESTIONS: decisions taken for the owner overnight

| Date | Area | Question | Option chosen | How to change |
|---|---|---|---|---|
| 2026-12-25 | packages | exceljs 4.4.0 reports npm audit findings in its dependencies | kept: Excel runs in a browser Web Worker on the owner's own data, SPEC 10 names ExcelJS | replace by another writer later |
| 2026-12-22 | reports | From which date does a client debt age? | from the delivery date, payments settle the oldest delivery of the same project first. Suppliers and contractors: from the bill or acceptance date, not the due date | view `open_items`, column `item_date` |
| 2026-12-22 | dashboard | What do the date filters change? | earned and collected: inside the range. Available: the balance at the end of the last day. Counts of projects and work are always as of now | `dashboard_money`, `dashboard_operations` |
| 2026-12-22 | notifications | Who is told about a due cheque and a project ready for delivery? | cheque: everybody who can post and see money. Delivery: the coordinator, or without one everybody who can confirm deliveries | `private.generate_notifications` |
| 2026-12-22 | notifications | Does an unfinished item come back? | yes, one new notification per day until it is done, even when yesterday's is unread | same function |
| 2026-12-22 | menu | Which 5 pages come first on phones? | شغلي النهارده، المشاريع، تنفيذ، طباعة، التحصيل. عروض الأسعار takes the place of التحصيل for a user without finance.view. Search is always in the top bar | `PHONE_TOP` in `src/app/Shell.tsx` |
