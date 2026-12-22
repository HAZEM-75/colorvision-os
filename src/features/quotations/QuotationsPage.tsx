import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { supabase } from '../../lib/supabase';
import { toAppError } from '../../lib/errors';
import { formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useQuery } from '../../lib/useQuery';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { FilterBar } from '../../components/FilterBar';
import { StatusBadge } from '../../components/StatusBadge';
import { TextInput, Select } from '../../components/Field';
import {
  DIVISION_LABEL,
  DIVISION_OPTIONS,
  STATE_LABEL,
  STATE_OPTIONS,
  STATE_TONE,
} from './labels';
import { ExportButton } from '../exports/ExportButton';

export type QuotationRow = {
  id: string;
  quotation_number: string;
  client_id: string;
  client_name: string;
  division: string;
  state: string;
  title: string;
  total: number | string;
  valid_until: string | null;
  validity_passed: boolean;
  updated_at: string;
  version_no: number;
};
const PAGE = 20;

export function QuotationsPage() {
  const nav = useNavigate();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  const [division, setDivision] = useState('');
  const [page, setPage] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(text.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [text]);

  const build = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- rpc names are checked by the contract
    let b = (supabase.rpc as any)(
      'search_quotations',
      { p_query: q || null },
      { count: 'exact' },
    );
    if (state) b = b.eq('state', state);
    if (division) b = b.eq('division', division);
    return b.order('updated_at', { ascending: false });
  };
  const res = useQuery(async () => {
    const r = await build().range(page * PAGE, page * PAGE + PAGE - 1);
    if (r.error) throw toAppError(r.error);
    return { rows: r.data as QuotationRow[], count: (r.count ?? 0) as number };
  }, [q, state, division, page]);

  const rows = res.data?.rows ?? [];
  return (
    <>
      <PageHeader
        title="عروض الأسعار"
        actions={
          <>
            <ExportButton
              title="عروض الأسعار"
              build={build}
              columns={[
                { key: 'quotation_number', header: 'الرقم' },
                { key: 'client_name', header: 'العميل' },
                { key: 'division', header: 'القسم' },
                { key: 'title', header: 'العنوان' },
                { key: 'state', header: 'الحالة' },
                { key: 'total', header: 'الإجمالي', type: 'money' },
                { key: 'updated_at', header: 'آخر تحديث', type: 'date' },
              ]}
              map={(r) => ({
                ...r,
                division: DIVISION_LABEL[String(r.division)] ?? r.division,
                state: STATE_LABEL[String(r.state)] ?? r.state,
              })}
            />
            <Link
              to="/quotations/new"
              className="inline-flex min-h-10 items-center rounded-ctl bg-brand px-4 py-2 text-sm font-semibold text-on-brand hover:bg-brand-hover"
            >
              عرض سعر جديد
            </Link>
          </>
        }
      />
      <FilterBar
        onReset={() => {
          setText('');
          setState('');
          setDivision('');
          setPage(0);
        }}
      >
        <TextInput
          label="بحث"
          value={text}
          onChange={setText}
          hint="رقم العرض أو اسم العميل أو العنوان"
        />
        <Select
          label="الحالة"
          value={state}
          placeholder="الكل"
          options={STATE_OPTIONS}
          onChange={(v) => {
            setState(v);
            setPage(0);
          }}
        />
        <Select
          label="القسم"
          value={division}
          placeholder="الكل"
          options={DIVISION_OPTIONS}
          onChange={(v) => {
            setDivision(v);
            setPage(0);
          }}
        />
      </FilterBar>
      <DataTable
        columns={[
          {
            key: 'n',
            header: 'الرقم',
            render: (r) => (
              <Link
                to={`/quotations/${r.id}`}
                className="ltr font-semibold text-brand underline"
              >
                {r.quotation_number}
              </Link>
            ),
          },
          { key: 'c', header: 'العميل', render: (r) => r.client_name },
          {
            key: 'd',
            header: 'القسم',
            render: (r) => DIVISION_LABEL[r.division] ?? r.division,
          },
          { key: 't', header: 'العنوان', render: (r) => r.title },
          {
            key: 's',
            header: 'الحالة',
            render: (r) => (
              <StatusBadge tone={STATE_TONE[r.state] ?? 'neutral'}>
                {STATE_LABEL[r.state] ?? r.state}
              </StatusBadge>
            ),
          },
          {
            key: 'm',
            header: 'الإجمالي',
            numeric: true,
            render: (r) => formatMoney(BigInt(r.total)),
          },
          {
            key: 'v',
            header: 'الصلاحية',
            render: (r) => (
              <span className="flex flex-wrap items-center gap-1">
                {formatDate(r.valid_until) || '—'}
                {r.validity_passed && (
                  <StatusBadge tone="warn">انتهت المدة</StatusBadge>
                )}
              </span>
            ),
          },
          {
            key: 'u',
            header: 'آخر تحديث',
            render: (r) => formatDate(r.updated_at),
          },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={res.loading}
        error={res.error ?? undefined}
        onRetry={res.reload}
        emptyTitle={
          q || state || division
            ? 'مفيش عروض مطابقة للفلاتر'
            : 'لسه مفيش عروض أسعار'
        }
        emptyHint={
          q || state || division
            ? 'جرّب تمسح الفلاتر'
            : 'ابدأ بعرض سعر جديد لعميل موجود'
        }
        page={page}
        pageSize={PAGE}
        total={res.data?.count ?? 0}
        onPageChange={setPage}
        onRowClick={(r) => nav(`/quotations/${r.id}`)}
      />
    </>
  );
}
