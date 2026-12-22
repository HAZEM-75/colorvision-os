# Contract: files, work items, design, quality control (batch B, agent W)

Migration: `20261224000200_files_work_qc.sql`. Edge Function: `files`. Basics as in `clients-quotations.md`: reads are plain selects for active users, writes are RPC only, blank text becomes null, a hint is the lower_snake prefix of the message. `?` = optional.

## Codes
- `kind`: `design`, `printing`, `execution`, `general`. `priority`: `low`, `normal`, `high`, `urgent`. Hold reasons: `materials`, `client`, `design`, `site`, `other`.
- `state`: `draft`, `ready`, `in_progress`, `on_hold`, `pending_review`, `rework`, `approved`, `delivered`, `done`, `cancelled`. General starts as `ready` and uses only `ready`, `in_progress`, `on_hold`, `done`, `cancelled`. Others start as `draft`.
- QC cycle `state`: `open` (collecting photos while `submitted_at` is null, then waiting for the reviewer), `approved`, `rejected`, `voided`. `void_reason`: `spec_changed`, `quantity_changed`, `artwork_changed`, `photos_changed`, `cancelled`.
- `client_answer`: `approved`, `changes_requested`.

## RPCs
All need an active user and, for items with a project, an `active` project.

| RPC | Parameters | Returns, notes |
|---|---|---|
| `create_work_item` | `p_kind, p_title, p_project_id?, p_deliverable_id?, p_description?, p_notes?, p_location?, p_priority?, p_due_date?, p_assignee_id?, p_supervisor_id?, p_contractor_id?, p_reviewer_id?, p_spec?, p_quantity?, p_photo_labels?` | id. Only `general` may have no project. Printing and execution default to the deliverable quantity |
| `update_work_item` | `p_work_item_id, p_title, p_deliverable_id?, p_description?, p_notes?, p_location?, p_priority?, p_due_date?, p_assignee_id?, p_supervisor_id?, p_contractor_id?, p_photo_labels?` | Replaces all: **an omitted value is cleared**. Never voids an approval |
| `set_work_item_spec` | `p_work_item_id, p_spec, p_quantity, p_artwork_version_id?, p_no_artwork_reason?` | Replaces all four. A real change clears the pre-flight confirmation and voids an approval: ask the user first |
| `confirm_preflight` | `p_work_item_id, p_expected_updated_at` | Printing, execution. Send `updated_at` as the unchanged string |
| `set_work_item_state` | `p_work_item_id, p_to, p_hold_reason?, p_note?` | Manual moves only. `on_hold` needs `p_hold_reason`, `cancelled` needs `p_note` |
| `record_printing_quantities` | `p_work_item_id, p_ordered, p_received?, p_rejected?` | Totals, not deltas. Does not change the state |
| `set_site_checklist` | `p_work_item_id, p_checklist` | Execution. Replaces all |
| `apply_job_template` | `p_project_id, p_template_id, p_deliverable_id?` | uuid[] of new items. Applying twice creates them twice |
| `add_design_version` | `p_work_item_id, p_external_link?, p_checksum?, p_preview_file_id?, p_note?` | id. A link or a preview is required. Item becomes `in_progress` |
| `record_design_sent` | `p_version_id, p_sent_at?` | Item becomes `pending_review` (waiting for the client). Omit the time for now |
| `record_design_answer` | `p_version_id, p_answer, p_channel?, p_contact_name?, p_approved_at?, p_note?, p_proof_file_id?` | Approval id or null. `approved` needs channel and contact. `changes_requested` needs `p_note` and moves to `rework` |
| `add_qc_photo` | `p_work_item_id, p_file_id, p_label?` | photo id. The file may still be uploading. On approved work it **voids the approval** |
| `remove_qc_photo` | `p_photo_id` | On an approved set it voids the approval and the photo stays in the old cycle |
| `assign_reviewer` | `p_work_item_id, p_reviewer_id` | Also during a review |
| `submit_for_review` | `p_work_item_id, p_reviewer_id?` | cycle id. From `in_progress` or `rework` |
| `review_qc` | `p_cycle_id, p_decision` (`approve`, `reject`)`, p_reason?` | Assigned reviewer with `qc.review`. Note: the **cycle** id |

`p_spec`: `{dimensions, material, finishing, sides, colours}`, all text, all required at confirmation (write "لا يوجد" where nothing applies).
`p_checklist`: any of `permits`, `allowed_hours`, `access_contact`, `equipment`, each `{"value"?, "expires_on"?: "2027-01-31", "not_needed"?: true}`.
`expected_cost_lines` on an item: copied template lines `{description, quantity, unit_label, unit_price, price_date}`. Always show the date. It is not an actual cost.

**Manual moves:** `draft`→`ready`; `ready`→`draft`, `in_progress`, `on_hold`; `in_progress`→`ready`, `on_hold`; `on_hold`→`ready`, `in_progress`; `rework`→`in_progress`, `on_hold`; `approved`→`done` (design, or no deliverable); `delivered`→`done`; general also `done`→`in_progress`. Anything not delivered or done → `cancelled`. Full delivery of the deliverable moves `approved` to `delivered`, and a reversal moves it back, by trigger.

