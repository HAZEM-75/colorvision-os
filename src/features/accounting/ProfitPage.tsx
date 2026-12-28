import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useQuery } from '../../lib/useQuery';
import { Button } from '../../components/Button';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { Select, TextInput } from '../../components/Field';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import {
  ACCOUNTS,
  isProvisional,
  netFromParts,
  reportRange,
  totals,
  type RangeKind,
  type SummaryRow,
} from './pure';

const M = (n: bigint | number) => formatMoney(BigInt(n));
const thisMonth = () => {
  const d = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
  return `${d.slice(0, 7)}-01`;
};

const ROWS: {
  key: keyof ReturnType<typeof totals>;
  label: string;
  sign: 1 | -1;
}[] = [
  { key: 'project_revenue', label: 'إيراد المشاريع', sign: 1 },
  { key: 'cost_of_sales', label: 'تكلفة المبيعات', sign: -1 },
  { key: 'operating_expenses', label: 'مصروفات التشغيل', sign: -1 },
  { key: 'other_income', label: 'إيرادات أخرى', sign: 1 },
  { key: 'stock_losses', label: 'خسائر المخزون', sign: -1 },
  { key: 'depreciation', label: 'الإهلاك', sign: -1 },
  { key: 'other_expenses', label: 'مصروفات أخرى', sign: -1 },
];

export function ProfitPage() {
  const [kind, setKind] = useState<RangeKind>('month');
  const [end, setEnd] = useState(thisMonth().slice(0, 7));
  const [start, setStart] = useState(thisMonth().slice(0, 7));
  const res = useQuery(async () => {
    const [rows, periods] = await Promise.all([
      unwrap<SummaryRow[]>(supabase.from('profit_summary').select('*')),
      unwrap<{ period_month: string }[]>(
        supabase
          .from('accounting_periods')
          .select('period_month')
          .eq('state', 'closed'),
      ),
    ]);
    return { rows, closed: new Set(periods.map((p) => p.period_month)) };
  }, []);
  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return <ErrorState message={res.error ?? ''} onRetry={res.reload} />;
  const { from, to } = reportRange(kind, `${end}-01`, `${start}-01`);
  const t = totals(res.data.rows, from, to);
  const provisional = isProvisional(from, to, res.data.closed);
  const mismatch = netFromParts(t) !== t.net_profit;
  const link = (accounts?: string[]) =>
    `/reports/profit/entries?from=${from}&to=${to}${accounts ? `&accounts=${accounts.join(',')}` : ''}`;
  return (
    <>
      <PageHeader
        title="تقرير الأرباح"
        subtitle="كل رقم بيفتح القيود اللي طلّعته. الشهر المقفول نهائي، والمفتوح مؤقت."
      />
      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <Select
          label="الفترة"
          value={kind}
          onChange={(v) => setKind(v as RangeKind)}
          options={[
            { value: 'month', label: 'شهر' },
            { value: '3m', label: '3 شهور' },
            { value: '6m', label: '6 شهور' },
            { value: 'year', label: 'السنة لحد الشهر ده' },
            { value: 'custom', label: 'فترة مخصصة' },
          ]}
        />
        {kind === 'custom' && (
          <TextInput
            label="من شهر"
            type="month"
            value={start}
            onChange={setStart}
            ltr
          />
        )}
        <TextInput
          label={kind === 'custom' ? 'إلى شهر' : 'الشهر الأخير'}
          type="month"
          value={end}
          onChange={setEnd}
          ltr
        />
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="ltr">
          {from.slice(0, 7)} → {to.slice(0, 7)}
        </span>
        {provisional ? (
          <StatusBadge tone="warn">مؤقت</StatusBadge>
        ) : (
          <StatusBadge tone="ok">نهائي</StatusBadge>
        )}
      </div>
      <div className="max-w-full overflow-x-auto rounded-card border border-line bg-surface">
        <table className="w-full text-sm">
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.key} className="border-b border-line">
                <td className="p-2">{r.label}</td>
                <td className="ltr p-2 text-end">
                  <Link
                    className="text-brand underline"
                    to={link(ACCOUNTS[r.key])}
                  >
                    {r.sign < 0 ? '−' : ''}
                    {M(t[r.key])}
                  </Link>
                </td>
              </tr>
            ))}
            <tr className="font-bold">
              <td className="p-2">صافي الربح</td>
              <td className="ltr p-2 text-end">
                <Link className="text-brand underline" to={link()}>
                  {M(t.net_profit)}
                </Link>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {mismatch && (
        <p
          role="alert"
          className="mt-2 rounded-ctl bg-danger-soft p-2 text-sm text-danger"
        >
          مجموع البنود مش بيساوي الصافي. ده خلل لازم يتبلّغ عنه.
        </p>
      )}
    </>
  );
}

