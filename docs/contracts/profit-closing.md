# Profit, closing, distribution contract (overnight part 4)

Migration `20261227000300_profit_closing_distribution.sql`.
Proof: `supabase/tests/database/94_profit_closing.test.sql` (70 checks), `tests/unit/accounting-pure.test.ts`.

## Profit
`profit_summary` (per month, by the period an entry was **posted** in) and `profit_lines` (the ledger lines behind it, same grouping).
The screen sums months in bigint; a range is provisional if any month in it is not closed. Every figure links to its lines.

## Closing checklist: `closing_checklist(month)` (finance.view)
Warnings only, as of now: open custody, delivered projects with no cost, pending cheques, stock vs ledger, cash below zero,
depreciation not run, asset register vs 1500.

## Distribution (periods.close)
- `finalise_distribution(request_id, month)`: month closed, not yet distributed, every earlier closed month distributed first.
- Net profit of the closed period, less retention (`company.retention_percent`, only on a profit), split by the share version
  valid on the last day of the month, `split_by_shares` (largest remainder, ties by partner order, losses the same way).
- Entry: Dr 3200 / Cr 3100 per partner (a loss is the mirror), posted in the current open period, tagged with the month.
  Snapshot in `distributions` and `distribution_shares` (share version, shares, total, amount). Sets `distribution_finalised`.
- `reverse_distribution(request_id, id, reason)`: the latest live one only. Reverses the entry and clears the flag.

## Partners
`partner_figures` (partners.view): entitlement, withdrawals, balance, available_cash as four separate figures.
Withdrawals never touch profit. `correct_partner_share(partner, date, shares, reason)` (settings.manage): same date only,
refused (`share_in_use`) while a live distribution used that version.

## Fixed assets
`fixed_assets` register (posts nothing), `set_asset_useful_life` (inactive until set, locked after the first run),
`run_depreciation(request_id, month)` Dr 6100 / Cr 1590 dated the month end, months in order, cumulative rounding so the parts add up.
`reverse_depreciation` for the latest run. View `fixed_asset_register`; check code `asset_register_difference`.
