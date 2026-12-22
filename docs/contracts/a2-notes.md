# A2 notes: ledger rules (migration 20261223000100)

- Public RPCs that post must call `private.post_journal_entry_checked(...)` (same parameters as `post_journal_entry`, refuses future dates). `private.post_journal_entry` is unchanged and has no date check.
- `private.assert_entry_date_allowed(date)`: refuses dates after today in Cairo with `22023 future_date_not_allowed`. Null means today.
- A document reverses its own entries with `private.reverse_journal_entry_internal(entry_id, reason, request_id)`. It checks no capability, so the calling function must.
- `public.reverse_journal_entry` refuses any entry with a `source_type` or `source_id` (`55006 entry_has_source_document`). Reversals keep their own error (`23514`).
- `close_period` errors, all `55006`: `month_not_ended`, `earlier_month_open`, `period is already closed`. Months without a row in `accounting_periods` do not block.
- Not covered by the owner rules: posting into an old month that has no row creates it as open, even when a later month is already closed.
- Tests that need the current month closed must set the state with an owner-level UPDATE.
