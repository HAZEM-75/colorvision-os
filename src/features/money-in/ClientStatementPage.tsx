import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useQuery } from '../../lib/useQuery';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { ExportButton } from '../exports/ExportButton';
import { big } from './shared';

const PAGE = 50;
type Row = {
  seq: number;
  entry_id: string;
  entry_date: string;
  entry_number: string;
  description: string | null;
  amount: number | null;
  balance: number | null;
};

export function ClientStatementPage() {
  const { id = '' } = useParams();
  const [page, setPage] = useState(0);
  const client = useQuery(
    () =>
      unwrap<{ name: string }>(
        supabase.from('clients_list').select('name').eq('id', id).single(),
      ),
    [id],
  );
  const build = () =>
    supabase
      .from('party_statement')
      .select(
        'seq,entry_id,entry_date,entry_number,description,amount,balance',
        {
          count: 'exact',
        },
      )
      .eq('party_type', 'client')
      .eq('party_id', id)
      .order('entry_date')
      .order('seq');
  const res = useQuery(async () => {
    const { data, count, error } = await build().range(
      page * PAGE,
      page * PAGE + PAGE - 1,
    );
    if (error) throw error;
    return { rows: (data ?? []) as Row[], total: count ?? 0 };
  }, [id, page]);
  const money = (n: number | null) =>
    n === null ? '—' : <span className="ltr">{formatMoney(big(n))}</span>;
  return (
    <>
      <PageHeader
        title={`كشف حساب ${client.data?.name ?? ''}`}
        subtitle="الرصيد الموجب = العميل مدين للشركة. الشيك اللي لسه ما اتحصّلش محسوب كمدفوع في الكشف."
        actions={
          <>
            <ExportButton
              title={`كشف حساب ${client.data?.name ?? ''}`}
              build={build}
              columns={[
                { key: 'entry_date', header: 'التاريخ', type: 'date' },
                { key: 'entry_number', header: 'القيد' },
                { key: 'description', header: 'البيان' },
                { key: 'amount', header: 'المبلغ', type: 'money' },
                { key: 'balance', header: 'الرصيد', type: 'money' },
              ]}
            />
            <Link className="text-brand underline" to={`/clients/${id}`}>
              رجوع لصفحة العميل
            </Link>
          </>
        }
      />
      <DataTable
        columns={[
          {
            key: 'd',
            header: 'التاريخ',
            render: (r) => formatDate(r.entry_date),
          },
          {
            key: 'n',
            header: 'القيد',
            render: (r) => <span className="ltr">{r.entry_number}</span>,
          },
          { key: 't', header: 'البيان', render: (r) => r.description ?? '—' },
          {
            key: 'a',
            header: 'الحركة',
            numeric: true,
            render: (r) => money(r.amount),
          },
          {
            key: 'b',
            header: 'الرصيد',
            numeric: true,
            render: (r) => money(r.balance),
          },
        ]}
        rows={res.data?.rows ?? []}
        rowKey={(r) => String(r.seq)}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle="مفيش حركات (أو مفيش صلاحية عرض الحسابات)"
        page={page}
        pageSize={PAGE}
        total={res.data?.total ?? 0}
        onPageChange={setPage}
      />
    </>
  );
}
