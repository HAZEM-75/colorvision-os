import { describe, expect, it } from 'vitest';
import {
  isProvisional,
  monthsBetween,
  netFromParts,
  reportRange,
  totals,
  type SummaryRow,
} from '../../src/features/accounting/pure';
import { errorMessage } from '../../src/lib/errors';

const row = (m: string, p: Partial<SummaryRow>): SummaryRow => ({
  period_month: m,
  project_revenue: 0,
  other_income: 0,
  cost_of_sales: 0,
  stock_losses: 0,
  operating_expenses: 0,
  depreciation: 0,
  other_expenses: 0,
  net_profit: 0,
  ...p,
});

describe('profit ranges', () => {
  it('builds month, 3, 6, year and custom ranges ending at a month', () => {
    expect(reportRange('month', '2027-02-01')).toEqual({
      from: '2027-02-01',
      to: '2027-02-01',
    });
    expect(reportRange('3m', '2027-02-01')).toEqual({
      from: '2026-12-01',
      to: '2027-02-01',
    });
    expect(reportRange('6m', '2027-02-01')).toEqual({
      from: '2026-09-01',
      to: '2027-02-01',
    });
    expect(reportRange('year', '2027-05-01')).toEqual({
      from: '2027-01-01',
      to: '2027-05-01',
    });
    expect(reportRange('custom', '2027-05-01', '2026-11-01')).toEqual({
      from: '2026-11-01',
      to: '2027-05-01',
    });
  });
  it('a custom start after the end falls back to the end', () => {
    expect(reportRange('custom', '2027-05-01', '2027-08-01')).toEqual({
      from: '2027-05-01',
      to: '2027-05-01',
    });
  });
  it('lists the months across a year end', () => {
    expect(monthsBetween('2026-11-01', '2027-02-01')).toEqual([
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
      '2027-02-01',
    ]);
  });
});

describe('profit totals', () => {
  const rows = [
    row('2027-01-01', {
      project_revenue: 1000,
      cost_of_sales: 400,
      operating_expenses: 100,
      net_profit: 500,
    }),
    row('2027-02-01', {
      project_revenue: 500,
      other_income: 50,
      stock_losses: 20,
      depreciation: 30,
      other_expenses: 10,
      net_profit: 490,
    }),
    row('2026-12-01', { project_revenue: 9999, net_profit: 9999 }),
  ];
  it('sums only the months of the range, in bigint', () => {
    const t = totals(rows, '2027-01-01', '2027-02-01');
    expect(t.project_revenue).toBe(1500n);
    expect(t.net_profit).toBe(990n);
    expect(netFromParts(t)).toBe(990n);
  });
  it('sums amounts above the float safe range exactly', () => {
    const big = [
      row('2027-01-01', { net_profit: Number.MAX_SAFE_INTEGER }),
      row('2027-02-01', { net_profit: 1 }),
    ];
    expect(totals(big, '2027-01-01', '2027-02-01').net_profit).toBe(
      BigInt(Number.MAX_SAFE_INTEGER) + 1n,
    );
  });
  it('is provisional when any month of the range is not closed', () => {
    const closed = new Set(['2027-01-01']);
    expect(isProvisional('2027-01-01', '2027-01-01', closed)).toBe(false);
    expect(isProvisional('2027-01-01', '2027-02-01', closed)).toBe(true);
  });
});

describe('Arabic messages for the new rules', () => {
  const msg = (m: string) => errorMessage({ message: m });
  it('names the month that must be distributed first', () => {
    expect(
      msg('earlier_not_distributed: 2027-01 must be distributed first'),
    ).toContain('2027-01');
  });
  it.each([
    'negative_stock: x',
    'stock_already_used: x',
    'return_exceeds_issue: x',
    'share_in_use: x',
    'distribution_exists: x',
    'not_latest_distribution: x',
    'depreciation_started: x',
  ])('%s has its own message', (m) => {
    expect(msg(m)).not.toBe(msg('something unknown entirely'));
  });
});
