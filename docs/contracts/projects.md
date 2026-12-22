# Contract: projects, change orders, templates, search (batch A, part 3)

**Changed by `part0.md` (batch B). Where the two differ, `part0.md` wins.**

Migration: `supabase/migrations/20261223000400_projects.sql`. The basics in `clients-quotations.md` apply here too: money is integer piasters, reads are plain selects for any active user, writes are RPC only, blank text becomes null. `?` = optional.

**No financial status in this batch.** There is no `production_state` or `finance_state`.

## Codes (labels chosen by the UI)
- `lifecycle`: `active`, `completed`, `closed_with_exception`, `cancelled`
- `priority`: `low`, `normal`, `high`, `urgent`
- change order `state`: `pending`, `approved`, `rejected`
- template item `kind`: `design`, `printing`, `execution`, `general`
- `division`, `pricing_mode`, `channel`: as in `clients-quotations.md`

## RPCs
| RPC | Parameters | Returns |
|---|---|---|
| `convert_quotation_to_project` | `p_quotation_id` | project id (uuid) |
| `update_project` | `p_project_id`, `p_title`, `p_description?`, `p_deadline?` (date), `p_priority?` (default `normal`), `p_coordinator_id?`, `p_designer_id?`, `p_execution_employee_id?` (profile ids), `p_client_requirements?`, `p_technical_specs?`, `p_notes?` | nothing |
| `set_project_lifecycle` | `p_project_id`, `p_to`, `p_reason?` | nothing |
| `create_change_order` | `p_project_id`, `p_description`, `p_amount_delta`, `p_expected_cost_delta` (all required, send 0 explicitly) | change order id (uuid) |
| `approve_change_order` | `p_id`, `p_channel`, `p_contact_name`, `p_approved_at?`, `p_note?` | client approval id (uuid) |
| `reject_change_order` | `p_id`, `p_reason` (required) | nothing |
| `create_job_template` | `p_name`, `p_items` (JSON array, `[]` allowed), `p_division?`, `p_description?` | template id (uuid) |
| `update_job_template` | `p_template_id`, then the same as `create_job_template` | nothing |
| `archive_job_template` | `p_template_id`, `p_archived?` (default true, `false` restores) | nothing |
| `global_search` | `p_query`, `p_limit?` (default 20, 1 to 100) | rows, see "Search" |

- `update_project` replaces **all** the listed fields. An omitted optional one is cleared, so send the current values. It works only while the project is `active`, and it never changes the contract.
- `update_job_template` replaces all items and cost lines. Their ids change on every save.
- **Conversion** needs state `accepted`. It creates the project, freezes the contract and moves the quotation to `converted`. If the answer is lost, a retry gives `already_converted`: find the project with `projects.quotation_id`.
- **Approving:** omit `p_approved_at` to mean "now", because a fast device clock would be refused as a future time.

## Project lifecycle
| From | To | Reason |
|---|---|---|
| `active` | `completed` | optional |
| `active` | `closed_with_exception` | required, and capability `project.close_exception` |
| `active` | `cancelled` | required |
| `completed` | `active` | required |
| `closed_with_exception` | `active` | required, and capability `project.close_exception` |

`cancelled` is final. When the project is not `active`, its details cannot be edited and change orders cannot be created or approved. Pending ones can still be rejected.

## Change orders
`pending` goes to `approved` or `rejected`, once. The content can never be edited, even while pending: to correct one, reject it and create another. `amount_delta` and `expected_cost_delta` may be negative (scope reduction) or 0. An approval that would take the contract value below zero is refused.

## Views and tables to read
**`projects_list`** (list and page header): `id, project_number, title, title_search, client_id, client_number, client_name, client_name_search, quotation_id, quotation_number, division, priority, deadline, is_overdue` (active and past the deadline, Cairo date)`, lifecycle, coordinator_id, coordinator_name, designer_id, designer_name, execution_employee_id, execution_employee_name, current_value, created_at, updated_at`. The `_search` columns hold normalised text.

**`projects`** (overview): `id, project_number, client_id, quotation_id, division, title, title_search, description, deadline, priority, coordinator_id, designer_id, execution_employee_id, client_requirements, technical_specs, notes, lifecycle, lifecycle_reason` (of the last move)`, lifecycle_changed_at, created_at, created_by, updated_at`.

