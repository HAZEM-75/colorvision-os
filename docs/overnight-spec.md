# Overnight run: the owner's instructions (verbatim, English)

Rules for tonight: never wait for the owner. If unclear, choose the safest option that is easy to change, log it in docs/QUESTIONS.md, continue. If a part is truly blocked, skip it, log why, go on. New migrations only. Never edit or weaken an existing rule or test. Tests tonight: only database tests for money, quality approval, stock and permissions, run as targeted files. No browser tests, screenshots or full `npm run check`. After every part: typecheck, build, a clean db:reset, the targeted tests, then commit. Everything local: no deployment, no push, no online accounts. Never describe something as tested if it wasn't.

## PART 1: FIXES FROM THE REVIEW (reproduce by calling the public functions; write the failing test first)
1. A deliverable with no work item can be delivered. Every deliverable needs quality approval by default. A user may mark one "لا يحتاج مراجعة" with a written reason, audited and visible on the delivery screen.
2. A cancelled work item never counts as approval and never lifts the block.
3. Refuse as reviewer anyone who, in the current cycle, was assignee or supervisor, uploaded a photo, or submitted it. Check at assignment, submission and decision.
4. When a change order raises a quantity, approved pieces stay deliverable and the extra pieces need their own approval.
5. Date reconciliation entries like the document that caused them, through private.posting_date, not always today.
6. Refuse reversing a supplier bill or contractor acceptance that was already paid. Say which payment to reverse first.
7. Refuse reversing a receipt whose deposit was kept as income, until that is reversed.
8. Clear Arabic message when adding a design version to a draft item. Show "غير مسجلة" when a project has no expected cost.
9. Collapse the menu groups, keep the active one open, 5 most used pages first on phones.
Everything else in batch B is accepted. Equipment threshold stays 0.

## PART 2: GO-LIVE DATA
- Opening balances with one go-live date: cash, client debts (one legacy project per client), suppliers, contractors, custody, partner current accounts and capital, fixed assets. The difference goes to 3900 and stays visible.
- Open projects: enter only the undelivered remainder as the contract, with deposit held and cost to date. Earlier deliveries never appear as new revenue.
- Preview, then post. Reversible with a reason until the first month is closed. No revenue or expense accounts.
- Client import from Excel or CSV with preview, duplicate detection and row errors.

## PART 3: INVENTORY (SPEC 4 and 5)
- Materials, one base unit each, explicit conversion factors, minimum level, location.
- Append-only movements: opening, purchase, issue, return, adjustment, waste, transfer. Reservation is not a movement.
- Purchases come from a supplier bill line or a paid expense line of a new kind "stock" (1200). Issue moves cost 1200 to 1150 and runs the project reconciliation. Return uses the cost of its original issue. Waste goes to the project, or to 5100 with a reason.
- Moving weighted average. When the quantity reaches zero, the value is exactly zero. Ledger 1200 always equals the total stock value. Test this with random sequences.
- Negative stock is refused by the database, also under parallel issues. Reversing a purchase whose stock was used is refused.
- Movements of one material are processed in order. A late one posts today, tagged with its month.
- Stock count screen that creates adjustments with inventory.adjust and a reason.
- Low stock, reorder list, valuation, movement history, last 3 supplier prices per base unit with percent change, supplier claims for rejected printing.

## PART 4: PROFIT, CLOSING, DISTRIBUTION (SPEC 5, Periods and Partners)
- Closing checklist screen with warnings: open custody, delivered projects with no cost, pending cheques, stock differences, negative cash.
- Profit report for month, 3 months, 6 months, year and custom range: revenue, cost of sales, operating expenses, other, net. Provisional or final label. Every figure opens its entries.
- Distribution per closed month, in order: net profit less company retention, split by the share version valid at month end, largest remainder, losses split the same way. Store a snapshot.
- The month is closed, so the distribution entry (3200 to 3100) posts in the current open period, tagged with the month. Reversible for the latest one only, with a reason.
- Four separate figures per partner: entitlement, withdrawals, balance, available cash. Withdrawals never change profit.
- A partner share typed wrong can be corrected for the same date, with a reason, only if no finalised distribution used it.
- Fixed asset register with straight-line depreciation, inactive until a useful life is entered.

## PART 5: EXCEL (SPEC 10)
- RTL exports for every list and report with their current filters. Web Worker, progress, cancel, real numbers and dates, formula-injection protection.
- Project report with embedded compressed photos and a cap, originals as ZIP for one project, audit pack per period.

## PART 6: DASHBOARD, REPORTS, NOTIFICATIONS
- Dashboard with operations and money separated, each money figure labelled earned, collected or available, date filters, quick actions. Real data only.
- Reports: project profitability expected against actual, client balances by age, supplier and contractor dues, overdue work.
- In-app notifications for the person who must act, deduplicated and grouped by day, mark as read.

## PART 7: BACKUP AND ONLINE PREPARATION (write the code, the full proof comes tomorrow)
- One command that backs up database, login accounts and files, encrypted, with a manifest. One command that restores into an empty project, using session_replication_role = replica for the data.
- A disabled daily GitHub Actions workflow and a Windows script that copies backups to an office disk.
- "آخر نسخة احتياطية" in Settings with a warning after 2 days.
- CORS limited to the app address, security headers, content security policy, bundle split by page, cleanup of abandoned uploads.
- docs/DEPLOY.md with one small action per step, and docs/GUIDE.md, a short Arabic guide by daily task.

## PART 8: ONLY IF EVERYTHING ABOVE IS DONE
Equipment log with handover, warranty and maintenance tickets linked to the original project, daily capacity warnings.
