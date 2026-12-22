# System Specification

Version 1. Field lists that are not repeated here come from `ORIGINAL_BRIEF.md`.

## 1. Shape of the system

```
Client -> Quotation (versions) -> Project -> Work items -> QC -> Delivery
                                     |                             |
                                     +-------- Ledger <------------+
```

- A quotation holds the pre-sale stage, including expected revenue and expected cost.
- A project is created only by converting an accepted quotation. One client has many projects.
- Design, printing, execution and general to-dos are one entity, `work_items`, with a `kind`. The UI still shows separate pages for each.
- All actual money lives in one double-entry ledger. Users never see debit and credit wording outside an accountant view.

## 2. Users and capabilities

- 5 named users, no roles, no CEO account. Everyone has every capability by default.
- Sensitive operations check a named capability so that access can be narrowed later without a rebuild:
  `users.manage`, `settings.manage`, `finance.view`, `finance.post`, `finance.reverse`, `periods.close`, `partners.view`, `partners.withdraw`, `inventory.adjust`, `qc.review`, `delivery.confirm`, `project.close_exception`, `contractor.pay_override`.
- The system must always keep at least one active user with `users.manage`.
- Login is by username. It maps to a synthetic, non-deliverable email in Supabase Auth. Public sign-up is off.
- There is no email reset. A user with `users.manage` issues a temporary password, and the owner of the account must change it at next login.
- Deactivated users lose access immediately, including with a live session. Users are never deleted.

## 3. State machines (codes fixed, labels Arabic)

**Quotation:** `draft`, `preparing`, `internal_review`, `sent`, `revision_requested`, `accepted`, `rejected`, `expired`, `converted`.
A sent version is frozen. A change creates a new version. Conversion snapshots the accepted version.

**Work item:** `draft`, `ready`, `in_progress`, `on_hold`, `pending_review`, `rework`, `approved`, `delivered`, `done`, `cancelled`.
- `on_hold` needs a reason: `materials`, `client`, `design`, `site`, `other`.
- General to-dos use only `ready`, `in_progress`, `on_hold`, `done`, `cancelled`.

**Project** has three independent tracks instead of one status:
- `production_state`, derived from work items: `not_started`, `in_progress`, `in_review`, `ready_for_delivery`, `partially_delivered`, `delivered`.
- `finance_state`, derived from the ledger: `unpaid`, `partially_paid`, `paid`, `settled` (paid, and no open supplier or contractor balance).
- `lifecycle`, set by a user: `active`, `completed`, `closed_with_exception` (reason required), `cancelled` (reason required).

Overdue is computed from the deadline. It is never a stored state.

## 4. Rules by module

### Quotations and change orders
- Lines support unit pricing and area pricing (width x height x quantity, plus waste percent).
- Rules per division: minimum charge, setup or trip charge, minimum margin percent. A breach shows a warning and needs a written reason. It does not block.
- After conversion, contract lines are locked. Any change in price or scope is a numbered change order with amount, expected cost and client approval.
- Current contract value = original value + approved change orders.

### Client approvals
Every approval (quotation, design version, change order) records channel, client contact name, time, who logged it, and optional proof such as a screenshot. It is captured in the same action that marks the item approved.

### Design
- No internal approval is required.
- Record which version was sent, when, and the client's answer.
- Source files (AI, PSD, EPS) stay on external storage. Store the link or path, version, optional checksum, and a preview image or PDF.

### Pre-flight lock (printing and execution)
A work item cannot enter `in_progress` until a user confirms dimensions, material, finishing, sides, colours and quantity against a client-approved artwork version. The confirmed specification is snapshotted. For work that needs no artwork, the user records "no artwork needed" with a reason.

### Printing
Record ordered, received and rejected quantity. Receiving a quantity is not the same as passing quality. A supplier claim for rejects is recorded against that supplier.

### Execution
Optional site checklist: permits, allowed hours, access contact, equipment. Missing or expired items warn on the daily screen. They do not block.