type Line = {
  entry_id: string;
  entry_number: string;
  entry_date: string;
  relates_to_month: string | null;
  description: string | null;
  source_type: string | null;
  account_code: string;
  amount: number;
};
const LIMIT = 500;

export function ProfitEntriesPage() {
  const [sp] = useSearchParams();
  const from = sp.get('from') ?? '';
  const to = sp.get('to') ?? '';
  const accounts = (sp.get('accounts') ?? '').split(',').filter(Boolean);
  const res = useQuery(async () => {
    let q = supabase
      .from('profit_lines')
      .select(
        'entry_id,entry_number,entry_date,relates_to_month,description,source_type,account_code,amount',
      )
      .gte('period_month', from)
      .lte('period_month', to)
      .order('entry_date', { ascending: false })
      .order('entry_number', { ascending: false })
      .limit(LIMIT + 1);
    if (accounts.length) q = q.in('account_code', accounts);
    return unwrap<Line[]>(q);
  }, [from, to, sp.get('accounts')]);
  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return <ErrorState message={res.error ?? ''} onRetry={res.reload} />;
  const rows = res.data.slice(0, LIMIT);
  const sum = rows.reduce((s, r) => s + BigInt(r.amount), 0n);
  return (
    <>
      <PageHeader
        title="قيود الفترة"
        subtitle={`${from.slice(0, 7)} → ${to.slice(0, 7)}${accounts.length ? ` · حسابات ${accounts.join('، ')}` : ''}`}
        actions={
          <Link to="/reports/profit">
            <Button variant="secondary">رجوع للتقرير</Button>
          </Link>
        }
      />
      {rows.length === 0 ? (
        <EmptyState title="مفيش قيود في الفترة دي" />
      ) : (
        <>
          <div className="max-w-full overflow-x-auto rounded-card border border-line bg-surface">
            <table className="w-full min-w-max text-sm">
              <thead className="bg-bg text-muted">
                <tr>
                  {[
                    'القيد',
                    'التاريخ',
                    'الحساب',
                    'البيان',
                    'المصدر',
                    'المبلغ (دائن − مدين)',
                  ].map((h) => (
                    <th key={h} className="p-2 text-start">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr
                    key={`${r.entry_id}-${i}`}
                    className="border-t border-line"
                  >
                    <td className="ltr p-2">{r.entry_number}</td>
                    <td className="p-2">
                      {formatDate(r.entry_date)}
                      {r.relates_to_month && (
                        <span className="ms-1 text-xs text-muted">
                          (شهر {r.relates_to_month.slice(0, 7)})
                        </span>
                      )}
                    </td>
                    <td className="ltr p-2">{r.account_code}</td>
                    <td className="p-2">{r.description}</td>
                    <td className="p-2">{r.source_type ?? ''}</td>
                    <td className="ltr p-2">{M(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-sm">
            المجموع: <strong className="ltr">{M(sum)}</strong>
            {res.data.length > LIMIT && ` (أول ${LIMIT} قيد بس)`}
          </p>
        </>
      )}
    </>
  );
}
