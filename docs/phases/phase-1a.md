# Phase 1A: Database foundation

Goal: a tested Postgres core that later phases can trust. No application screens in this phase.

## Before coding
1. Check that Node LTS, git, Docker and the Supabase CLI work on this machine. If one is missing, stop and tell the owner in Arabic exactly how to install it on this operating system.
2. Read `CLAUDE.md`, `docs/SPEC.md` and `docs/DECISIONS.md`.
3. Show a short plan with the table list, then continue unless you have an accounting, approval or permission question.

## Build

### Project
- Vite + React + TypeScript strict skeleton, lint, format, unit test runner, Supabase local setup, generated database types.
- One command that runs every check.
- `.gitignore` and `.env.example`. No real keys.

### Identity
- `profiles` linked to `auth.users`: username (unique, case-insensitive), Arabic display name, phone, active flag, must-change-password flag.
- `capabilities` and `user_capabilities`. New users receive all capabilities.
- Helpers `is_active_user()` and `has_capability(text)`.
- The last active holder of `users.manage` cannot be deactivated or lose it. This must hold under two simultaneous requests.

### Audit
- Append-only `audit_logs` and a reusable trigger that stores changed fields only.
- The actor comes from the session, never from a parameter supplied by the browser.
- Reason passed safely through a transaction-local setting.

### Numbering
- `document_counters` and an internal function that locks the counter row. Cairo year. Pads to 3 digits and continues past 999.

### Ledger
- Accounts table seeded from SPEC section 5, with required-dimension rules.
- `cash_accounts`, `expense_categories`, `partners`, `partner_share_versions`, `accounting_periods`, `journal_entries`, `journal_lines`.
- Dimensions whose tables arrive in later phases (client, project, supplier, contractor) are nullable uuid columns now. Document that each foreign key is added in the phase that creates its table.
- Internal function `post_journal_entry`: checks balance, dimensions, open period and `request_id`, then writes atomically. It is not callable by browser roles.
  - Same `request_id` with the same payload returns the original entry.
  - Same `request_id` with a different payload is an error.
- Public RPC `reverse_journal_entry` with capability check, mandatory reason, and one reversal per entry. A reversal cannot itself be reversed. The reversal posts to an open period.
- Posted entries and lines cannot be updated, deleted or truncated by application roles. Lines cannot be added to an entry after posting.
- Balance is enforced by the database at commit, not only inside the function.
- `close_period` and `reopen_period` as in SPEC. Closing must not race with a posting in progress.
- `split_by_shares(total bigint, shares int[])` with largest remainder, valid for negative totals.
- Trial balance view with `security_invoker`.

### Access
- RLS on every table. `anon` gets nothing.
- Active users read according to capability. Ledger tables have no write policy.

## Tests that must exist and pass
Database tests with pgTAP, run as the real roles and not as superuser:
1. `anon` can read nothing and call no business function.
2. A deactivated user with a valid token can read nothing.
3. Unbalanced, single-line, zero, negative and two-sided lines are rejected.
4. Missing required dimension is rejected.
5. Direct insert, update and delete on ledger tables fail for a normal user.
6. Repeated `request_id` behaves as specified in both cases.
7. Reversal brings every affected balance back to its earlier value. A second reversal fails. A missing reason fails.
8. Posting to a closed period fails.
9. Only the latest closed period reopens, and only with a reason.
10. `split_by_shares(10000000, {1,1,1})` returns `{3333334,3333333,3333333}`. The sum is exact for negative totals, unequal shares and totals smaller than the number of partners.
11. Audit rows are written with the right actor and cannot be changed.
12. The last holder of `users.manage` is protected.
13. The worked example in SPEC section 5, posted as raw entries, gives the listed balances. The automatic posting rules come in phase 5.

Concurrency tests with real parallel connections:
14. 20 simultaneous number requests give 20 distinct consecutive numbers.
15. Closing a period while posting into it never leaves an entry added after the close.

## Not in this phase
Screens, clients, projects, payments, files, deployment.

## Finish
Run everything from a clean `supabase db reset`. Write `docs/handoff/phase-1a.md`. Give the owner a short Arabic summary with real test counts and anything that failed.
