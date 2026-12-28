# Handoff: overnight (steps 0 to 5)

**Where it ran:** a cloud container, not the PC. Docker and local Supabase work there (`db reset`, `supabase test db`). No plain-Postgres fallback was needed.

## Built
- **1 Opening balances fix.** `20261227000100`: the volatile call moved out of the WHERE clause. Same pattern searched in all migrations; the random inventory test hit it again and was fixed. Contract: `docs/contracts/review-fixes-opening.md`.
- **2 Screens.** Opening balances, client import, delivery quality (waive/undo), projects without a quotation, Arabic messages for the new errors.
- **3 Inventory.** `20261227000200`: materials, units, moving-average stock, issue/return/waste/adjust/transfer, supplier claims, stock line in bills, expenses and opening balances, stock sheet in the audit pack. Contract: `docs/contracts/inventory.md`.
- **4 Profit, closing, distribution.** `20261227000300`: profit report with drill-down, closing checklist, distribution (ordered, reversible), partner figures, share correction, fixed assets and depreciation. Contract: `docs/contracts/profit-closing.md`.
- **5 Found and fixed.** `fixed_asset_register` called a private function, so every user got 403 (fixed in migration 3 + test). Every Excel export failed in a real browser (worker transferred a view, fixed in `src/lib/export`, unit test `export-buffer`).

## Commands and real results (2026-12-28, cloud)
- `supabase db reset` clean; `supabase test db`: 20 files, **1102 tests PASS** (proof: 91 opening, 92/93 inventory, 94 profit/closing, 01 access).
- `typecheck`, `lint`, `build`: OK. `test:unit`: 17 files, **115 PASS**. `format:check`: OK for tracked files.
- `test:concurrency` (now `--no-file-parallelism`): 6 files, **13 PASS**.
- Browser: e2e main-flow 2 PASS. All new screens at 375px and 1440px: no overflow, no errors.
- Excel: project report and audit pack (7 sheets, RTL, frozen, filtered) opened and read back.
- **Backup, reset, restore** of a filled DB: 81-line snapshot (row count of every table, trial balance per account, stock, file hashes, auth users) **identical** before and after; stored file came back byte for byte (same sha256).

## NOT done or NOT proven
- `npm run check` never finished green here: **13 integration tests and the e2e delivery-flow fail** because the Edge runtime cannot fetch npm packages through the container proxy (TLS). Run `npm run check` on the PC.
- Excel with real photos and the originals ZIP with files: not checked (photo upload needs that Edge function). Arabic download file names show as `download` in headless Chromium; check in real Chrome.
- Test-infra changes (no assertion weakened): `--no-file-parallelism`, connection cleanup in `db.test.ts` 15b (100-connection limit). `01_access` allow-list extended for the new public functions (secured, reviewed). Batch B settings test still needs owner review.
- No DB test for client import duplicates. Reservations, stock by place, claims in the ledger, and auto-link of the asset register to 1500: not built (see QUESTIONS.md). Part 8 skipped.

## Owner must do by hand
- Run `npm run check` on the PC (integration + e2e).
- Rotate the OpenRouter key kept in plain text in `.claude/settings*.json` on the PC.
- Read `docs/QUESTIONS.md` (safe defaults chosen for accounting/permission rules). Nothing was deployed; nothing pushed to `main`.
