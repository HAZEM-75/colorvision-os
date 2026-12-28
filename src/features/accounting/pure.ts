/** Pure helpers for the profit report and the closing screens. Months are 'YYYY-MM-01' strings. */
export type RangeKind = 'month' | '3m' | '6m' | 'year' | 'custom';

const pad = (n: number) => String(n).padStart(2, '0');
export const monthStart = (y: number, m: number) => `${y}-${pad(m)}-01`;

/** Months [from..to] inclusive, as 'YYYY-MM-01'. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const ey = Number(to.slice(0, 4));
  const em = Number(to.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) {
    out.push(monthStart(y, m));
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** The report range ending at a month: one month, 3, 6, the calendar year so far, or a custom pair. */
export function reportRange(
  kind: RangeKind,
  end: string,
  customFrom?: string,
): { from: string; to: string } {
  const y = Number(end.slice(0, 4));
  const m = Number(end.slice(5, 7));
  const back = (n: number) => {
    const i = y * 12 + (m - 1) - (n - 1);
    return monthStart(Math.floor(i / 12), (i % 12) + 1);
  };
  switch (kind) {
    case 'month':
      return { from: end, to: end };
    case '3m':
      return { from: back(3), to: end };
    case '6m':
      return { from: back(6), to: end };
    case 'year':
      return { from: monthStart(y, 1), to: end };
    default:
      return {
        from: customFrom && customFrom <= end ? customFrom : end,
        to: end,
      };
  }
}

export type SummaryRow = {
  period_month: string;
  project_revenue: number;
  other_income: number;
  cost_of_sales: number;
  stock_losses: number;
  operating_expenses: number;
  depreciation: number;
  other_expenses: number;
  net_profit: number;
};
export const FIELDS = [
  'project_revenue',
  'other_income',
  'cost_of_sales',
  'stock_losses',
  'operating_expenses',
  'depreciation',
  'other_expenses',
  'net_profit',
] as const;
export type Totals = Record<(typeof FIELDS)[number], bigint>;

/** Sums the monthly rows of a range in bigint (piasters), so no float ever touches money. */
export function totals(rows: SummaryRow[], from: string, to: string): Totals {
  const t = Object.fromEntries(FIELDS.map((f) => [f, 0n])) as Totals;
  for (const r of rows) {
    if (r.period_month < from || r.period_month > to) continue;
    for (const f of FIELDS) t[f] += BigInt(r[f]);
  }
  return t;
}

/** Revenue and other income less every cost line. Equals net_profit when the ledger and the summary agree. */
export const netFromParts = (t: Totals) =>
  t.project_revenue +
  t.other_income -
  t.cost_of_sales -
  t.stock_losses -
  t.operating_expenses -
  t.depreciation -
  t.other_expenses;

/** A range is provisional when any of its months is not closed. */
export const isProvisional = (from: string, to: string, closed: Set<string>) =>
  monthsBetween(from, to).some((m) => !closed.has(m));

/** The account codes behind each figure, for opening its entries. */
export const ACCOUNTS: Record<string, string[]> = {
  project_revenue: ['4000'],
  other_income: ['4100'],
  cost_of_sales: ['5000'],
  stock_losses: ['5100'],
  operating_expenses: ['6000'],
  depreciation: ['6100'],
  other_expenses: ['7000'],
};

export const CHECK_LABEL: Record<string, string> = {
  open_custody: 'عهد مفتوحة مع موظفين',
  delivered_no_cost: 'مشاريع اتسلمت من غير أي تكلفة',
  pending_cheques: 'شيكات لسه ما اتصرفتش',
  stock_difference: 'فرق بين المخزون والدفاتر',
  negative_cash: 'خزن أو حسابات رصيدها بالسالب',
  depreciation_not_run: 'أصول لسه ما اتحسبش إهلاكها للشهر',
  asset_register_difference: 'فرق بين سجل الأصول وحساب الأصول الثابتة',
};
