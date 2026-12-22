# Contract: clients and quotations (batch A, part 2)

**Changed by `part0.md` (batch B). Where the two differ, `part0.md` wins.**

Migration: `supabase/migrations/20261223000300_clients_quotations.sql`. UI agents code from this file. B1 (projects, search) also uses the last section.

## Basics
- **Money:** integer piasters (`bigint`). Send as an integer number or string, never with decimals.
- **Lengths:** metres, at most 4 decimals, 0 < x <= 10000. Convert cm or mm in the UI. **Quantity:** at most 3 decimals, 0 < x <= 1,000,000,000. **Percents:** 0 to 100 (waste 0 to 1000), at most 2 decimals. Extra decimals are refused, not rounded.
- **Reads:** plain selects on the tables and views below. Any active user who does not have to change the password can read everything here. **Writes:** RPC only.
- **Every write needs only an active user**, except `set_division_rules` (`settings.manage`).
- Optional parameters may be omitted or null. In `update_client` and `save_quotation_draft` an omitted optional value is **cleared**. Text is trimmed, and blank text becomes null.
- The server computes every total. Never send one. A live preview in the editor must follow "Calculation" below.
- Codes, with labels chosen by the UI:
  - `division`: `execution`, `printing`, `design` (rows of `division_rules`)
  - `pricing_mode`: `unit`, `area`
  - `channel`: `whatsapp`, `phone`, `email`, `in_person`, `other`

## Calculation
1. Billable quantity. Unit: `quantity`. Area: `width_m x height_m x quantity x (1 + waste_percent / 100)`. Exact, never rounded.
2. `line_total = round_half_up(billable quantity x unit_price)`, once per line. `unit_price` is per unit, or per m2 for area.
3. `subtotal = sum(line_total)`. `expected_cost = sum(line expected_cost)`.
4. `discount_amount` = the fixed amount, or `round_half_up(subtotal x percent / 100)`. One of the two, never both.
5. `total = subtotal - discount_amount`. `expected_margin = total - expected_cost`. `margin_percent = expected_margin / total x 100` (null when total is 0).

No tax is calculated (VAT is off).

## States
| From | To | How |
|---|---|---|
| (new) | `draft` | `create_quotation` |
| `draft` | `preparing`, `internal_review` | `set_quotation_state` |
| `preparing` | `internal_review` | `set_quotation_state` |
| `internal_review` | `preparing` | `set_quotation_state` |
| `draft`, `preparing`, `internal_review` | `sent` | `send_quotation` |
| `sent` | `accepted` | `accept_quotation` |
| `sent` | `revision_requested` | `request_revision` |
| `sent`, `revision_requested` | `rejected` | `reject_quotation` |
| `sent`, `revision_requested` | `expired` | `expire_quotation` |
| `sent`, `revision_requested` | `preparing` | `create_quotation_version` |
| `accepted` | `converted` | conversion function (B1) |

`rejected`, `expired` and `converted` are final. Editing (`save_quotation_draft`) works only in `draft`, `preparing` and `internal_review`. Internal review is optional. Nothing expires on its own: `validity_passed` is only a display flag.

## RPCs
All are called with `supabase.rpc(name, params)`. `?` = optional.

| RPC | Parameters | Returns |
|---|---|---|
| `create_client` | `p_name`, `p_contact_name?`, `p_phone?`, `p_phone_alt?`, `p_email?`, `p_address?`, `p_category?`, `p_notes?`, `p_first_interaction_on?` (date) | client id (uuid) |
| `update_client` | `p_client_id`, then the same as `create_client` | nothing |
| `archive_client` | `p_client_id`, `p_reason` (required) | nothing |
| `unarchive_client` | `p_client_id` | nothing |
| `search_clients` | `p_query?` | rows of `clients_list` |
| `create_quotation` | `p_client_id`, `p_division`, `p_title` | quotation id (uuid). Creates editable version 1 with no lines |
| `save_quotation_draft` | see below | nothing |
| `quotation_warnings` | `p_version_id` | `text[]` of warning keys, `[]` when none, null if there is no such version |
| `set_quotation_state` | `p_quotation_id`, `p_state` (`preparing` or `internal_review`) | nothing |
| `send_quotation` | `p_quotation_id`, `p_warning_reason?` | nothing. Freezes the version |
| `request_revision` | `p_quotation_id`, `p_note` (required) | nothing |
| `reject_quotation` | `p_quotation_id`, `p_reason` (required) | nothing |
| `expire_quotation` | `p_quotation_id` | nothing |
| `create_quotation_version` | `p_quotation_id` | new version id (uuid). Copies the last sent version and its lines |
| `accept_quotation` | `p_quotation_id`, `p_channel`, `p_contact_name`, `p_approved_at?` (timestamptz), `p_note?` | approval id (uuid) |
| `search_quotations` | `p_query?` | rows of `quotations_list` |
| `set_division_rules` | `p_division`, `p_min_charge?`, `p_setup_charge?`, `p_min_margin_percent?` | nothing. An omitted value clears that rule |

