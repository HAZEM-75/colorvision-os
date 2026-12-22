# Handoff: Batch A (phase 1B + phase 3)

Date: 2026-12-23. Local only: nothing deployed, no online service used. Batch B not started.

## Result
`npm run check` passed end to end (exit 0): typecheck, lint, format, unit **44** (8 files), production build, clean `supabase db reset` (4 new migrations), database tests **383** (9 files), concurrency **5**, Edge Function integration **6**, browser **2** (Playwright). The screens (13 pages at 375 px and 1440 px) have no horizontal page scroll; images are in `docs/handoff/screens/batch-a-*.png` (`node scripts/screens.mjs <url>` regenerates them).

## Built
- **1B:** username login with generic errors, forced password change enforced in the database, admin Edge Function (create, temporary password shown once, activate, capabilities), change-password function, first-account script, shell (sidebar and phone menu), shared components, users, settings, activity log, periods, installable PWA (app shell only).
- **Ledger rules:** month closes only after it ends (Cairo) and in order; entries with a source document are not reversible by users (internal path ready for batch B); no future-dated entries (`post_journal_entry_checked`).
- **Clients and quotations:** archive not delete, versions, unit and area pricing, discount, margin warnings with written reason, frozen sent versions (database triggers), client approval record on accept, Arabic print page with marked placeholders, WhatsApp button, division rules page.
- **Projects:** atomic conversion (10 parallel attempts gave 1 project), frozen contract, change orders with approval, contract value, job templates (define and edit), global search with Arabic normalisation, foreign keys from the ledger to clients and projects.

## Existing tests changed (owner rules only, no assertion weakened)
Dates moved to 2025 in 02, 03, 04 and the concurrency test (new close rule); the current-month closed state is set by an owner UPDATE in 02; fixture client, quotation and project rows added to 02 and 05 (new foreign keys); test users get `must_change_password = false`; allow-list in 01 extended by the new public functions.

## Not verified or known problems
- Print on paper or PDF and the WhatsApp click were not tested (no print emulation); the page itself renders and hides internal data.
- Not exercised by hand: user edit and deactivate screens, settings write paths, reject/expire dialogs, reorder arrows, `project.close_exception` hiding.
- Two people editing one draft: last save wins. Drafts have no cancel state.
- Activity date filter is off by one hour on the two DST days. Approval time typed in the UI uses the device time zone.
- No logout warning for unsaved quotation edits on sidebar clicks.
- `create-first-account.mjs` success path was not run (it cannot be undone); try it once yourself. `.invalid` email works locally; not tried on a hosted project.
- The JS bundle is 512 kB (warning only). Local test accounts and rows remain until the next `db:reset`.

## Needs the owner or accountant
Internal review mandatory or optional (now optional); project lifecycle moves; change-password without asking for the current password; month with no period row opens when an older entry is posted; share-version typo cannot be fixed for the same date. Details in `docs/DECISIONS.md`.
