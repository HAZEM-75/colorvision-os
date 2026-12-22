# Colorvision OS

Internal Arabic-first (RTL) operations and accounting system for a small advertising company: 5 users, 3 partners. It runs real money and real approvals. It is not a demo.

## Read first, in this order

1. `docs/SPEC.md`: the authority on behaviour.
2. `docs/DECISIONS.md`: settled choices and open questions.
3. The phase file you were asked to run, in `docs/phases/`.

`docs/ORIGINAL_BRIEF.md` is the owner's first brief. Use it for field lists. Where it conflicts with SPEC or DECISIONS, SPEC and DECISIONS win.

## Stack

- React + Vite + TypeScript (strict), Tailwind, installable PWA. Static SPA, no SSR.
- Supabase: Postgres, Auth, RLS, Edge Functions. Supabase CLI migrations, local development in Docker.
- Hosting: Cloudflare static assets. Files: behind a storage interface (see SPEC section 9).
- Excel: ExcelJS in a Web Worker. PDF: print-styled HTML.
- Before adding a dependency, check its current stable version and docs. Prefer no dependency.

## Rules that never bend

1. **Business rules live in Postgres.** Constraints, triggers and RPC functions enforce them. UI checks are a convenience on top.
2. **Money is `bigint` piasters.** Never float, never `numeric` pounds. Format only at the edge of the UI.
3. **The ledger is append-only.** No UPDATE or DELETE on posted entries. Correct with a reversal.
4. **Every financial write goes through one RPC**, in one transaction, with a client-generated `request_id` for idempotency. The browser never inserts into ledger tables.
5. **One cost, one source.** Project cost totals are read from the ledger, never typed into a project field.
6. **RLS on every table.** Views use `security_invoker`. `SECURITY DEFINER` functions set `search_path = ''`, check the caller, and are revoked from `public` and `anon`.
7. **No secrets in the frontend or in git.** The service role key exists only in Edge Function secrets.
8. **No invented business rules and no fake data.** Demo data is allowed only in local seed files marked as such, never in production.
9. **State codes are fixed English identifiers.** Arabic labels are display only.
10. Migrations are forward-only once applied to production. Never edit an applied migration.

## Working method

- Do only the phase you were given. List anything outside it under "Out of scope" in the handoff.
- Start with a short plan. If SPEC is ambiguous on accounting, approvals or permissions, stop and ask the owner in Arabic. For anything else choose the simplest option and record it in `docs/DECISIONS.md`.
- Tests (rules from the owner, batch A onward; they replace the per-phase testing rules):
  - Write automated tests only for money, permissions, approvals, state changes and numbering. No tests for layout or simple CRUD.
  - While building, run typecheck plus the tests you touched. Run the full `npm run check` once, at the end.
  - Never weaken, skip or delete an existing test to get a pass. Update one only when a documented owner rule changed its expectation, and say so in the handoff.
  - If something cannot be made to work, say so.
- Ask the owner only if a wrong guess would affect accounting, approvals or permissions. Otherwise choose the simplest option and log it in `docs/DECISIONS.md`.
- Handoff: one page maximum.
- Migrations: new files only, never edit an applied one (rule 10). Parallel agents use `bash scripts/dblock.sh <command>` around `supabase db reset` and `supabase test db`.
- Commit in small, working steps.
- Talk to the owner in Egyptian Arabic. Code, identifiers and comments are in English.

## Definition of done

Type check, lint, unit tests, database tests and production build all pass, a clean `supabase db reset` succeeds, and `docs/handoff/phase-X.md` exists with:

- what was built and what was not
- exact commands run and their real results
- decisions taken, known problems, and steps the owner must do by hand

## Commands

Fill in during phase 1A and keep current.
