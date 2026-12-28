# Inventory contract (overnight part 3)

Migration `20261227000200_inventory.sql`. Proof: `supabase/tests/database/92_inventory.test.sql` (95 checks),
`93_inventory_random.test.sql` (400 random steps, invariants after each), `tests/concurrency/inventory.test.ts`,
`tests/unit/inventory-pure.test.ts`.

## Tables
`materials`, `material_units` (factor to the base unit), `stock_levels` (quantity, value; one row per material),
`stock_movements` (append-only; signed quantity and value; quantity_after and value_after), `supplier_claims`.
No UPDATE or DELETE on movements. Browser roles can only select.

## Rules
- Quantities are `numeric(,3)` in the **base unit**; money is bigint piasters. Units convert on the way in.
- Purchase: a `stock` line (material, quantity, unit) on a supplier bill or expense. Dr 1200, Cr 2000 or cash.
- Issue to an active project: Dr 1150 (that project) / Cr 1200 at the moving average, then the project is reconciled.
- Return: Dr 1200 / Cr 1150 at the cost of the issue it comes from. Waste: project, else 5100 with a reason.
- Count (`inventory.adjust` + reason): difference to 5100. Found stock with none on the books needs an explicit value.
- Never negative: `negative_stock`. Zero quantity means zero value. 1200 always equals the sum of `stock_levels.value` (view `stock_ledger_check`, difference 0).
- Reversing a purchase or an opening document reverses its movements, unless stock from it was issued: `stock_already_used`.
- Opening balances: line kind `stock` (material_id, quantity, amount = total value) posts 1200 and an opening movement.
- Every write takes `p_request_id`; the movement id is the claimed result id, so a retry returns the same movement.

## Functions (all security definer, search_path empty, revoked from public and anon)
`upsert_material`, `set_material_unit`, `issue_stock`, `return_stock`, `waste_stock`, `adjust_stock`, `transfer_stock`,
`create_supplier_claim`, `close_supplier_claim`. Views: `material_stock`, `material_recent_prices`, `stock_ledger_check`.

## Not built
Stock by place, reservations, claims in the ledger. See `docs/QUESTIONS.md`.
