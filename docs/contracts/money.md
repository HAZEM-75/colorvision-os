# Contract: money documents and deliveries (batch B, parts 3 and 4)

Migrations `20261224000300_money_documents.sql`, `20261224000400_delivery_revenue.sql`. Tests `70_money_documents.test.sql`, `80_delivery_revenue.test.sql`, `tests/concurrency/{money,delivery,random-sequence}.test.ts`. Money is bigint piasters. `?` = optional.

**One table, not one per document.** Every document is a row in `money_documents` (`doc_type`, `state` posted/reversed) with optional `money_document_lines`. One posting core, one reversal, one duplicate rule. Each document type still has its own posting RPC.

## Rules shared by every RPC
- `p_request_id`: a new uuid per form, kept on retry. The same id with the same content returns the first document. With other content: `request_id_reused`. A refused call registers nothing, so resend the same id with the warning reason added.
- `p_document_date?` defaults to today (Cairo). Future refused. A date in a closed month posts today and the entry carries `relates_to_month`.
- Posting returns the document id and needs `finance.post`. Reversal, bounce and undo need `finance.reverse` and a reason. A withdrawal also needs `partners.withdraw`.
- Methods: `cash`, `bank_transfer`, `instapay`, `wallet`, `cheque` (receipt, payment and advance only). With `cheque`: no cash account, `p_reference` = cheque number. Otherwise the cash account is required.
- Warnings: 23514, message `warning_reason_required: code,code`, codes also in DETAIL. Resend with `p_warning_reason`.

| Warning | When |
|---|---|
| `duplicate_amount_day` | live document of the same type, client (or supplier, for a bill), date and amount |
| `duplicate_bill_reference` | the supplier already has a live bill with this invoice number |
| `cash_below_zero` | the cash account would go below zero, now (not on the document date) |
| `custody_overspend` | settlement above the custody balance: the company then owes the employee |

## Posting
| RPC (after `p_request_id`) | Type, prefix | Debit | Credit |
|---|---|---|---|
| `post_client_receipt(p_lines, p_method, p_cash_account_id?, p_document_date?, p_reference?, p_cheque_bank?, p_due_date?, p_description?, p_warning_reason?)` | `client_receipt` RC | 1010, cheque 1020 | per project: 1100 up to what it owes, rest 2100 |
| `post_client_refund(p_project_id, p_amount, p_method, p_cash_account_id, p_document_date?, p_reference?, p_description?, p_warning_reason?)` | `client_refund` RF | 2100, then 1100 | 1010 |
| `post_supplier_bill(p_supplier_id, p_lines, p_document_date?, p_reference?, p_due_date?, p_description?, p_warning_reason?)` | `supplier_bill` SB | by line kind | 2000, tagged with the project |
| `post_payment(p_amount, p_method, p_supplier_id? or p_agreement_id?, p_cash_account_id?, p_document_date?, p_reference?, p_cheque_bank?, p_due_date?, p_description?, p_override_reason?, p_warning_reason?)` | `payment` PY | 2000 | 1010, cheque 2050 |
| `post_advance(` same as payment `)` | `advance` AD | 1310 | 1010, cheque 2050 |
| `apply_advance(p_amount, p_supplier_id? or p_agreement_id?, p_document_date?, p_description?)` | `advance_application` AA | 2000 | 1310 |
| `accept_contractor_work(p_agreement_id, p_amount, p_deduction?, p_deduction_reason?, p_document_date?, p_description?)` | `contractor_acceptance` WA | 1150 amount less deduction | 2300 retention, 2000 rest |
| `release_retention(` same `)` | `retention_release` RR | 2300 amount | 1150 deduction, 2000 rest |
| `give_custody(p_employee_id, p_amount, p_method, p_cash_account_id, p_document_date?, p_reference?, p_description?, p_warning_reason?)` | `custody_give` CG | 1300 | 1010 |
| `settle_custody(p_employee_id, p_lines, p_cash_account_id?, p_document_date?, p_description?, p_warning_reason?)` | `custody_settlement` CS | by line kind, returned cash 1010 | 1300 |
| `post_expense(p_lines, p_method, p_cash_account_id, p_document_date?, p_reference?, p_description?, p_warning_reason?)` (expense or equipment bought on the spot) | `expense` EX | by line kind | 1010 |
| `post_other_income(p_amount, p_method, p_cash_account_id, p_description, p_document_date?, p_reference?)` | `other_income` OI | 1010 | 4100 |
| `post_partner_capital(p_partner_id, p_amount, p_method, p_cash_account_id, p_document_date?, p_reference?, p_description?)` | `partner_capital` PC | 1010 | 3000 |
| `post_partner_withdrawal(` same, plus `p_warning_reason?)` | `partner_withdrawal` PW | 3100 | 1010 |
| `transfer_cash(p_from_cash_account_id, p_to_cash_account_id, p_amount, p_document_date?, p_reference?, p_description?, p_warning_reason?)` | `cash_transfer` TR | 1010 to | 1010 from |

