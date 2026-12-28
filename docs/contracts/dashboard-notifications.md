# Contract: dashboard, reports, notifications (overnight, part 6)

Migration `20261226000200_notifications_dashboard_reports.sql`, test `96_dashboard_notifications.test.sql`. Money is bigint piasters. Everything is read from the ledger, nothing here posts.

## Functions
| RPC | Needs | Returns |
|---|---|---|
| `dashboard_money(p_from, p_to)` | `finance.view` | one row: `earned` (4000 in the range), `collected` (1010 moved by client receipts, refunds, cleared client cheques in the range), `available` (1010 at the end of `p_to`), `cheques_pending` (1020) and `cheques_issued` (2050) at the end of `p_to` |
| `dashboard_operations(p_from, p_to)` | active user | jsonb: `projects` {production_state: n} and `work` {state: n} (active projects, open work), `overdue_work`, `overdue_projects`, `my_reviews`, all as of now. In the range: `projects_created`, `deliveries` |
| `refresh_my_notifications()` | active user | number of new ones for the caller. Run when the app opens |
| `mark_notification_read(p_id)`, `mark_all_read()` | active user | own rows only, otherwise P0002 |
| `generate_notifications()` | service role only | the same run for every active user. Nothing schedules it yet |

Error: 22023 `range_invalid`.

## Views (empty without `finance.view`)
- `project_profitability`: `contract_value, expected_cost, expected_cost_missing, expected_profit` (null when a cost is missing), `revenue, actual_cost, cost_of_sales, work_in_progress, gross_profit, is_provisional`, names and search columns.
- `open_items`: one row per document still open on 1100 or 2000, with `item_date`, `open_amount`, `age_days`.
- `party_aging`: one row per client, supplier, contractor (`party_type`): `d0_30, d31_60, d61_90, d90_plus, total, on_account, cheques, retention, oldest_days`. `total - on_account` is the ledger balance.

Age: from the delivery date for a client, from the document date for a supplier or contractor, otherwise from the entry date (opening balances). Payments settle the oldest first: per project for clients and contractors, over everything for a supplier.

## Notifications
Table `notifications`: `user_id, kind, entity_type, entity_id, title, body, day, read_at`. Unique per user, day, kind and entity. Users read their own rows, writes are RPC only. The bell groups by `day`.

| `kind` | Told | `entity_type` |
|---|---|---|
| `work_overdue` | the assignee, for a contractor's work the supervisor | `work_item` |
| `qc_review` | the assigned reviewer | `work_item` |
| `cheque_due` | everybody with `finance.post` and `finance.view` | `cheque_in`, `cheque_out` (id of the money document) |
| `delivery_ready` | the coordinator, or without one everybody with `delivery.confirm` | `project` |

## Screens
`/dashboard`, `/reports/profitability`, `/reports/client-aging`, `/reports/dues`, `/reports/overdue`, bell in the top bar.