### Quality control
- Required photo count is set per kind. Execution: 5. Printing: 2. General and design: none.
- The database rejects submission below the required count.
- Photos may carry a label (full view, detail, location, measurement, surroundings, before). Labels are suggested by job template and are not mandatory.
- The same image hash cannot be counted twice in one submission. Reuse from another work item raises a visible warning to the reviewer.
- One assigned reviewer per item. The reviewer cannot be the assignee, the supervising employee, or the submitter. If a contractor did the work, the supervising employee counts as the executor.
- Rejection needs a reason, moves the item to `rework`, and opens a new review cycle that needs new photos.
- An approval belongs to one cycle and its exact specification snapshot and photo set. Changing specification, quantity, artwork or photos after approval voids it and needs a new cycle. Editing notes does not.
- Old cycles are kept forever.

### Delivery
- Supports partial delivery by contract line and quantity, with recipient, date and proof.
- Total delivered can never exceed the contracted quantity.
- A line cannot be delivered until every work item linked to it that requires QC is approved.
- Confirming a delivery posts revenue (section 5).

### Contractors and suppliers
- A contractor job has scope, agreed price, optional retention percent and documented deductions.
- Final payment before QC approval needs `contractor.pay_override` and a reason.
- Supplier prices are stored per base unit, so rolls and sheets of different sizes compare correctly.

### Inventory
- Append-only stock ledger with movement types `opening`, `purchase`, `issue`, `return`, `adjustment`, `waste`, `transfer`.
- Reservation is not a movement. It reduces available quantity, not stock on hand and not cost.
- Issue is the only event that moves cost to a project. Moving weighted average, unit cost snapshotted on the movement.
- Each material has one base unit and explicit conversion factors.
- Negative stock is rejected by the database.

### Templates
Job templates create work items, suggested photo labels and expected cost lines. They never copy old prices silently: the price date is shown.

### Search
Exact match on code, normalised phone and reference comes first, then names by trigram. Arabic normalisation treats these as equal: أ إ آ ا, then ى ي, then ة ه. Diacritics are ignored.

### Notifications
In-app only, generated for the person who must act, deduplicated, and grouped per day.

## 5. Accounting

### Principles
- Accrual basis. Revenue is recognised on delivery, excluding VAT. Cash collected is shown separately and never called revenue.
- Costs of undelivered work sit in work in progress (WIP) and move to cost of sales in step with delivery, so a month does not show a loss just because work has started.
- Partner withdrawals never touch profit.
- Buying stock is not an expense. Equipment above a configurable threshold is a fixed asset.
- Overheads are not allocated to projects. Reports show project gross profit and company net profit separately.

### Ledger
`journal_entries` (number, date, period, source type and id, description, reversal link, request id, creator) and `journal_lines` (account, debit, credit, and dimensions: project, client, supplier, contractor, partner, employee, cash account, expense category).
- Every entry has at least 2 lines, and debits equal credits.
- A line has exactly one positive side.
- Control accounts require their dimension, as marked below.

### Accounts
| Code | Account | Required dimension |
|---|---|---|
| 1010 | Cash and bank | cash account |
| 1020 | Cheques under collection | client |
| 1100 | Accounts receivable | client, project |
| 1150 | Work in progress | project |
| 1200 | Inventory | none |
| 1300 | Employee custody (عهدة) | employee |
| 1310 | Advances to suppliers and contractors | supplier or contractor |
| 1400 | Input VAT | none |
| 1450 | Tax withheld by clients | client |
| 1500 | Fixed assets | none |
| 1590 | Accumulated depreciation | none |
| 2000 | Accounts payable | supplier or contractor |
| 2050 | Cheques issued | supplier or contractor |
| 2100 | Customer deposits | client, project |
| 2200 | Output VAT | none |
| 2250 | Tax withheld from suppliers | none |
| 2300 | Contractor retention | contractor, project |
| 3000 | Partner capital | partner |
| 3100 | Partner current account | partner |
| 3200 | Retained earnings | none |
| 3900 | Opening balance equity | none |
| 4000 | Project revenue | client, project |
| 4100 | Other income | none |
| 5000 | Cost of sales | project |
| 5100 | Stock losses | none |
| 6000 | Operating expenses | expense category |
| 6100 | Depreciation | none |
| 7000 | Other expenses | none |

