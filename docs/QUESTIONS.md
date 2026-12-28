# QUESTIONS: decisions taken for the owner overnight

| Date | Area | Question | Option chosen | How to change |
|---|---|---|---|---|
| 2026-12-25 | packages | exceljs 4.4.0 reports npm audit findings in its dependencies | kept: Excel runs in a browser Web Worker on the owner's own data, SPEC 10 names ExcelJS | replace by another writer later |
| 2026-12-22 | reports | From which date does a client debt age? | from the delivery date, payments settle the oldest delivery of the same project first. Suppliers and contractors: from the bill or acceptance date, not the due date | view `open_items`, column `item_date` |
| 2026-12-22 | dashboard | What do the date filters change? | earned and collected: inside the range. Available: the balance at the end of the last day. Counts of projects and work are always as of now | `dashboard_money`, `dashboard_operations` |
| 2026-12-22 | notifications | Who is told about a due cheque and a project ready for delivery? | cheque: everybody who can post and see money. Delivery: the coordinator, or without one everybody who can confirm deliveries | `private.generate_notifications` |
| 2026-12-22 | notifications | Does an unfinished item come back? | yes, one new notification per day until it is done, even when yesterday's is unread | same function |
| 2026-12-22 | menu | Which 5 pages come first on phones? | شغلي النهارده، المشاريع، تنفيذ، طباعة، التحصيل. عروض الأسعار takes the place of التحصيل for a user without finance.view. Search is always in the top bar | `PHONE_TOP` in `src/app/Shell.tsx` |
| 2026-12-28 | inventory | Which capability gates stock work? | no new capability: `finance.post` or `inventory.adjust` may issue, return, waste and move stock; counts need `inventory.adjust` plus a reason; reading needs `finance.view`, `finance.post` or `inventory.adjust` | `private.require_stock_manager`, RLS on the stock tables |
| 2026-12-28 | inventory | What is the cost of an issue? | moving average at the moment of issue, rounded to the piaster; when the quantity reaches zero the whole remaining value goes out, so zero stock always has zero value | `private.stock_move` |
| 2026-12-28 | inventory | Cost of a return? | the cost of the issue it comes from, in proportion; the last return of an issue takes the remainder so the parts add up exactly. A return needs the issue; it cannot exceed it | `public.return_stock` |
| 2026-12-28 | inventory | Reverse a purchase or opening stock that was already issued from? | refused (`stock_already_used`): reverse the later issues first. Safe option, keeps the average honest | `private.reverse_stock_for` |
| 2026-12-28 | inventory | Stock by place? | not built: transfer changes where a material is kept (a zero-value movement), not how much is in each place | `public.transfer_stock` |
| 2026-12-28 | inventory | Reservations for projects? | not built (the spec lists none for this part): stock is only issued, never held | n/a |
| 2026-12-28 | inventory | Entry date of a movement in a closed month? | same rule as every document: the movement keeps its date, the ledger entry posts today and is tagged with the month it belongs to | `private.posting_date` |
| 2026-12-28 | inventory | Do supplier claims post to the ledger? | no: a claim only tracks rejected printing until a credit note arrives, which is a normal supplier document | `supplier_claims` |
| 2026-12-28 | inventory | A count that finds stock when none is on the books? | needs an explicit value (`unit_cost_required`), because there is no average to price it by | `public.adjust_stock` |
