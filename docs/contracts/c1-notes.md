# C1 notes: projects and job templates UI
- Tabs: overview, contract, change orders, activity. Tab state is local (no URL param).
- Project list filters the `_search` columns with a client copy of normalize_arabic (`projects/normalize.ts`); keep it in step with the SQL function.
- Completing a project asks for an optional note; every other lifecycle move requires a reason. Moves needing `project.close_exception` are hidden without it.
- Change order amounts use MoneyInput with allowNegative; values are sent as strings of piasters.
- Approvals omit `p_approved_at` when the time field is empty.
- ConvertButton calls supabase.rpc directly because the `already_converted` hint is only in the raw message; then looks up `projects.quotation_id`.
- Job template cost lines: new line defaults `price_date` to today (Cairo), editable; saved dates are loaded and sent back unchanged.
- Quantity on template cost lines is validated in the form (max 3 decimals) and sent as a string.
