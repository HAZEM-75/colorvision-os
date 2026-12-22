# A3 notes: decisions (clients and quotations)

1. Rounding: each line is exact in numeric and rounded half up to the piaster once. The subtotal is the sum of rounded lines. The discount is rounded once on the subtotal.
2. Line totals, discount, total and margin are generated columns, so no code path can store a different value.
3. Dimensions are metres (4 decimals), quantity has 3 decimals, percents 2. Extra decimals are refused instead of being rounded silently.
4. The brief lists one contact name and two phones per client, so they are columns on `clients`. There is no contacts table.
5. The setup or trip charge is an ordinary line marked `is_setup_charge`. SPEC names it as a division rule, so a missing or lower charge is a third warning (`setup_charge_below_minimum`).
6. Expected cost is entered per whole line and is required (0 must be explicit), so a forgotten cost does not look like a 100% margin.
7. Warnings and their reason are stored on the version when it is sent, so later rule changes do not alter history. Each new version needs its own reason.
8. SPEC lists the quotation states but not the moves. Internal review is optional: a draft can be sent directly. **Owner to confirm**, because making it mandatory is an approval rule.
9. A new version can be made only from `sent` or `revision_requested`. `rejected` and `expired` are final. Expiry is a manual action.
10. Client, division and request date are locked after the first send. Employees can still be reassigned while a new version is being prepared.
11. Approval channels are `whatsapp`, `phone`, `email`, `in_person`, `other`. SPEC does not list them.
12. An approval is append-only and points to the quotation. `quotations.accepted_version_id` names the approved version. Batch B must relax the trigger if proof is to be attached later.
13. An archived client gets no new quotations, but quotations already running can be finished.
14. Quotation lines have no audit rows because every draft save replaces them. Versions, with their totals, are audited, and sent lines are frozen.
15. Titles, descriptions and notes belong to the version, so what the client saw is frozen with it.
16. Known limit: two users editing the same draft overwrite each other (last save wins), and a send freezes the last saved content.
17. Known limit: an abandoned draft has no "cancel" state in SPEC, so it stays in the list.
18. Taxes are not calculated, since VAT is off.
