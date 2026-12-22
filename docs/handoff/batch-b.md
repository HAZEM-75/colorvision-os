# Handoff: Batch B (phase 4 + phase 5)

Date: 2026-12-24. Local only: nothing deployed, no online service used (the local storage image was already on the machine). Batch C not started. Design: `docs/contracts/batch-b-design.md`; contracts: `part0.md`, `work-qc.md`, `money.md`.

## Result
`npm run check` passed every step up to the browser step: typecheck, lint, format, unit **50** (9 files), build, clean `db:reset` (5 new migrations), pgTAP **775** (13 files), concurrency **11** (5 files, incl. random sequence, double click, parallel deliveries), Edge Function integration **12**. The browser step could not start inside `check`: an unrelated Vite dev server (PID 46008, started 07:49, not by me) holds port 5173 and Vite refuses a second one. I ran Playwright against that server instead: **3 passed** (the new delivery flow, 2 old). Stop your own `npm run dev` before running `npm run check`.
Screens: 29 new pages at 375 and 1440 px, no console errors, failed requests or horizontal overflow (`node scripts/screens-b.mjs`, images `docs/handoff/screens/batch-b-*.png`).

## Built
- **Part 0 (all 12 owner corrections):** closed-month rule, deliverables with discount split by largest remainder, change orders with lines, missing-cost warning, withdraw accepted quotation, validity note, ledger client/project check, stale-draft refusal, password asks for the current one (not for a temporary one), `completed` rules, company profile + logo on print page, UI fixes.
- **Files:** private bucket reached only through the `files` Edge Function (type by real bytes, size, usage 70/90 %, signed URLs), device compression, thumbnails, hashes, IndexedDB upload queue. Proof file on quotation and change-order approvals.
- **Work and QC:** four work-item pages over one table, pre-flight lock, design versions, printing quantities, site checklist, job templates, "شغلي النهارده" as home. All QC rules in the database.
- **Money:** one `money_documents` table (type per RPC) with posting and reversal RPCs for every document in the brief; `reconcile_project` after every project-affecting event (revenue per deliverable, cost-of-sales true-up, no deposit and receivable together); deliveries with reversal; derived production and finance states; accounting tab; five statements.

## Existing tests changed (owner rules only)
`40_projects` (change orders have lines; `completed` now needs delivery and settlement), `30_clients_quotations` and concurrency tests (save takes `updated_at`; fixture cost 0 became 1), `02`/`05` fixtures (supplier, contractor rows for new foreign keys), `01_access` allow-list, `main-flow.spec` (`.first()`: a text now appears twice). **`10_access_gate`: the settings check went from "exactly 5 rows" to "these 5 keys are readable", because new settings exist; this is weaker, please judge.**

## Not tested or known problems
- Not run by hand or not covered: print on paper, WhatsApp click, template apply, agreement cancel, keep-deposit, QC reject in the browser, delivery proof upload, offline upload (a queued upload with an expired ticket fails), proof-file path of the approval RPCs (no dedicated test), parallel random operations, opposite-order project locking, concurrent cash-below-zero.
- Reversing a receipt after its deposit was kept as other income leaves the client owing on a cancelled project (not blocked).
- Adding a design version to a draft item gives a vague message (move it to ready first).
- A change order that raises a quantity leaves old QC approvals valid for the extra pieces.
- Reconcile entries are dated today even for back-dated documents.
- No cleanup job for abandoned uploads (they stop counting after a day).
- Bundle is large (build warning only). Local database holds test rows until the next `db:reset`.

## Needs the owner or accountant (details in DECISIONS.md)
Equipment threshold default 0 (everything is an asset); retention taken after deductions; supplier payments settle oldest bills first; `settled` also needs no held retention and no unused contractor advance; limits 1 GB total and 10 MB per file; photos of a rejected cycle cannot be reused; quantity raised by change order vs QC (above).
