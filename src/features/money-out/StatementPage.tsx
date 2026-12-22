import { useParams } from 'react-router';
import { PageHeader } from '../../components/PageHeader';
import { formatDate } from '../../lib/dates';
import { unwrap } from '../../lib/rpc';
import { supabase } from '../../lib/supabase';
import { useQuery } from '../../lib/useQuery';
import { ExportButton } from '../exports/ExportButton';
import { fm } from './labels';
import { ListTable, WithLookups } from './ui';
import { nameIn, type Lookups } from './lookups';

type Row = {
  seq: number;
  entry_id: string;
  entry_date: string;
  entry_number: string;
  description: string | null;
  source_type: string | null;
  amount: number | null;
  balance: number | null;
};
const LISTS: Record<string, keyof Lookups> = {
  supplier: 'suppliers',
  contractor: 'contractors',
  employee: 'employees',
  partner: 'partners',
};
const SIGN: Record<string, string> = {
  supplier: 'موجب = الشركة مدينة للمورد',
  contractor: 'موجب = الشركة مدينة للمقاول',
  employee: 'موجب = العهدة مع الموظف',
  partner: 'موجب = الشركة مدينة للشريك',
};

function useStatement(type: string, id: string) {
  return useQuery(
    async () =>
      unwrap(
        supabase
          .from('party_statement')
          .select(
            'seq,entry_id,entry_date,entry_number,description,source_type,amount,balance',
          )
          .eq('party_type', type)
          .eq('party_id', id)
          .order('entry_date')
          .order('seq'),
      ) as Promise<Row[]>,
    [type, id],
  );
}

function Table({ type, id }: { type: string; id: string }) {
  const q = useStatement(type, id);
  return (
    <ListTable
      rows={q.data ?? []}
      rowKey={(r) => String(r.seq)}
      loading={q.loading}
      error={q.error}
      onRetry={q.reload}
      empty="مفيش حركة"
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
        { key: 'x', header: 'البيان', render: (r) => r.description ?? '—' },
        {
          key: 'a',
          header: 'المبلغ',
          numeric: true,
          render: (r) => fm(r.amount),
        },
        {
          key: 'b',
          header: 'الرصيد',
          numeric: true,
          render: (r) => fm(r.balance),
        },
      ]}
    />
  );
}

/** Partner: entitlement, withdrawals and balance as separate figures, from the 3100 statement. */
function PartnerSummary({ id }: { id: string }) {
  const q = useStatement('partner', id);
  const rows = q.data ?? [];
  const sum = (f: (r: Row) => boolean) =>
    rows.filter(f).reduce((s, r) => s + BigInt(r.amount ?? 0), 0n);
  const isW = (r: Row) => r.source_type === 'partner_withdrawal';
  const last = rows.at(-1)?.balance ?? 0;
  return (
    <dl className="mb-4 grid grid-cols-3 gap-3 text-sm">
      <div>
        <dt className="text-muted">الاستحقاق (أرباح)</dt>
        <dd className="font-bold">{fm(Number(sum((r) => !isW(r))))}</dd>
      </div>
      <div>
        <dt className="text-muted">السحوبات</dt>
        <dd className="font-bold">{fm(Number(sum(isW)))}</dd>
      </div>
      <div>
        <dt className="text-muted">الرصيد</dt>
        <dd className="font-bold">{fm(last)}</dd>
      </div>
    </dl>
  );
}

/** /money/statement/:type/:id for supplier, contractor, employee (custody) and partner. */
export function StatementPage() {
  const { type = '', id = '' } = useParams();
  return (
    <WithLookups>
      {(lk) => (
        <>
          <PageHeader
            title={`كشف حساب: ${nameIn(lk[LISTS[type] ?? 'suppliers'], id)}`}
            subtitle={SIGN[type]}
            actions={
              <ExportButton
                title={`كشف حساب ${nameIn(lk[LISTS[type] ?? 'suppliers'], id)}`}
                build={() =>
                  supabase
                    .from('party_statement')
                    .select(
                      'seq,entry_date,entry_number,description,amount,balance',
                    )
                    .eq('party_type', type)
                    .eq('party_id', id)
                    .order('entry_date')
                    .order('seq')
                }
                columns={[
                  { key: 'entry_date', header: 'التاريخ', type: 'date' },
                  { key: 'entry_number', header: 'القيد' },
                  { key: 'description', header: 'البيان' },
                  { key: 'amount', header: 'المبلغ', type: 'money' },
                  { key: 'balance', header: 'الرصيد', type: 'money' },
                ]}
              />
            }
          />
          {type === 'partner' && <PartnerSummary id={id} />}
          <Table type={type} id={id} />
          {type === 'partner' && (
            <>
              <h2 className="mb-2 mt-6 text-lg font-bold">رأس المال</h2>
              <Table type="partner_capital" id={id} />
            </>
          )}
        </>
      )}
    </WithLookups>
  );
}
