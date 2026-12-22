import { Link } from 'react-router';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { unwrap } from '../../lib/rpc';
import { supabase } from '../../lib/supabase';
import { useQuery } from '../../lib/useQuery';
import { fm } from './labels';
import { ListTable, NewDocButtons, WithLookups } from './ui';

export function CustodyPage() {
  const res = useQuery(
    async () =>
      unwrap(
        supabase.from('custody_balances').select('*').order('employee_name'),
      ),
    [],
  );
  return (
    <WithLookups>
      {(lk) => (
        <>
          <PageHeader
            title="العهد"
            subtitle="الرصيد الموجب = فلوس مع الموظف لسه ما اتسوتش."
          />
          <div className="mb-4">
            <NewDocButtons
              keys={['give_custody', 'settle_custody']}
              lk={lk}
              onDone={res.reload}
            />
          </div>
          <ListTable
            rows={res.data ?? []}
            rowKey={(r) => r.employee_id}
            loading={res.loading}
            error={res.error}
            onRetry={res.reload}
            empty="مفيش عهد"
            columns={[
              {
                key: 'n',
                header: 'الموظف',
                render: (r) => (
                  <Link
                    className="font-semibold text-brand"
                    to={`/money/statement/employee/${r.employee_id}`}
                  >
                    {r.employee_name}
                  </Link>
                ),
              },
              {
                key: 'b',
                header: 'رصيد العهدة',
                numeric: true,
                render: (r) => fm(r.balance),
              },
            ]}
          />
        </>
      )}
    </WithLookups>
  );
}

export function PartnersMoneyPage() {
  return (
    <WithLookups>
      {(lk) => (
        <>
          <PageHeader title="الشركاء: رأس المال والسحوبات" />
          <div className="mb-4">
            <NewDocButtons
              keys={['capital', 'withdrawal']}
              lk={lk}
              onDone={() => {}}
            />
          </div>
          <ul className="rounded-card border border-line bg-surface">
            {lk.partners.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between border-b border-line p-3 last:border-0"
              >
                <span className="font-semibold">
                  {p.label}{' '}
                  {!p.active && <StatusBadge tone="danger">موقوف</StatusBadge>}
                </span>
                <Link
                  className="text-brand"
                  to={`/money/statement/partner/${p.id}`}
                >
                  كشف الحساب
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </WithLookups>
  );
}

export function CashAccountsPage() {
  const res = useQuery(
    async () =>
      unwrap(supabase.from('cash_account_balances').select('*').order('name')),
    [],
  );
  return (
    <WithLookups>
      {(lk) => (
        <>
          <PageHeader title="الخزن والحسابات" />
          <div className="mb-4">
            <NewDocButtons keys={['transfer']} lk={lk} onDone={res.reload} />
          </div>
          <ListTable
            rows={res.data ?? []}
            rowKey={(r) => r.cash_account_id}
            loading={res.loading}
            error={res.error}
            onRetry={res.reload}
            empty="مفيش حسابات"
            columns={[
              {
                key: 'n',
                header: 'الحساب',
                render: (r) => (
                  <span>
                    {r.name}{' '}
                    {!r.is_active && (
                      <StatusBadge tone="danger">موقوف</StatusBadge>
                    )}
                  </span>
                ),
              },
              {
                key: 'b',
                header: 'الرصيد',
                numeric: true,
                render: (r) => fm(r.balance),
              },
            ]}
          />
        </>
      )}
    </WithLookups>
  );
}
