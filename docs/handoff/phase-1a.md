# Handoff: Phase 1A (database foundation)

Date: 2026-12-22. Project path: `C:\Users\mezos\colorvision-os`. Phase 1B was not started. Nothing was deployed and no online Supabase project was touched. The only network use was downloading Docker images and npm packages.

## Result
`npm run check` passes from start to finish (exit code 0). It runs: typecheck, lint, format check, unit tests, production build, clean `supabase db reset`, pgTAP database tests, concurrency tests.

| Check | Real result |
|---|---|
| `tsc --noEmit` (strict) | pass |
| `eslint .` | pass |
| `prettier --check .` | pass |
| Unit tests (vitest) | 1 file, 1 test, pass |
| `vite build` | pass |
| `supabase db reset` (3 migrations) | pass |
| pgTAP (`supabase test db`) | 5 files, **154 assertions, all pass** |
| Concurrency (vitest, real parallel connections) | 4 tests, all pass |
| `npm audit` at install time | 0 vulnerabilities |

The 15 required tests map to files like this:

| # | Test | File |
|---|---|---|
| 1, 2, 5 | anon, deactivated user, no direct writes | `01_access.test.sql` |
| 3, 4, 6, 7, 8 | bad entries, dimensions, request_id, reversal, closed period | `02_ledger.test.sql` |
| 9, 10 | reopening, `split_by_shares` | `03_periods_split.test.sql` |
| 11, 12 | audit, last `users.manage` holder (plus numbering past 999 and the Cairo year change) | `04_audit_identity_numbering.test.sql` |
| 13 | SPEC worked example as raw entries | `05_worked_example.test.sql` |
| 14, 15 | 20 parallel numbers, close versus posting | `tests/concurrency/db.test.ts` |

Extra tests I added beyond the list: the last-holder rule under two simultaneous deactivations (16), lines cannot be added to a posted entry (17), and structural checks that fail when a later phase forgets RLS, a `security_invoker` view, an empty `search_path`, or opens a function to `anon` or the browser role by mistake.

The close-versus-posting race (15b) was run for 3 months with 25 racing postings each. Each run had a mix: 3 or 4 postings got in before the close and the rest were refused after it. None was added after the close. Test 15a proves the mechanism directly: the close waits for an in-progress posting.

## Built
- Vite + React + TypeScript (strict) skeleton, Tailwind installed, ESLint, Prettier, Vitest, `.gitignore`, `.env.example` (no keys).
- Supabase CLI 3.7.0 as a dev dependency (`npx supabase`). Local config in `supabase/config.jsonc`, public sign-up off.
- `supabase/migrations/`
  - `..000100_foundation_identity_audit.sql`: `profiles`, `capabilities` (13), `user_capabilities`, `is_active_user()`, `has_capability()`, last-`users.manage` guard (advisory lock), `audit_logs` (append-only) and the reusable audit trigger.
  - `..000200_numbering.sql`: `document_counters`, `private.next_document_number` (Cairo year, pads to 3, continues past 999).
  - `..000300_ledger.sql`: 28 accounts from SPEC section 5 with required-dimension rules, `cash_accounts`, `expense_categories`, `partners`, `partner_share_versions`, `accounting_periods`, `journal_entries`, `journal_lines`, `private.post_journal_entry`, `reverse_journal_entry`, `close_period`, `reopen_period`, `split_by_shares`, `trial_balance` view, RLS policies.
- `src/database.types.ts` generated from the database (`npm run db:types`).
- `CLAUDE.md` "Commands" section filled in. `docs/DECISIONS.md` has the implementation decisions.

## Not built (out of scope or later)
- Any screen, login, PWA manifest or service worker (phase 1B). Tailwind is installed but unused.
- Automatic posting rules (phase 5). The worked example was posted as raw entries, as the phase file says.
- The period-closing checklist from SPEC (uncleared custody, delivered projects with no cost, unreviewed stock differences, pending cheques). Those tables do not exist yet. `close_period` closes directly.
- Foreign keys for `client_id`, `project_id`, `supplier_id`, `contractor_id`, `employee_id` on `journal_lines`. They are plain nullable uuid columns, documented at the top of the ledger migration. Each key is added in the phase that creates its table (3, 5, 5).
- RPCs to create or edit users, partners and cash accounts (phase 1B). For now rows can only be created by an admin connection.
- No seed data: no partners, cash accounts or expense categories (rule 8).

## Decisions taken
Recorded in `docs/DECISIONS.md`. The ones that matter:
1. **Read permissions per table were not in SPEC.** I chose: ledger, accounts, periods and cash accounts need `finance.view`; partner tables need `partners.view`; audit log and other users' capabilities need `users.manage`; profiles and expense categories need only an active user. There is no effect today because all 5 users hold every capability, but the owner should confirm.
2. **Period closing has no ordering rule in SPEC.** Any open month can be closed, including a future one, and "latest closed" means the newest closed month. The accountant should confirm whether this needs a rule.
3. Account type and normal side (debit or credit) are standard accounting classifications that I added. Account names are in English as in SPEC. No Arabic names were invented.
4. Internal functions live in schema `private`. The browser role can run only 6 public functions, and a test enforces that list.

## Problems found and fixed during the work
The tests caught three real bugs in my own first version, all fixed before the final run: a trigger read `new.entry_id` on the wrong table, `split_by_shares` lost precision near the largest bigint because `sign()` returned a float, and an unknown account code gave a confusing error. I also corrected two mistakes in my own tests (a wrong expected total and a username clash). No test was weakened, skipped or deleted.

## Known limits and risks
- **Restoring a backup (phase 2):** lines may only join an entry in the transaction that created it. A normal `pg_restore` loads them in separate steps and will hit that rule, so restore must disable triggers or be tested early.
- Concurrency tests commit real rows and the ledger cannot be deleted, so run `npm run db:reset` before `npm run test:concurrency` (the `check` script does).
- I started the local stack with some services left out (studio, realtime, storage, mail, edge runtime, pooler) to download less. Database, API gateway and auth run. A plain `npx supabase start` will pull the rest.
- `supabase db reset` prints "no files matched supabase/seed.sql". That is expected, there is no seed.
- Git warns that line endings will become CRLF on Windows. Harmless.
- `supabase test db` needs Docker and pulls the `pg_prove` image the first time.

## Steps the owner must do by hand
1. Keep Docker Desktop running. After a reboot, run `npx supabase start` in the project folder.
2. Answer the two questions in "Decisions taken" (read permissions, period closing order). The first needs an owner answer, the second the accountant's.
3. Give the project folder normal write permission if you want it back at `C:\Users\Colorvision System`. That folder was read-only for your account, so the work lives in `C:\Users\mezos\colorvision-os`.

## Commands run (all from the project folder)
```
git init -b main
npm i -D supabase            # 3.7.0, `npx supabase --version` prints 3.7.0
npm i react react-dom
npm i -D vite @vitejs/plugin-react typescript vitest eslint prettier tailwindcss @tailwindcss/vite pg tsx ...
npx supabase init
npx supabase start -x studio,edge-runtime,realtime,logflare,vector,mailpit,imgproxy,postgres-meta,storage-api,supavisor
npx supabase db reset
npx supabase test db
npm run db:types
npm run check                 # final run, exit code 0
```