VAT and withholding accounts exist but stay unused until those settings are switched on.

### Posting rules
| Event | Debit | Credit |
|---|---|---|
| Client pays | 1010, or 1020 for a cheque | 1100 up to what the project owes, the rest to 2100 |
| Client cheque clears | 1010 | 1020 |
| Client cheque bounces | reverse the receipt | |
| Refund to client | 2100, then 1100 | 1010 |
| Supplier bill, project cost | 1150 | 2000 |
| Contractor work accepted | 1150 full amount | 2000 net, 2300 retention |
| Pay supplier or contractor | 2000 | 1010, or 2050 for a cheque |
| Pay in advance | 1310 | 1010 |
| Give custody | 1300 | 1010 |
| Settle custody | 1150 or 6000 | 1300 |
| Buy stock | 1200 | 2000 or 1010 |
| Issue stock to project | 1150 | 1200 |
| Waste | 1150 if on a project, otherwise 5100 | 1200 |
| Operating expense | 6000 | 1010 or 2000 |
| Buy equipment | 1500 | 1010 or 2000 |
| Delivery, revenue | 2100 up to the deposit, the rest to 1100 | 4000 |
| Delivery or later cost, true-up | 5000 | 1150 |
| Partner withdraws | 3100 | 1010 |
| Finalise distribution | 3200 | 3100 per partner |

**True-up:** after each delivery or cost posting, cost of sales for the project must equal `total project cost x delivered value / current contract value`. Post only the difference, in the current open period. At full delivery WIP must be exactly zero.

**Contract value changes after a partial delivery:** revenue already recognised on delivered quantities is not restated unless the change order touches those delivered lines. In that case post the difference in the current period.

**Cancelled project:** remaining WIP is written off to 5000. The deposit stays a liability until a user explicitly refunds it or keeps it as 4100 with a reason.

### Payments and duplicates
- Methods: cash, bank transfer, InstaPay, wallet, cheque.
- Hard block: same `request_id`, or same method and same non-empty reference number.
- Warning only: same client, amount and day. A client may truly pay the same amount twice.
- An uncleared cheque is never available cash.

### Periods
- Monthly, in Africa/Cairo dates. States: `open`, `closed`.
- Posting into a closed period is rejected. A late bill posts in the current open period and is tagged with the month it relates to.
- Before closing, show a checklist: uncleared custody, delivered projects with no cost, unreviewed stock differences, pending cheques. Issues warn. They do not disappear.
- Only the latest closed period can be reopened, with a reason, and only if its distribution is not finalised.
- Profit for an open period is labelled provisional (مؤقت).

### Partners
- Shares are stored as integers, initially 1:1:1, versioned by effective date.
- Distributable profit = net profit of the closed period x (1 - company retention percent). Retention starts at 0 and is configurable.
- Split in piasters by largest remainder. Ties go to partner order. The parts always sum to the total. Losses split the same way.
- The balance on 3100 is what the company owes the partner. A negative balance means the partner has drawn more than earned. It carries forward.
- Reports show entitlement, withdrawals, balance and available cash as four separate figures.

### Worked example (automated test, EGP)
| Step | Result |
|---|---|
| Contract 100,000. Deposit 40,000 | Deposits 40,000. Revenue 0 |
| Costs 55,000 | WIP 55,000. Profit 0 |
| Deliver 50% | Revenue 50,000. Cost of sales 27,500. WIP 27,500. Deposits 0. Receivable 10,000 |
| Extra cost 5,000 | Total cost 60,000. Cost of sales 30,000. WIP 30,000 |
| Deliver the rest | Revenue 100,000. Cost of sales 60,000. WIP 0. Receivable 60,000 |
| Client pays 60,000 | Receivable 0 |
| Operating expenses 10,000 | Net profit 30,000 |
| Partner 1 withdraws 12,000 | Net profit still 30,000 |
| Distribute equally | 10,000 each. Partner 1 balance -2,000, partners 2 and 3 +10,000 each |