`p_lines` of a receipt: `[{project_id, amount}]`, one line per project, all of one client. The client is read from the projects.
Other `p_lines`: `[{kind, amount, project_id?, expense_category_id?, description?}]`:
- `project_cost` 1150, needs `project_id`. `operating_expense` 6000, needs `expense_category_id`.
- `equipment` 1500. Below the setting `equipment.capitalise_from` (piasters, default 0 = always an asset) it is 6000 and needs `expense_category_id`.
- `cash_returned` 1010, custody settlement only, needs `p_cash_account_id`.

## Other RPCs
| RPC | Notes |
|---|---|
| `upsert_supplier(p_id or null, p_name, p_phone?, p_notes?, p_is_active?)`, `upsert_contractor(...)` | `finance.post`. Replaces all fields. Inactive only hides from pickers |
| `create_contractor_agreement(p_request_id, p_contractor_id, p_project_id, p_scope, p_agreed_price, p_retention_percent?)` | active project. Not editable: extra work is another agreement, less work is a deduction |
| `cancel_contractor_agreement(p_agreement_id, p_reason)` | only without live documents |
| `reverse_money_document(p_document_id, p_reason, p_request_id)` | every type, including a cheque already cleared (both entries). Dated today |
| `clear_cheque(p_document_id, p_cash_account_id, p_request_id, p_cleared_on?, p_warning_reason?)` | in: 1010/1020. Issued: 2050/1010 |
| `bounce_cheque(p_document_id, p_reason, p_request_id)` | pending client cheque. The receipt is reversed |
| `undo_cheque_clearance(p_document_id, p_reason, p_request_id)` | back to `pending` or `issued` |

`cheque_state`: in `pending`, `cleared`, `bounced`. Out `issued`, `cleared`. Both become `cancelled` when the document is reversed for another reason.

**Final contractor payment.** Payments plus advances of an agreement reach price less deductions less the retention percent. If a printing or execution work item of the same contractor and project is not approved, it needs `p_override_reason` (else `qc_override_required`) and `contractor.pay_override`. No linked work item: no block.

## Deliveries
| RPC | Notes |
|---|---|
| `confirm_delivery(p_request_id, p_project_id, p_lines, p_recipient, p_delivered_on?, p_proof_file_id?, p_note?)` | id, number `DL`. `delivery.confirm`. `p_lines`: `[{deliverable_id, quantity}]`, each deliverable once, at most 3 decimals. Active project. The proof is a confirmed file of kind `proof` |
| `reverse_delivery(p_delivery_id, p_reason, p_request_id)` | `delivery.confirm`. Whole delivery. Project active or cancelled: reopen a completed or closed one first |
| `keep_project_deposit(p_request_id, p_project_id, p_reason, p_amount?)` | `finance.post`. Cancelled project only. 2100 to 4100, at most the cleared deposit (default: all of it). A document `deposit_kept` DK, undone with `reverse_money_document` |

Revenue follows by reconciliation, dated today even when `p_delivered_on` is earlier.

**`set_project_lifecycle`**: `completed` needs every deliverable fully delivered and finance state `settled`. Otherwise use `closed_with_exception` with a reason. `cancelled` writes the remaining WIP off to 5000.

## Reconciliation
`private.reconcile_project(p_project_id, p_source_type, p_source_id)` runs last in every posting and reversal that names a project, and in change order approval. It posts at most one entry, dated today, `source_type = 'reconcile_' || p_source_type`:
- 4000 to `sum(round(net_value * delivered / quantity))` over the deliverables.
- 5000 to `round((1150 + 5000) * revenue / sum(net_value))`. Contract value 0: the full cost once every deliverable is delivered, else 0. Cancelled project: the full cost.
- 2100 and 1100 to `max(N, 0)` and `max(-N, 0)`, `N` = deposit less receivable less the revenue change.

