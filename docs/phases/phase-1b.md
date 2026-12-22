# Phase 1B: App shell and access

Start only if phase 1A is complete and its tests pass. Read `docs/handoff/phase-1a.md` first and rerun the checks.

Goal: the 5 users can sign in, manage accounts and settings, and see who did what.

## Build

### Sign-in and accounts
- Username and password login, logout, forced password change on temporary passwords.
- One Edge Function for account administration: create user, issue temporary password, activate, deactivate. It verifies the caller's token, active state and `users.manage` on the server. The service role key never reaches the browser.
- Confirm that Supabase Auth accepts the chosen synthetic email format, locally and per the current hosted docs.
- The must-change-password flag is enforced by the server for data access, not only by a redirect.
- A temporary password is shown once and is never logged or audited.
- First account: a terminal script that prompts for the values. No default credentials anywhere.
- Successful logins are recorded. Login errors never reveal whether a username exists.

### Shell
- Arabic RTL layout: sidebar on desktop, compact navigation on phones.
- Menu groups: الشغل، العملاء والعروض، الحسابات، المخزون والموردين، التقارير، الإعدادات. Show only pages that work today.
- Shared pieces that later phases reuse: page header, data table with server pagination, filters, form fields, money input (typed in pounds, stored in piasters, parsed as text and never through floats), date field, status badge, confirm with reason, empty, loading and error states.
- Money input accepts Arabic and Latin digits.
- Database error codes map to clear Arabic messages. Raw errors are never shown.
- Colours are design tokens in one file. Use neutral values and leave a marked place for the company logo and colours. Do not invent a logo.
- Self-hosted Arabic font with a suitable licence.

### Pages
- Users: list, create, edit, activate, temporary password, capabilities.
- Settings: cash accounts, expense categories, partners and shares by effective date, photo counts, retention percent, tax switches (off).
- Activity log: filter by user, entity and date, with a readable before and after view.
- Accounting periods: list, close, reopen.
- Home: a real empty state. No figures yet.

### PWA
Installable, with an update prompt. Cache only the app shell. Never cache API responses or signed URLs. Logout clears local state.

## Tests that must exist and pass
1. End-to-end: login, wrong password, logout, forced password change.
2. A user without `users.manage` is refused by the Edge Function when called directly, not only hidden in the UI.
3. A user deactivated during a session loses access on the next request.
4. A user who must change a password cannot read data by calling the API directly.
5. Money parsing: `1234.5`, `1,234.50`, `١٢٣٤٫٥٠`, more than 2 decimals, negative, empty, and very large values.
6. No service key or secret appears in the built bundle.
7. Screens checked at 375 px and 1440 px with no horizontal page scroll. Keep screenshots in the handoff.
8. Keyboard use, visible focus and form labels work.

## Not in this phase
Clients, quotations, projects, work items, posting screens, files, deployment.

## Finish
Write `docs/handoff/phase-1b.md`. Give the owner a short Arabic guide: how to run it locally, how to create the first account, and 5 things to try by hand.