**`save_quotation_draft`** replaces the header and **all** lines:
`p_quotation_id`, `p_client_id`, `p_division`, `p_title`, `p_request_date` (date), `p_lines` (JSON array, `[]` allowed), `p_description?`, `p_valid_until?` (date), `p_assigned_to?`, `p_designer_id?` (profile ids), `p_client_notes?`, `p_internal_notes?`, `p_discount_percent?`, `p_discount_fixed?` (piasters).
After the first send, `p_client_id`, `p_division` and `p_request_date` must be passed unchanged.

Each item of `p_lines`, in display order:

| Key | Rule |
|---|---|
| `description` | required |
| `pricing_mode` | required, `unit` or `area` |
| `quantity` | required |
| `unit_price` | required, piasters per unit or per m2 |
| `expected_cost` | required, piasters for the **whole line**. Send 0 explicitly when there is no cost |
| `width_m`, `height_m` | required for `area`, optional information for `unit` |
| `waste_percent` | `area` only, default 0 |
| `unit_label` | optional text |
| `is_setup_charge` | optional boolean, default false. Marks the setup or trip charge line |

**Accepting:** omit `p_approved_at` to mean "now", because a device clock that runs fast would be refused as a future time.

**Searching:** `search_clients` and `search_quotations` normalise the text on the server, and an empty query returns everything. Chain filters, order, `range()` and `{count: 'exact'}` on them as on a table. `search_clients` matches name, contact, client number and phones. `search_quotations` matches number, client name and title. Archived clients are included: filter with `.is('archived_at', null)`.

## Warnings
| Key | Meaning |
|---|---|
| `total_below_minimum` | total after discount < `min_charge` |
| `margin_below_minimum` | margin percent < `min_margin_percent` (compared exactly, not on the rounded percent) |
| `setup_charge_below_minimum` | sum of `is_setup_charge` lines < `setup_charge` |

Warnings are computed from **saved** data, so save first, then call `quotation_warnings`. If the list is not empty, ask for a written reason and pass it to `send_quotation`. After sending, the keys and the reason are stored on the version. An empty rule never warns.

## Views and tables to read
**`clients_list`**: `id, client_number, name, contact_name, phone, phone_alt, email, address, category, notes, first_interaction_on, name_search, contact_search, phone_normalized, phone_alt_normalized, archived_at, archive_reason, created_at, updated_at, quotation_count, open_quotation_count, accepted_quotation_count` (includes converted)`, rejected_quotation_count, last_activity_at`. Table `clients` adds `archived_by, created_by`.

**`quotations_list`**, one row per quotation with its **latest** version: `id, quotation_number, client_id, client_number, client_name, client_name_search, division, state, request_date, assigned_to, assigned_to_name, designer_id, designer_name, accepted_version_id, version_id, version_no, title, valid_until, subtotal, discount_amount, total, expected_cost, expected_margin, margin_percent, sent_at` (null while editable)`, validity_passed, created_at, updated_at`.

**`quotation_versions`**: `id, quotation_id, version_no, title, description, valid_until, client_notes, internal_notes, subtotal, expected_cost, discount_percent, discount_fixed, discount_amount, total, expected_margin, warnings, warning_reason, frozen_at, frozen_by, created_at, created_by, updated_at`. Editable when `frozen_at` is null.

