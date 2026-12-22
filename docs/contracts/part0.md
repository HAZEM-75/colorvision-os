# Contract: part 0, owner corrections (batch B)

Migration: `supabase/migrations/20261224000100_part0_rules.sql`. It overrides `clients-quotations.md`, `projects.md` and `1b-access.md` where they differ. A hint is the lower_snake prefix of the error message, as before. `?` = optional.

## Public RPCs
| RPC | Parameters | Notes |
|---|---|---|
| `save_quotation_draft` | adds required `p_expected_updated_at` | Send `quotations.updated_at` from when the editor opened, as the **unchanged string** (a JS `Date` loses microseconds). Every save and state change moves it, so reload after each |
| `withdraw_quotation` | `p_quotation_id`, `p_reason` | `accepted` to `withdrawn`, final. The approval row and `accepted_version_id` stay |
| `accept_quotation` | unchanged | `p_note` is required when today (Cairo) is after `valid_until`. The recording day counts, not `p_approved_at` |
| `create_change_order` | `p_project_id`, `p_description`, `p_lines` | returns the id. The old two-number signature is gone |
| `approve_change_order` | unchanged | now also applies the lines to the deliverables |
| `set_company_profile` | `p_name?`, `p_logo_file_id?`, `p_phone?`, `p_email?`, `p_address?`, `p_registration_no?`, `p_tax_no?`, `p_bank_details?`, `p_terms?` | `settings.manage`. Replaces everything: an omitted field is cleared |

`p_lines` items, in order (the server computes every sum; money in piasters):
```json
{ "kind": "add", "description": "required", "quantity": 2.5, "unit_price": 1000, "expected_cost": 700 }
{ "kind": "adjust", "deliverable_id": "uuid", "quantity_delta": -1, "amount_delta": -9000, "expected_cost_delta": -500, "description": "optional" }
```
For `adjust` an omitted delta is 0, and quantity and amount cannot both be 0. A deliverable appears at most once per order.

**Edge Function `change-password`:** `{new_password, current_password?}`. `current_password` is required unless the profile has `must_change_password`. New error: 400 `current_password_wrong`. Missing: 400 `validation`.

## Tables and columns (read by active users, no direct writes)
- `project_deliverables`: as in `batch-b-design.md`. `sum(net_value)` = `project_contract_value.current_value`.
- `change_order_lines`: as in the design. For `add`, `quantity_delta` is the quantity. `new_quantity` is a display snapshot from when the order was written; approval applies the delta to the current quantity.
- `company_profile`: one row, always present, fields null until filled: `name, logo_file_id, phone, email, address, registration_no, tax_no, bank_details, terms, updated_at, updated_by`.
- `quotations_list.has_missing_cost`: true when any line of the latest version has `expected_cost` 0. Show "التكلفة غير مسجلة" instead of the margin. On the quotation page, test the lines the same way.
- New warning key `expected_cost_missing`, handled like the other three. New quotation state `withdrawn`.

## Private functions for the next migrations
- `posting_date(p_document_date) returns table(entry_date, relates_to_month)`. `relates_to_month` is null when the document date is kept. A future date returns today, so refuse future dates first (`assert_entry_date_allowed`).
- `allocate_by_largest_remainder(weights bigint[], total bigint)`: weights and total zero or more.
- `reconcile_project(p_project_id, p_source_type, p_source_id)`: empty stub. Approval calls it last, with `'change_order'`, while holding the project lock. Replace it with the same parameter names.

## Errors
| Code | Hint | When |
|---|---|---|
| 55006 | `period_closed` | entry dated in or before the latest closed month |
| 55006 | `stale_draft` | the quotation changed since it was opened, or null was sent |
| 55006 | `change_order_locked` | database guard, not reachable through the RPCs |
| 22023 | `note_required_after_validity`, `reason_required`, `lines_invalid` | |
| 23514 | `no_lines` | change order without lines |
| 23514 | `deliverable_below_delivered` | quantity below the delivered quantity, or below zero |
| 23514 | `deliverable_value_negative`, `contract_value_negative` | value below zero |
| 23514 | `client_project_mismatch`, `change_order_sum_mismatch` | database guards |
| 23514 | none; constraint name | `change_order_lines_content`, `_kind`, `_quantity`, `_unit_price`, `project_deliverables_expected_cost` |
| 23505 | none; `change_order_lines_one_per_deliverable` | same deliverable twice |
| P0002 | none | deliverable not in this project |

## Decisions
- Expected cost 0 means "not recorded". A line that really costs nothing also needs the reason.
- Postings share the advisory lock `period_state`, which closing takes exclusively. Without it, a posting into a month with no row could slip past the closing of a later month.
- The client check is its own trigger (`journal_lines_client_guard`) beside `journal_line_guard`.
- An approval that takes a deliverable's expected cost below zero is refused.
- The migration stops if projects already exist: they would have no deliverables.
