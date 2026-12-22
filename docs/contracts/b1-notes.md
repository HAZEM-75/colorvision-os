# B1 notes: decisions (projects, change orders, templates, search)

1. Lifecycle moves: active to any of the other three. Completed and closed_with_exception can be reopened with a reason, and cancelled is final. SPEC lists the states but not the moves. **Owner to confirm.**
2. Reopening from `closed_with_exception` needs `project.close_exception` too. Cancelling needs only a reason, as in SPEC.
3. `completed` has no conditions yet, because delivery and finance do not exist. Pending change orders do not block it. Batch B must add its checks.
4. Change orders can be created or approved only while the project is active. Rejecting is always possible.
5. A change order amount may be negative (scope reduction) or 0. An approval that takes the contract value below zero is refused.
6. A pending change order cannot be edited, so what the client approves is what was written. Correct it by rejecting and creating another.
7. One approval per change order is also enforced by a unique index on `client_approvals`.
8. The contract can be written only while its quotation is `accepted`, that is inside the conversion. `converted` is final, so the contract is frozen even for the table owner.
9. The project keeps its own editable title and description. The contract keeps the approved ones.
10. Conversion copies the coordinator (`assigned_to`) and the designer. The quotation's internal notes are not copied.
11. A quotation of an archived client can still be converted, as running quotations continue.
12. `update_project` was added because the deadline, priority and assigned employees had no other way in.
13. Not included from the brief: order type and services (the contract lines cover them), reviewers, suppliers, contractors, files (batch B).
14. Contract lines have no audit rows: they are an immutable copy of an immutable version. The contract header is audited.
15. Template prices keep a required `price_date`. Applying templates is batch B.
16. Search scans three small lists without a dedicated index. Revisit it if a search takes over 200 ms.
17. `journal_lines` foreign keys were added fully validated, since no real entries exist. They do not check that the client of a line owns its project, so batch B posting functions must take the client from the project.
18. Tests 02 and 05 got one client, quotation and project as fixtures for those foreign keys. No assertion changed.
