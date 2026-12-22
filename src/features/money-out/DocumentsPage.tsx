import { useState } from 'react';
import { Button } from '../../components/Button';
import { DataTable } from '../../components/DataTable';
import { DateField, Select, TextInput } from '../../components/Field';
import { FilterBar } from '../../components/FilterBar';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../lib/auth';
import { formatDate } from '../../lib/dates';
import { supabase } from '../../lib/supabase';
import { useQuery } from '../../lib/useQuery';
import { type FormKey } from './forms';
import { DOC_TYPE_AR, METHOD_AR, fm } from './labels';
import { nameIn, type Lookups } from './lookups';
import { NewDocButtons, ReverseDialog, WithLookups } from './ui';
import { ExportButton } from '../exports/ExportButton';

const PAGE = 25;
const ALL: FormKey[] = [
  'bill',
  'payment',
  'advance',
  'apply_advance',
  'expense',
  'other_income',
  'transfer',
];

function party(d: Record<string, string | null>, lk: Lookups) {
  if (d.supplier_id) return nameIn(lk.suppliers, d.supplier_id);
  if (d.contractor_id) return nameIn(lk.contractors, d.contractor_id);
  if (d.employee_id) return nameIn(lk.employees, d.employee_id);
  if (d.partner_id) return nameIn(lk.partners, d.partner_id);
  if (d.agreement_id) return nameIn(lk.agreements, d.agreement_id);
  return '—';
}

/** One list of every money document with a type filter; reverse from here. */
export function DocumentsPage() {
  const { can } = useAuth();
  const [type, setType] = useState('');
  const [state, setState] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [rev, setRev] = useState<{ id: string; label: string } | null>(null);
  const build = () => {
    let query = supabase
      .from('money_documents')
      .select('*', { count: 'exact' })
      .order('document_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (type) query = query.eq('doc_type', type);
    if (state) query = query.eq('state', state);
    if (from) query = query.gte('document_date', from);
    if (to) query = query.lte('document_date', to);
    if (q.trim()) query = query.ilike('doc_number', `%${q.trim()}%`);
    return query;
  };
  const res = useQuery(async () => {
    const { data, count, error } = await build().range(
      page * PAGE,
      page * PAGE + PAGE - 1,
    );
    if (error) throw error;
    return { rows: data ?? [], count: count ?? 0 };
  }, [type, state, from, to, q, page]);
  const reset = (f: () => void) => {
    f();
    setPage(0);
  };
  return (
    <WithLookups>
      {(lk) => (
        <>
          <PageHeader
            title="مستندات الفلوس"
            actions={
              <ExportButton
                title="مستندات الفلوس"
                build={build}
                columns={[
                  { key: 'doc_number', header: 'الرقم' },
                  { key: 'doc_type', header: 'النوع' },
                  { key: 'document_date', header: 'التاريخ', type: 'date' },
                  { key: 'party', header: 'الطرف' },
                  { key: 'amount', header: 'المبلغ', type: 'money' },
                  { key: 'method', header: 'الطريقة' },
                  { key: 'state', header: 'الحالة' },
                ]}
                map={(r) => ({
                  ...r,
                  doc_type: DOC_TYPE_AR[String(r.doc_type)] ?? r.doc_type,
                  party: party(r as Record<string, string | null>, lk),
                  method: METHOD_AR[String(r.method ?? '')] ?? '',
                  state: r.state === 'reversed' ? 'معكوس' : 'مسجّل',
                })}
              />
            }
          />
          <div className="mb-4">
            <NewDocButtons keys={ALL} lk={lk} onDone={res.reload} />
          </div>
          <FilterBar
            onReset={() => {
              setType('');
              setState('');
              setFrom('');
              setTo('');
              setQ('');
              setPage(0);
            }}
          >
            <Select
              label="النوع"
              value={type}
              onChange={(v) => reset(() => setType(v))}
              placeholder="الكل"
              options={Object.entries(DOC_TYPE_AR).map(([value, label]) => ({
                value,
                label,
              }))}
            />
            <Select
              label="الحالة"
              value={state}
              onChange={(v) => reset(() => setState(v))}
              placeholder="الكل"
              options={[
                { value: 'posted', label: 'مسجّل' },
                { value: 'reversed', label: 'معكوس' },
              ]}
            />
            <DateField
              label="من"
              value={from}
              onChange={(v) => reset(() => setFrom(v))}
            />
            <DateField
              label="إلى"
              value={to}
              onChange={(v) => reset(() => setTo(v))}
            />
            <TextInput
              label="رقم المستند"
              ltr
              value={q}
              onChange={(v) => reset(() => setQ(v))}
            />
          </FilterBar>
          <DataTable
            rows={res.data?.rows ?? []}
            rowKey={(r) => r.id}
            loading={res.loading}
            error={res.error}
            onRetry={res.reload}
            emptyTitle="مفيش مستندات"
            page={page}
            pageSize={PAGE}
            total={res.data?.count ?? 0}
            onPageChange={setPage}
            columns={[
              {
                key: 'n',
                header: 'الرقم',
                render: (r) => <span className="ltr">{r.doc_number}</span>,
              },
              {
                key: 't',
                header: 'النوع',
                render: (r) => DOC_TYPE_AR[r.doc_type] ?? r.doc_type,
              },
              {
                key: 'd',
                header: 'التاريخ',
                render: (r) => formatDate(r.document_date),
              },
              { key: 'p', header: 'الطرف', render: (r) => party(r, lk) },
              {
                key: 'a',
                header: 'المبلغ',
                numeric: true,
                render: (r) => fm(r.amount),
              },
              {
                key: 'm',
                header: 'الطريقة',
                render: (r) =>
                  r.method ? (METHOD_AR[r.method] ?? r.method) : '—',
              },
              {
                key: 's',
                header: 'الحالة',
                render: (r) => (
                  <StatusBadge tone={r.state === 'posted' ? 'ok' : 'danger'}>
                    {r.state === 'posted' ? 'مسجّل' : 'معكوس'}
                  </StatusBadge>
                ),
              },
              {
                key: 'x',
                header: '',
                render: (r) =>
                  can('finance.reverse') &&
                  r.state === 'posted' && (
                    <Button
                      variant="ghost"
                      onClick={() =>
                        setRev({
                          id: r.id,
                          label: `${DOC_TYPE_AR[r.doc_type] ?? ''} ${r.doc_number}`,
                        })
                      }
                    >
                      اعكس
                    </Button>
                  ),
              },
            ]}
          />
          {rev && (
            <ReverseDialog
              doc={rev}
              onClose={() => setRev(null)}
              onDone={() => {
                setRev(null);
                res.reload();
              }}
            />
          )}
        </>
      )}
    </WithLookups>
  );
}