**`quotation_lines`**: `id, version_id, line_no, description, is_setup_charge, pricing_mode, unit_label, quantity, width_m, height_m, waste_percent, unit_price, expected_cost, billable_quantity, line_total`. Order by `line_no`. Ids change on every save.

**`client_approvals`**: `id, entity_type` (`quotation`, `design_version`, `change_order`)`, entity_id, channel, contact_name, approved_at, note, proof_file_id` (always null in this batch)`, logged_by, logged_at`. For a quotation, `entity_id` is the quotation id and the approved version is `quotations.accepted_version_id`.

**`quotation_status_history`** (activity tab): `id, quotation_id, version_no, from_state` (null on creation)`, to_state, note, actor_id, created_at`. Order by `id`. `note` holds the warning, revision or rejection reason.

**`division_rules`**: `division, min_charge, setup_charge, min_margin_percent, updated_at`. Null = no rule.

**Print page:** print `client_notes`. Never print `internal_notes`, `expected_cost`, margins, warnings or their reason.

## Errors
Hints are the lower_snake prefix of the message, before the colon.

| Code | Hint | When |
|---|---|---|
| 55006 | `client_archived` | new quotation for, or edit of, an archived client, or archiving twice |
| 55006 | `client_not_archived` | unarchiving a client that is not archived |
| 55006 | `version_frozen` | editing a sent version |
| 55006 | `quotation_locked` | client, division or request date changed after the first send |
| 55006 | `illegal_transition` | the move is not in the state table |
| 23514 | `warning_reason_required` | the keys follow the colon, separated by commas |
| 23514 | `no_lines` | sending a quotation with no lines |
| 23514 | `discount_exceeds_subtotal` | fixed discount above the subtotal |
| 23514 | `approved_at_future` | approval time in the future |
| 22023 | `reason_required`, `lines_invalid`, `discount_ambiguous` | bad parameter |
| 23514 | none; the message contains the constraint name | value out of range: `clients_name_required`, `quotation_versions_title_required`, `quotation_versions_discount_percent`, `quotation_versions_discount_fixed` (negative), `quotation_lines_description_required`, `_pricing_mode`, `_quantity`, `_width`, `_height`, `_waste`, `_unit_price`, `_expected_cost`, `_dimensions` (waste on a unit line), `client_approvals_channel`, `client_approvals_contact_required`, `division_rules_min_charge`, `_setup_charge`, `_min_margin` |
| 23502 | none | missing required value, including a missing width or height on an area line |
| 23503 | none | unknown client, division or user |
| 22P02 | none | not a number, or piasters with decimals |
| 22003 | none | the amount is too large |
| P0002 | none | client, quotation or division not found |
| 42501 | none | not an active user, must change password, or missing capability |

## For database agents (B1)
- `public.normalize_arabic(text) returns text`: immutable. أ إ آ = ا, ى = ي, ة = ه, diacritics and tatweel removed, lower case, Arabic and Persian digits to Latin, spaces collapsed and trimmed. Null gives null. Usable in generated columns and indexes. `clients.name_search` has a trigram index (`pg_trgm` is in schema `extensions`).
- `public.normalize_phone(text) returns text`: immutable. Digits only, `+20`/`0020`/`20` becomes `0`. No digits gives null. `clients.phone_normalized` and `phone_alt_normalized` are indexed.
- `private.like_pattern(text)`: escaped `%text%` for LIKE.
- `private.require_active_user()`: raises 42501.
- `private.lock_quotation(uuid) returns quotations`: checks the user, locks the row `for update` and returns it. Use it first in the conversion so two conversions are serialised.
- **Conversion:** lock, require state `accepted`, snapshot `accepted_version_id` with its lines, then `private.set_quotation_state(id, 'converted')`. That call also writes the history row. The discount is on the version, not spread over the lines.
- `private.record_client_approval(entity_type, entity_id, channel, contact_name, approved_at, note) returns uuid`: use it for change orders, in the same transaction as the approval. It does not check the caller, so check first. The database limits approvals to one per quotation; for change orders add your own guard.
- The state machine, header lock and freeze are triggers, so they also apply to your functions. Lock order: quotation, client, version, lines.