**`project_contract_value`**, one row per project: `project_id, original_value, approved_total, pending_total, current_value`. `current_value = original_value + approved_total`. Rejected change orders are in neither total.

**`project_contracts`**, one frozen row per project: `project_id, quotation_id, version_id, version_no, approval_id` (row of `client_approvals`)`, title, description, client_notes, subtotal, discount_percent, discount_fixed, discount_amount, total, expected_cost, created_at, created_by`.

**`project_contract_lines`**, frozen, order by `line_no`: `id, project_id, line_no, description, is_setup_charge, pricing_mode, unit_label, quantity, width_m, height_m, waste_percent, unit_price, expected_cost, billable_quantity, line_total`. The discount is on the header, not spread over the lines.

**`change_orders`**, order by `change_no`: `id, project_id, change_no, change_number` (`CO-1`, per project)`, description, amount_delta, expected_cost_delta, state, approval_id, reject_reason, decided_at, decided_by, created_at, created_by`. For an approved one, `approval_id` gives channel, contact, time and note in `client_approvals`.

**`project_activity`** (activity tab), order by `id`: `id, project_id, event, change_order_id, from_state, to_state, note` (the reason)`, actor_id, created_at`. `event`: `project_created`, `lifecycle_changed`, `change_order_created`, `change_order_approved`, `change_order_rejected`. Edits of project details are not here. They are in the audit log.

**`job_templates`**: `id, name, division, description, archived_at, created_at, created_by, updated_at`.
**`job_template_items`**, order by `item_no`: `id, template_id, item_no, kind, title, photo_labels` (text[]).
**`job_template_cost_lines`**, order by `line_no`: `id, item_id, line_no, description, quantity, unit_label, unit_price, price_date`.

Each item of `p_items`, in display order:
```json
{ "kind": "execution", "title": "required", "photo_labels": ["optional"],
  "cost_lines": [{ "description": "required", "quantity": 2.5, "unit_label": "optional",
    "unit_price": 1000, "price_date": "2026-12-22" }] }
```
`quantity` has at most 3 decimals. `price_date` is required and is the day the price was true. **Always show it next to the price**, and do not refresh it silently when a template is saved. `photo_labels` and `cost_lines` may be omitted, but not null.

## Search
`global_search` returns, best first: `kind` (`client`, `project`, `quotation`)`, id, label` (name or title)`, sublabel` (number · phone, or number · client name)`, is_archived` (clients only)`, rank`.

| `rank` | Meaning |
|---|---|
| 3 | exact client, project or quotation number, or exact phone |
| 2.5 | project found by its quotation number |
| 1 to 2 | name, title, contact, number or phone contains the query |
| 0.4 to 1 | similar spelling |

Arabic variants and digits are normalised on the server. An empty query returns no rows. Quotations are searched by the title of their latest version. A client's quotations and projects also match on the client name.

## Errors
| Code | Hint | When |
|---|---|---|
| 55006 | `already_converted` | the quotation already has a project |
| 55006 | `illegal_transition` | quotation not accepted, lifecycle move not in the table, change order already decided |
| 55006 | `project_not_active` | editing, or creating or approving a change order, when the project is not active |
| 55006 | `template_archived` | editing an archived template |
| 55006 | `contract_locked`, `change_order_locked`, `project_locked` | database guards, not reachable through the RPCs |
| 23514 | `approved_at_future` | approval time in the future |
| 23514 | `contract_value_negative` | the approval would take the contract value below zero |
| 22023 | `reason_required` | missing reason |
| 22023 | `items_invalid` | `p_items`, `photo_labels` or `cost_lines` is not an array |
| 23514 | none; the message contains the constraint name | `projects_title_required`, `projects_priority`, `change_orders_description_required`, `change_orders_amount_range`, `change_orders_cost_range`, `client_approvals_channel`, `client_approvals_contact_required`, `job_templates_name_required`, `job_template_items_kind`, `_title_required`, `job_template_cost_lines_description_required`, `_quantity`, `_unit_price` |
| 23502 | none | missing required value, including `price_date` |
| 23503 | none | unknown division or user |
| 22P02, 22007, 22008 | none | not a number, piasters with decimals, or a bad date |
| P0002 | none | quotation, project, change order or template not found |
| 42501 | none | not an active user, must change password, or missing capability |
