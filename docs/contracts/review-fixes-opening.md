# Contract: review fixes and opening balances (overnight, parts 1 and 2)

Migrations `20261225000100_review_fixes.sql`, `20261225000200_opening_balances.sql`, and the correction `20261227000100_opening_balances_fix.sql`.
Tests: `90_review_fixes.test.sql`, `91_opening_balances.test.sql`. Money is bigint piasters.

## Review fixes (part 1)
| RPC | Needs | Rule |
|---|---|---|
| `waive_deliverable_qc(p_deliverable_id, p_reason)` / `unwaive_deliverable_qc(...)` | `qc.review` or `delivery.confirm` | A deliverable needs quality approval by default. A waiver needs a written reason, is audited, shows in `deliverable_quality`. Refused with `qc_in_progress` while work waits for review. |
| `confirm_delivery` | `delivery.confirm` | Refuses `qc_not_approved` when nothing approves the pieces. Cancelled work approves nothing. |
Other errors: `reviewer_conflict`, `document_already_paid`, `deposit_was_kept`.

## Opening balances (part 2)
| RPC | Needs | Rule |
|---|---|---|
| `preview_opening_balances(p_go_live_date, p_lines)` | `finance.post` | Same checks as posting, returns accounts, lines and `difference`. Writes nothing (the work is rolled back). |
| `post_opening_balances(p_request_id, p_go_live_date, p_lines, p_note)` | `finance.post` | One posted document at a time (`opening_already_posted`). One entry, the difference goes to 3900 and stays visible. |
| `reverse_opening_balances(p_opening_id, p_reason, p_request_id)` | `finance.reverse` | Needs a reason. Refused with `opening_locked` once the month of the go-live date is closed. |
| `find_client_duplicates(p_rows)` | active user | For the client import: matches each row to existing clients and to earlier rows of the same file, by phone (either number) or normalised name. No test yet. |

Line kinds: `cash`, `client_debt`, `supplier`, `supplier_advance`, `contractor`, `custody`, `partner_current`, `partner_capital`, `fixed_asset`, `open_project`. No revenue or expense account is touched, so the profit does not change.

- A client debt lives on one hidden balance project per client (`opening_kind = 'client_balance'`), reused by later documents.
- An open project (`opening_kind = 'open_project'`) holds only the undelivered remainder as its contract, with the deposit held (2100) and the cost to date (1150). Earlier deliveries never become revenue.
- A corrected document must name every open project of the reversed one (`open_project_left_out`), or it would exist twice.

## The bug fixed in `20261227000100`
`apply_opening_balances` called `create_opening_project` inside `WHERE id = ...`. A function that writes, in a WHERE clause, runs once per row of `projects`: never with no project, once per project otherwise. Now it runs once into a variable. No other function in the migrations has this pattern (searched).
