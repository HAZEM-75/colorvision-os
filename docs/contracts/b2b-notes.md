# B2b notes: quotations UI

- Editor holds text as typed; money and decimals parse with bigint (`math.ts`, `draft.ts`). Decimals and piasters are sent to the server as strings.
- Totals panel shows the server numbers when nothing is unsaved, and a labelled local preview otherwise. Margin percent is always computed from the server's amounts with the same exact rule (`marginPercentText`).
- Validation messages on lines appear only after the first save attempt.
- Warnings are fetched only for an editable, saved version; the send dialog requires a written reason when there are any.
- Division and request date are shown read-only from version 2 on (the server locks them after the first send).
- Create flow calls `create_quotation` then `save_quotation_draft` with no lines, to store the chosen request date.
- Approval time is optional (empty = server "now"); a typed local time is checked against the device clock and sent as ISO.
- Unsaved-changes protection: `beforeunload` plus a confirm when switching versions. Sidebar link clicks are not blocked (BrowserRouter has no blocker).
- `ConvertSlot.tsx` renders nothing; QuotationPage mounts it in the actions row when state is `accepted`.
