import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDate } from '../../lib/dates';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { FilterBar } from '../../components/FilterBar';
import { Dialog } from '../../components/Dialog';
import { DateField, Select } from '../../components/Field';
import { useWarningFlow } from '../money/warnings';
import { formatMoney } from '../../lib/money';
import { ExportButton } from '../exports/ExportButton';
import { ReceiptDialog, RefundDialog, useClients } from './ReceiptDialog';
import {
  CHEQUE_LABEL,
  CHEQUE_TONE,
  DOC_LABEL,
  METHOD_LABEL,
  METHOD_OPTIONS,
  ReasonRpc,
  big,
  useCashAccounts,
} from './shared';

const PAGE = 20;
type Doc = {
  id: string;
  doc_number: string;
  doc_type: string;
  document_date: string;
  client_id: string | null;
  method: string | null;
  amount: number;
  state: string;
  cheque_state: string | null;
};
type Cheque = {
  document_id: string;
  doc_number: string;
  document_date: string;
  due_date: string | null;
  cheque_number: string | null;
  cheque_bank: string | null;
  cheque_state: string | null;
  client_id: string | null;
  party_name: string | null;
  amount: number;
};

export function CollectionsPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<'docs' | 'cheques'>('docs');
  const [dialog, setDialog] = useState<'receipt' | 'refund' | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  return (
    <>
      <PageHeader
        title="التحصيل"
        subtitle="إيصالات العملاء والشيكات الواردة"
        actions={
          can('finance.post') && (
            <>
              <Button onClick={() => setDialog('receipt')}>إيصال جديد</Button>
              <Button variant="secondary" onClick={() => setDialog('refund')}>
                رد مبلغ لعميل
              </Button>
            </>
          )
        }
      />
      <div role="tablist" className="mb-4 flex gap-1 border-b border-line">
        {(
          [
            ['docs', 'الإيصالات'],
            ['cheques', 'الشيكات'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-10 px-4 py-2 text-sm font-semibold ${tab === id ? 'border-b-2 border-brand text-brand' : 'text-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'docs' ? (
        <DocsList version={version} onChanged={refresh} />
      ) : (
        <ChequesList version={version} onChanged={refresh} />
      )}
      {dialog === 'receipt' && (
        <ReceiptDialog onClose={() => setDialog(null)} onDone={refresh} />
      )}
      {dialog === 'refund' && (
        <RefundDialog onClose={() => setDialog(null)} onDone={refresh} />
      )}
    </>
  );
}

function useClientNames() {
  const clients = useClients();
  return useMemo(
    () => new Map((clients.data ?? []).map((c) => [c.id, c.name])),
    [clients.data],
  );
}

function DocsList({
  version,
  onChanged,
}: {
  version: number;
  onChanged: () => void;
}) {
  const { can } = useAuth();
  const clients = useClients();
  const names = useClientNames();
  const [page, setPage] = useState(0);
  const [f, setF] = useState({
    client: '',
    type: '',
    method: '',
    state: '',
    from: '',
    to: '',
  });
  const [reversing, setReversing] = useState<Doc | null>(null);
  const set = (k: keyof typeof f) => (v: string) => {
    setF((o) => ({ ...o, [k]: v }));
    setPage(0);
  };
  const build = () => {
    let q = supabase
      .from('money_documents')
      .select(
        'id,doc_number,doc_type,document_date,client_id,method,amount,state,cheque_state',
        { count: 'exact' },
      )
      .in('doc_type', f.type ? [f.type] : ['client_receipt', 'client_refund'])
      .order('document_date', { ascending: false })
      .order('doc_number', { ascending: false });
    if (f.client) q = q.eq('client_id', f.client);
    if (f.method) q = q.eq('method', f.method);
    if (f.state) q = q.eq('state', f.state);
    if (f.from) q = q.gte('document_date', f.from);
    if (f.to) q = q.lte('document_date', f.to);
    return q;
  };
  const res = useQuery(async () => {
    const { data, count, error } = await build().range(
      page * PAGE,
      page * PAGE + PAGE - 1,
    );
    if (error) throw error;
    return { rows: (data ?? []) as Doc[], total: count ?? 0 };
  }, [page, f, version]);

  return (
    <>
      <FilterBar
        onReset={() => {
          setF({
            client: '',
            type: '',
            method: '',
            state: '',
            from: '',
            to: '',
          });
          setPage(0);
        }}
      >
        <Select
          label="العميل"
          value={f.client}
          onChange={set('client')}
          options={(clients.data ?? []).map((c) => ({
            value: c.id,
            label: c.name,
          }))}
          placeholder="الكل"
        />
        <Select
          label="النوع"
          value={f.type}
          onChange={set('type')}
          options={Object.entries(DOC_LABEL).map(([value, label]) => ({
            value,
            label,
          }))}
          placeholder="الكل"
        />
        <Select
          label="الطريقة"
          value={f.method}
          onChange={set('method')}
          options={METHOD_OPTIONS}
          placeholder="الكل"
        />
        <Select
          label="الحالة"
          value={f.state}
          onChange={set('state')}
          options={[
            { value: 'posted', label: 'مسجّل' },
            { value: 'reversed', label: 'معكوس' },
          ]}
          placeholder="الكل"
        />
        <DateField label="من" value={f.from} onChange={set('from')} />
        <DateField label="إلى" value={f.to} onChange={set('to')} />
      </FilterBar>
      <div className="mb-2 flex justify-end">
        <ExportButton
          title="التحصيل"
          build={build}
          columns={[
            { key: 'doc_number', header: 'الرقم' },
            { key: 'doc_type', header: 'النوع' },
            { key: 'client', header: 'العميل' },
            { key: 'document_date', header: 'التاريخ', type: 'date' },
            { key: 'method', header: 'الطريقة' },
            { key: 'amount', header: 'المبلغ', type: 'money' },
            { key: 'state', header: 'الحالة' },
          ]}
          map={(r) => ({
            ...r,
            doc_type: DOC_LABEL[String(r.doc_type)] ?? r.doc_type,
            client: names.get(String(r.client_id)) ?? '',
            method: METHOD_LABEL[String(r.method ?? '')] ?? '',
            state: r.state === 'reversed' ? 'معكوس' : 'مسجّل',
          })}
        />
      </div>
      <DataTable
        columns={[
          {
            key: 'n',
            header: 'الرقم',
            render: (d) => <span className="ltr">{d.doc_number}</span>,
          },
          { key: 't', header: 'النوع', render: (d) => DOC_LABEL[d.doc_type] },
          {
            key: 'c',
            header: 'العميل',
            render: (d) =>
              d.client_id ? (
                <Link
                  className="text-brand underline"
                  to={`/clients/${d.client_id}`}
                >
                  {names.get(d.client_id) ?? '…'}
                </Link>
              ) : (
                '—'
              ),
          },
          {
            key: 'd',
            header: 'التاريخ',
            render: (d) => formatDate(d.document_date),
          },
          {
            key: 'm',
            header: 'الطريقة',
            render: (d) => METHOD_LABEL[d.method ?? ''] ?? '—',
          },
          {
            key: 'a',
            header: 'المبلغ',
            numeric: true,
            render: (d) => formatMoney(big(d.amount)),
          },
          {
            key: 's',
            header: 'الحالة',
            render: (d) => (
              <>
                <StatusBadge tone={d.state === 'posted' ? 'ok' : 'neutral'}>
                  {d.state === 'posted' ? 'مسجّل' : 'معكوس'}
                </StatusBadge>
                {d.cheque_state && (
                  <>
                    {' '}
                    <StatusBadge
                      tone={CHEQUE_TONE[d.cheque_state] ?? 'neutral'}
                    >
                      شيك: {CHEQUE_LABEL[d.cheque_state] ?? d.cheque_state}
                    </StatusBadge>
                  </>
                )}
              </>
            ),
          },
          {
            key: 'x',
            header: '',
            render: (d) =>
              d.state === 'posted' && can('finance.reverse') ? (
                <Button variant="ghost" onClick={() => setReversing(d)}>
                  عكس
                </Button>
              ) : null,
          },
        ]}
        rows={res.data?.rows ?? []}
        rowKey={(d) => d.id}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle="مفيش إيصالات"
        page={page}
        pageSize={PAGE}
        total={res.data?.total ?? 0}
        onPageChange={setPage}
      />
      {reversing && (
        <ReasonRpc
          title={`عكس ${reversing.doc_number}`}
          confirmLabel="اعكس المستند"
          danger
          fn="reverse_money_document"
          args={{ p_document_id: reversing.id }}
          onClose={() => setReversing(null)}
          onDone={onChanged}
        />
      )}
    </>
  );
}

function ChequesList({
  version,
  onChanged,
}: {
  version: number;
  onChanged: () => void;
}) {
  const { can } = useAuth();
  const [state, setState] = useState('pending');
  const [action, setAction] = useState<{
    kind: 'clear' | 'bounce' | 'undo';
    c: Cheque;
  } | null>(null);
  const res = useQuery(async () => {
    let q = supabase
      .from('cheques')
      .select('*')
      .eq('direction', 'in')
      .order('due_date', { ascending: true, nullsFirst: false });
    if (state) q = q.eq('cheque_state', state);
    return unwrap<Cheque[]>(q);
  }, [state, version]);
  const rows = res.data ?? [];
  const rev = can('finance.reverse');
  return (
    <>
      <p className="mb-3 rounded-ctl bg-warn-soft p-2 text-sm text-warn">
        الشيك اللي لسه ما اتحصّلش مش فلوس مستلمة، ومش بيدخل في رصيد الخزنة.
      </p>
      <FilterBar>
        <Select
          label="الحالة"
          value={state}
          onChange={setState}
          options={['pending', 'cleared', 'bounced'].map((v) => ({
            value: v,
            label: CHEQUE_LABEL[v]!,
          }))}
          placeholder="الكل"
        />
      </FilterBar>
      <DataTable
        columns={[
          {
            key: 'n',
            header: 'رقم الشيك',
            render: (c) => (
              <span className="ltr">{c.cheque_number ?? '—'}</span>
            ),
          },
          { key: 'p', header: 'العميل', render: (c) => c.party_name ?? '—' },
          { key: 'b', header: 'البنك', render: (c) => c.cheque_bank ?? '—' },
          {
            key: 'd',
            header: 'الاستحقاق',
            render: (c) => (c.due_date ? formatDate(c.due_date) : '—'),
          },
          {
            key: 'a',
            header: 'المبلغ',
            numeric: true,
            render: (c) => formatMoney(big(c.amount)),
          },
          {
            key: 's',
            header: 'الحالة',
            render: (c) => (
              <StatusBadge
                tone={CHEQUE_TONE[c.cheque_state ?? ''] ?? 'neutral'}
              >
                {CHEQUE_LABEL[c.cheque_state ?? ''] ?? c.cheque_state}
              </StatusBadge>
            ),
          },
          {
            key: 'x',
            header: '',
            render: (c) => (
              <span className="flex gap-1">
                {c.cheque_state === 'pending' && can('finance.post') && (
                  <Button
                    variant="secondary"
                    onClick={() => setAction({ kind: 'clear', c })}
                  >
                    تحصيل
                  </Button>
                )}
                {c.cheque_state === 'pending' && rev && (
                  <Button
                    variant="danger"
                    onClick={() => setAction({ kind: 'bounce', c })}
                  >
                    مرتد
                  </Button>
                )}
                {c.cheque_state === 'cleared' && rev && (
                  <Button
                    variant="ghost"
                    onClick={() => setAction({ kind: 'undo', c })}
                  >
                    تراجع عن التحصيل
                  </Button>
                )}
              </span>
            ),
          },
        ]}
        rows={rows}
        rowKey={(c) => c.document_id}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle="مفيش شيكات"
        page={0}
        pageSize={Math.max(rows.length, 1)}
        total={rows.length}
        onPageChange={() => {}}
      />
      {action?.kind === 'clear' && (
        <ClearDialog
          c={action.c}
          onClose={() => setAction(null)}
          onDone={onChanged}
        />
      )}
      {action && action.kind !== 'clear' && (
        <ReasonRpc
          title={
            action.kind === 'bounce'
              ? `شيك مرتد ${action.c.cheque_number ?? ''}`
              : `تراجع عن تحصيل ${action.c.cheque_number ?? ''}`
          }
          confirmLabel={action.kind === 'bounce' ? 'سجّل ارتداد' : 'تراجع'}
          danger
          fn={
            action.kind === 'bounce' ? 'bounce_cheque' : 'undo_cheque_clearance'
          }
          args={{ p_document_id: action.c.document_id }}
          onClose={() => setAction(null)}
          onDone={onChanged}
        />
      )}
    </>
  );
}

function ClearDialog({
  c,
  onClose,
  onDone,
}: {
  c: Cheque;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const rid = useRef(crypto.randomUUID());
  const cash = useCashAccounts();
  const [account, setAccount] = useState('');
  const [on, setOn] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (reason?: string) => {
    await rpc('clear_cheque', {
      p_document_id: c.document_id,
      p_cash_account_id: account,
      p_request_id: rid.current,
      p_cleared_on: on || null,
      p_warning_reason: reason ?? null,
    });
    toast('تم تحصيل الشيك');
    onDone();
    onClose();
  };
  const flow = useWarningFlow(run, (e) => setErr(errorMessage(e)));
  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={`تحصيل شيك ${c.cheque_number ?? ''} (${formatMoney(big(c.amount))})`}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              إلغاء
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                setErr('');
                if (!account) return setErr('اختار الخزنة أو الحساب');
                setBusy(true);
                try {
                  await flow.start();
                } finally {
                  setBusy(false);
                }
              }}
            >
              تحصيل
            </Button>
          </>
        }
      >
        <Select
          label="الحساب اللي اتحصّل فيه"
          value={account}
          onChange={setAccount}
          options={(cash.data ?? []).map((a) => ({
            value: a.id,
            label: a.name,
          }))}
          placeholder="اختار"
        />
        <DateField
          label="تاريخ التحصيل (فاضي = النهارده)"
          value={on}
          onChange={setOn}
        />
        {err && (
          <p role="alert" className="text-sm text-danger">
            {err}
          </p>
        )}
      </Dialog>
      {flow.dialog}
    </>
  );
}
