# VERIFY_LATER: not tested, by risk

| Risk | Area | What is not tested |
|---|---|---|
| high | Excel (part 5) | Nothing ran in a browser: worker build, RTL view, frozen header, filter, embedded photos, ZIP and cancel are untested. Unit tests cover only formula guard, piasters to pounds, Cairo dates. Check: open /exports and every Excel button, open files in Excel. |
| medium | Excel audit pack | `journal_lines` embed filter (`journal_entries!inner`) and file index date filter untested against real data. No stock sheet: table `stock_movements` does not exist yet. Check: run it on seeded data. |
| low | Excel | Images are embedded as 800px JPEG q0.7, max 50 images and 3 MB each (constants in src/lib/export/pure.ts). Page-level Excel buttons fetch 500 rows per request. Check large projects. |
| medium | reports | Aging, profitability and dashboard figures together with opening balances, inventory and distribution entries: not tested, those parts were built in parallel. Stock value and partner figures are not on the dashboard |
| medium | dashboard, reports, bell, menu | No screen was opened in a browser: layout, phone width, collapsed menu, Excel buttons of the 4 reports |
| low | notifications | A partly delivered project whose remaining pieces are ready gives no notification. A notification already created stays unread after the work is done. Nothing runs `generate_notifications()` on a schedule, only opening the app |
| low | reports | Aging of contractors and of cheque clearance across a closed month has no test of its own |