Rounding test: 100,000.00 split 1:1:1 gives 33,333.34, 33,333.33 and 33,333.33.

## 6. Opening balances
Go-live needs a dated opening entry: cash accounts, client balances, supplier and contractor balances, custody, partner balances, stock count, and open projects with contract value, deposits and cost to date. The difference goes to 3900 and is shown until someone resolves it.

## 7. Audit
- Append-only log: actor, action, entity, id, reason, changed fields before and after, time.
- Store changed fields only, never whole files or large blobs.
- A reason is mandatory for reversals, reopening, overrides, exceptions and stock adjustments.
- Nothing financial or approval-related is ever deleted. Other records are archived.

## 8. Numbering and time
- `CV-2027-001` for projects, `Q-2027-001` for quotations. Other documents get their own prefix.
- Numbers come from a locked counter row inside the creating transaction. They are never reused, even after cancellation, and continue past 999.
- Business dates use the `Africa/Cairo` time zone. Timestamps are `timestamptz`.

## 9. Files
- All file access goes through one storage interface: `requestUpload`, `confirmUpload`, `getSignedUrl`, `archive`. The provider can be swapped without touching features.
- Private bucket, short-lived signed URLs, allow-list by type and size. Check the real type, not just the extension.
- Photos are compressed on the device to about 1600 px on the long side. A thumbnail is stored too.
- Uploads queue in IndexedDB and resume when the app is open and online. An item cannot be submitted until all its photos are confirmed on the server. Financial entries are never queued offline.
- Usage is tracked in the database. Warn at 70 percent of the configured limit, stop uploads at 90 percent.

## 10. Exports
- Excel: RTL sheets, frozen headers, filters, real number and date types, run in a Web Worker with progress and cancel.
- Embedded photos use compressed copies with a cap per file. Originals are available as a ZIP for a single project.
- Text cells starting with `=`, `+`, `-` or `@` are written as text, never as formulas.
- Audit pack: one workbook per period with entries, expenses, withdrawals, stock and projects, plus a file index.

## 11. Interface
- Arabic RTL, phone first for field staff, desktop first for accounting.
- Latin digits (123), tabular alignment, `dd/mm/yyyy`, amounts with 2 decimals and ج.م.
- Dashboard separates operations from money. Each money figure states its basis: earned, collected or available.
- "شغلي النهارده" is the default screen for each user.
- Empty states explain the next action. No sample numbers.

## 12. Phases
| Phase | Scope | Gate |
|---|---|---|
| 1A | Database foundation: users, capabilities, audit, ledger, periods, numbering | Rule tests pass |
| 1B | App shell, login, users, settings, activity log | Works on phone and desktop |
| 2 | Backup, restore, deployment | A backup restores into an empty database |
| 3 | Clients, quotations, client approvals, projects, change orders, templates, search | Quotation converts once only |
| 4 | Work items, files, pre-flight, QC, delivery records | 4 photos rejected by the database |
| 5 | Receipts, bills, custody, expenses, cheques, contractors, withdrawals, revenue posting | Worked example passes end to end |
| 6 | Pilot with real work and opening balances | Team uses it, issues fixed |
| 7 | Inventory, supplier prices, supplier claims | No double issue |
| 8 | Profit reports, closing, distribution | Withdrawals leave profit unchanged |
| 9 | Excel, audit pack, dashboard, notifications, Arabic guides | Large export stays responsive |
| Later | Equipment log, warranty tickets, capacity warnings, task dependencies | |

Until phase 7, materials are recorded as direct project cost when bought. Inventory then starts from a physical count, so nothing is counted twice.