Deliveries, their reversal and cancelling a project call it too. Helpers: `ratio(a, b, c)` exact a*b/c half away from zero, `jline(account, signed amount, dims)`, `ledger_net(account, 'project'|'supplier'|'employee'|'cash', id)`, `agreement_net(account, agreement)` (all debit minus credit), `claim_request(request, payload, new_id)`, `require_warning_reason`, `lock_projects(ids)`.

## Read (RLS: `finance.view`, partner rows also `partners.view`; `suppliers` and `contractors` any active user)
- Tables `suppliers`, `contractors`, `contractor_agreements`, `money_documents`, `money_document_lines`.
- `cash_account_balances`, `custody_balances`, `supplier_balances` (payable, advances, cheques_issued), `contractor_balances` (adds retention), `contractor_agreement_balances` (accepted, deductions, paid, payable, advances, retention), `cheques` (`direction` in/out).
- `party_statement`: filter `party_type` (`client`, `supplier`, `contractor`, `employee`, `partner`, `partner_capital`) and `party_id`, order by `entry_date, seq`. `balance` is running. Positive: the client owes, the employee holds, the company owes the others. A pending client cheque already counts as paid.
- `project_deliveries` (`state` posted/reversed), `project_delivery_lines`: any active user.
- `project_production_state` (any active user): `not_started`, `in_progress`, `in_review`, `ready_for_delivery`, `partially_delivered`, `delivered`. From work items other than general and cancelled, then deliveries.
- `project_accounting`: `contract_value, received, cheques_pending, outstanding, deposit, receivable, revenue, expected_cost, actual_cost, cost_suppliers, cost_contractors, cost_custody, cost_direct, cost_of_sales, work_in_progress, gross_profit, is_provisional, supplier_open, contractor_open, contractor_advances, finance_state`. `received` is cleared money only. `is_provisional` while the project is active. Cancelled project: `outstanding` counts only what was delivered or kept.
- `project_finance_state`: `unpaid`, `partially_paid`, `paid` (the client paid all), `settled` (and no supplier, contractor, retention or unused contractor advance is open).
- `project_open_balances`: a supplier payment names no project, so it settles the supplier's oldest bills first.
- The last three return no rows without `finance.view`: show "no permission", never "unpaid".
- `profit_summary`: one row per month, `net_profit` = 4xxx less 5xxx, 6xxx, 7xxx. `is_provisional` until closed. Sum the rows for a range.

## Hints
| Code | Hint |
|---|---|
| 23505 | `duplicate_reference` (index: same type, method and reference among live documents, digits and case normalised), `request_id_reused` |
| 23514 | `warning_reason_required`, `mixed_clients`, `refund_exceeds_received`, `payment_exceeds_payable`, `advance_exceeded`, `acceptance_exceeds_agreement`, `retention_exceeded`, `deduction_too_large`, `equipment_category_required`, `qc_override_required`, `cash_account_inactive`, `expense_category_inactive`, `delivery_exceeds_quantity`, `qc_not_approved`, `not_fully_delivered`, `not_settled`, `deposit_exceeded`, `file_not_ready` |
| 23514, constraint name | `transfer_same_account`, `deliverable_zero_quantity_value`, `money_documents_amount`, `_method`, `_cheque`, `_cheque_number_required`, `_cash_account_required`, `_party`, `_deduction`, `_deposit_kept`, `project_deliveries_recipient_required` |
| 55006 | `already_reversed`, `reversal_has_dependents`, `agreement_cancelled`, `agreement_has_documents`, `illegal_transition`, `document_locked`, `project_not_active`, `project_not_cancelled` |
| 22023 | `lines_invalid`, `reason_required`, `description_required`, `future_date_not_allowed`, `cleared_before_document` |
| P0002 | none: unknown project, agreement, document, cash account, delivery or deliverable |

## Decisions
- `reversal_has_dependents`: a reversal may not leave an advance or a retention below zero. It may leave a payable below zero (bill reversed after payment, to be entered again), and the statement shows it.
- A payment never exceeds the payable. The rest is an advance.
- Contractor payables, advances and payments always name an agreement.
- Retention is a percent of the accepted amount after the deduction, rounded per acceptance.
- Refunds, custody, expenses and withdrawals cannot be paid by cheque: account 2050 needs a supplier or contractor.
- The reference block is per document type, so one bank transfer can be part payment and part advance.
- An uncleared cheque never makes a project `paid` and cannot be kept as income.
