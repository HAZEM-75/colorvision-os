# VERIFY_LATER: not tested, by risk

| Risk | Area | What is not tested |
|---|---|---|
| high | Excel (part 5) | Checked once in headless Chromium on 2026-12-28 (overnight): project report and audit pack download and open with RTL view, frozen header and filter; this found and fixed a worker bug (ExcelJS returned a Uint8Array, not an ArrayBuffer, so every export failed in a real browser). NOT checked: a report with real embedded photos and a non-empty originals ZIP (photo upload needs the `files` Edge function, which cannot boot in the cloud container), opening in desktop Excel, cancel. Arabic download names showed as `download` in headless Chromium only; check in real Chrome. |
| low | Excel audit pack | Ran on seeded data in the browser: 7 sheets incl. `حركة المخزون`. Not checked: a very large period. |
| low | Excel | Images are embedded as 800px JPEG q0.7, max 50 images and 3 MB each (constants in src/lib/export/pure.ts). Page-level Excel buttons fetch 500 rows per request. Check large projects. |
| medium | reports | Aging, profitability and dashboard figures together with opening balances, inventory and distribution entries: not tested, those parts were built in parallel. Stock value and partner figures are not on the dashboard |
| medium | dashboard, reports, bell, menu | No screen was opened in a browser: layout, phone width, collapsed menu, Excel buttons of the 4 reports |
| low | notifications | A partly delivered project whose remaining pieces are ready gives no notification. A notification already created stays unread after the work is done. Nothing runs `generate_notifications()` on a schedule, only opening the app |
| low | reports | Aging of contractors and of cheque clearance across a closed month has no test of its own |

| high | Edge Functions, integration tests | The 13 tests in `npm run test:integration` and the e2e delivery-flow cannot run in the cloud container: the Edge runtime fails TLS (`UnknownIssuer`) fetching npm packages through the agent proxy. Run `npm run check` on the owner's PC. |
| medium | new screens | Opened once at 375px and 1440px on seeded data (script `scripts/screens-overnight.mjs`, screenshots in docs/handoff/screens/overnight-*): no horizontal overflow, no error text, no console errors. Not checked: every click path, forms with invalid input, real phone. |
| medium | client import | `find_client_duplicates` and the import flow have no database test, only unit tests of the parser. |
| low | profit tests | Rounding test 6 in `94_profit_closing` checks the formula inline, not the function. |
| low | PC only | `.github/workflows/backup.yml` (disabled) and `.m1.sql .m2.sql .gen.py .t.sh` exist only on the owner's PC and are not in git. |