## Reads
- `work_items_list`: `id, kind, title, state, hold_reason, priority, due_date, is_overdue, project_*, client_*, deliverable_*, assignee_*, supervisor_*, contractor_id, reviewer_*, quantity, is_preflight_confirmed, artwork_version_id, requires_qc, required_photos, cycle_id, cycle_no, cycle_state, submitted_at, photo_count, design_version_no, design_sent_at, design_answer, site_warnings, created_at, updated_at`. Cycle and design columns describe the latest one. `site_warnings`: `<item>_missing` or `<item>_expired`.
- `my_work_today`: the same plus `my_task` (`do`, `review`), for the caller. Overdue first; when you add your own order use `is_overdue.desc,due_date`. A contractor's work shows for its supervisor.
- `qc_photos_list`: `id, cycle_id, work_item_id, cycle_no, cycle_state, file_id, file_state, thumbnail_file_id, sha256, label, added_by, created_at, reused_from_work_item_id, reused_from_title, reused_from_cycle_no, is_reused_from_other_item`. Show the reuse warning to the reviewer.
- Tables: `work_items` (detail, `confirmed_spec`), `design_versions`, `qc_cycles` (history with `spec_snapshot`, `reason`), `files`. `files_usage`: `used_bytes, limit_bytes, used_percent, level` (`ok`, `warning` from 70%, `stopped` from 90%).
- `external_link` can be a path. Make it a link only when it starts with `http://` or `https://`.

## Edge Function `files` (use `src/lib/files/fileStore.ts`)
| `action` | Body | Answer |
|---|---|---|
| `request_upload` | `kind, mime, size_bytes, name?, parent_file_id?` | `file_id, upload_url, usage_level` |
| `confirm_upload` | `file_id, sha256?` | `file {id, kind, mime, size_bytes, state}`. Safe to repeat |
| `signed_url` | `file_id` | `url, expires_in` (300 s) |
| `archive` | `file_id, reason` | Also its thumbnails. Refused when a record uses the file |

Flow: request, `PUT` the bytes with header `Content-Type: <mime>`, confirm. The upload URL works once: if a retried `PUT` answers "already exists", go on to confirm. The URLs in the raw answer are paths on the Supabase host; `fileStore` makes them absolute. After `size_mismatch`, `file_type_mismatch` or `hash_mismatch` the upload is discarded: request again. File kinds: `photo` (QC), `thumbnail` (needs `parent_file_id`), `proof` (approvals), `preview` (design), `logo`, `document`.
Settings (`set_setting`): `files.limit_bytes` 1073741824 (1 GB, Supabase free plan), `files.max_upload_bytes` 10485760 (at most 52428800), `files.allowed_types` (subset of jpeg, png, webp, pdf). The bucket is created on the first upload, no manual step.

## For later migrations
- `private.deliverable_qc_blocked(p_deliverable_id)`: call it while holding the project row lock.
- A column that points to a file: add a foreign key to `public.files` (archiving is then refused automatically) and `create trigger ... before insert or update ... execute function private.guard_file_ref('<column>', '<file kind>')`.
- `private.record_client_approval` has an optional seventh parameter `p_proof_file_id`. `accept_quotation` and `approve_change_order` do not expose it yet.

## Errors
| Code | Hint |
|---|---|
| 55006 | `illegal_transition`, `work_item_locked`, `preflight_required`, `preflight_not_applicable`, `stale_work_item`, `under_review`, `photos_locked`, `qc_cycle_locked`, `design_not_sent`, `design_version_locked`, `template_archived`, `project_not_active`, `file_in_use`, `file_locked`, `storage_full` |
| 23514 | `spec_incomplete` (missing fields after the colon), `artwork_not_approved`, `not_enough_photos` (`4 of 5`), `photos_not_confirmed`, `photo_already_rejected`, `reviewer_required`, `reviewer_conflict`, `reviewer_not_allowed`, `supervisor_required`, `file_not_ready`, `approved_at_future`, `sent_at_future`; constraint names `work_items_*`, `design_versions_*` |
| 23505 | `duplicate_photo` |
| 22023 | `reason_required`, `spec_invalid`, `checklist_invalid`, `quantity_invalid`, `answer_invalid`, `decision_invalid`, `file_type_not_allowed`, `file_too_large` |
| 42501 | `not_assigned_reviewer`, `permission denied: qc.review` |
| Function codes | 400 `validation`, `file_type_not_allowed`, `file_too_large`, `reason_required`, `size_mismatch`, `file_type_mismatch`, `hash_mismatch`; 401 `unauthorized`; 403 `forbidden`, `must_change_password`; 404 `P0002`; 409 `storage_full`, `upload_missing`, `file_not_ready`, `file_archived`, `file_in_use` |
